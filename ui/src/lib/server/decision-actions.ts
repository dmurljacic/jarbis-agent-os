/**
 * Turns decision-engine recommendations into lightweight Alfred/Pam follow-up
 * actions without introducing a full workflow engine.
 */
import { randomUUID } from "crypto";

import { getAgentDisplayName } from "@/lib/agent-registry";
import { recordDecisionActionRecord } from "@/lib/server/agent-memory";
import { runAlfredTaskPrioritization } from "@/lib/server/agent-intelligence";
import { createTask } from "@/lib/server/store";
import type {
  DecisionActionMode,
  DecisionActionRecord,
  DecisionActionSource,
  DecisionGeneratedAction,
  DecisionRecommendation,
  DecisionReminderArtifact,
  DecisionTaskArtifact,
  EmailPipelineAgentDecision,
  EmailPipelineApproval,
} from "@/lib/types";

type RecommendationInput = {
  id?: string;
  label: string;
  detail: string;
};

export type ApplyDecisionActionsInput = {
  source: DecisionActionSource;
  summary: string;
  recommendations: RecommendationInput[];
  mode: DecisionActionMode;
  recommendationId?: string;
  allowCalendarWrites?: boolean;
  preferCalendarDraft?: boolean;
};

const sourceConfig = {
  simulation_plan: {
    systemName: "jarbis_core" as const,
    sourceLabel: "Jarbis Monte Carlo planner",
    projectId: "planning",
    category: "Planning",
  },
  home_affordability: {
    systemName: "finance_agent" as const,
    sourceLabel: "Oscar home affordability",
    projectId: "home-purchase",
    category: "Finance",
  },
  retirement_guide: {
    systemName: "finance_agent" as const,
    sourceLabel: "Oscar retirement guide",
    projectId: "retirement",
    category: "Finance",
  },
};

export class DecisionActionError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function nowIso() {
  return new Date().toISOString();
}

function addDays(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
}

function toDate(value: Date) {
  return value.toISOString().slice(0, 10);
}

function toDateTime(value: Date) {
  return `${toDate(value)}T09:00`;
}

function logEvent(message: string, metadata?: Record<string, unknown>) {
  const payload = metadata ? ` ${JSON.stringify(metadata)}` : "";
  console.info(`[decision-actions] ${message}${payload}`);
}

function createDecision(
  decisions: EmailPipelineAgentDecision[],
  systemName: EmailPipelineAgentDecision["agentSystemName"],
  step: string,
  decision: string,
) {
  decisions.push({
    agentSystemName: systemName,
    agentDisplayName: getAgentDisplayName(systemName),
    step,
    decision,
    createdAt: nowIso(),
  });
}

function normalizeRecommendations(recommendations: RecommendationInput[]) {
  return recommendations
    .map((item, index) => ({
      id: item.id?.trim() || `recommendation_${index + 1}`,
      label: item.label.trim(),
      detail: item.detail.trim(),
    }))
    .filter((item) => item.label.length > 0);
}

function inferReminderDays(recommendation: DecisionRecommendation) {
  const combined = `${recommendation.label} ${recommendation.detail}`.toLowerCase();
  const monthMatch = combined.match(/(\d+)\s+month/);
  if (monthMatch) {
    return Math.max(30, Number(monthMatch[1]) * 30);
  }
  const yearMatch = combined.match(/(\d+)\s+year/);
  if (yearMatch) {
    return Math.max(90, Number(yearMatch[1]) * 365);
  }
  if (/\bdelay|wait|later|revisit\b/.test(combined)) {
    return 90;
  }
  if (/\bincrease|reduce|lower|cut|save|reserve\b/.test(combined)) {
    return 30;
  }
  return 45;
}

function buildTaskTitle(source: DecisionActionSource, recommendation: DecisionRecommendation) {
  const label = recommendation.label.replace(/\.$/, "").trim();
  if (/^increase /i.test(label) || /^reduce /i.test(label) || /^delay /i.test(label) || /^keep /i.test(label)) {
    return label;
  }
  if (source === "home_affordability") {
    return `Home plan: ${label}`;
  }
  if (source === "retirement_guide") {
    return `Retirement plan: ${label}`;
  }
  return `Planning follow-up: ${label}`;
}

function buildReminderTitle(source: DecisionActionSource, recommendation: DecisionRecommendation) {
  if (source === "home_affordability") {
    return `Revisit housing plan: ${recommendation.label}`;
  }
  if (source === "retirement_guide") {
    return `Revisit retirement plan: ${recommendation.label}`;
  }
  return `Revisit plan: ${recommendation.label}`;
}

function buildGeneratedActions(
  source: DecisionActionSource,
  recommendations: DecisionRecommendation[],
  preferCalendarDraft: boolean,
) {
  return recommendations.flatMap((recommendation) => {
    const reminderDays = inferReminderDays(recommendation);
    const scheduledFor = addDays(reminderDays);
    const reminderKind = preferCalendarDraft ? "calendar_draft" : "reminder";
    const reminderDetail =
      reminderKind === "calendar_draft"
        ? `${getAgentDisplayName("calendar_agent")} can draft a calendar follow-up for this recommendation.`
        : `${getAgentDisplayName("calendar_agent")} can draft a reminder to revisit this recommendation.`;

    return [
      {
        id: randomUUID(),
        recommendationId: recommendation.id,
        kind: "task" as const,
        title: buildTaskTitle(source, recommendation),
        detail: `${getAgentDisplayName(sourceConfig[source].systemName)} recommends: ${recommendation.detail}`,
        scheduledFor: toDateTime(addDays(7)),
        followUpSummary: `${getAgentDisplayName("task_agent")} can turn this into an action item now.`,
        requiresApproval: false,
        approvalReason: "",
      },
      {
        id: randomUUID(),
        recommendationId: recommendation.id,
        kind: reminderKind,
        title: buildReminderTitle(source, recommendation),
        detail: reminderDetail,
        scheduledFor: toDateTime(scheduledFor),
        followUpSummary: `${getAgentDisplayName("calendar_agent")} can remind you again in about ${reminderDays} day${reminderDays === 1 ? "" : "s"}.`,
        requiresApproval: reminderKind === "calendar_draft",
        approvalReason: reminderKind === "calendar_draft" ? "Calendar drafts remain approval-gated until writes are explicitly allowed." : "",
      },
    ] satisfies DecisionGeneratedAction[];
  });
}

function summarizeRecord(record: DecisionActionRecord) {
  const taskCount = record.tasks.length;
  const reminderCount = record.reminderDrafts.length;
  if (record.state === "ignored") {
    return "Ignored the suggested next actions.";
  }
  if (record.state === "dismissed") {
    return "Dismissed the selected recommendation.";
  }
  if (record.state === "scheduled_later") {
    return `${getAgentDisplayName("calendar_agent")} drafted ${reminderCount} reminder${reminderCount === 1 ? "" : "s"} for later.`;
  }
  return `${getAgentDisplayName("task_agent")} created ${taskCount} task${taskCount === 1 ? "" : "s"} and ${getAgentDisplayName("calendar_agent")} drafted ${reminderCount} reminder${reminderCount === 1 ? "" : "s"}.`;
}

export function generateDecisionActions(input: Pick<ApplyDecisionActionsInput, "source" | "recommendations" | "preferCalendarDraft">) {
  const recommendations = normalizeRecommendations(input.recommendations);
  if (!recommendations.length) {
    throw new DecisionActionError("Add at least one recommendation before generating next actions.");
  }

  return {
    recommendations,
    generatedActions: buildGeneratedActions(input.source, recommendations, Boolean(input.preferCalendarDraft)),
  };
}

export async function applyDecisionActions(input: ApplyDecisionActionsInput) {
  const config = sourceConfig[input.source];
  if (!config) {
    throw new DecisionActionError("Unsupported decision source.");
  }

  const { recommendations, generatedActions } = generateDecisionActions(input);
  const selectedRecommendations =
    input.recommendationId && input.mode !== "apply_plan" && input.mode !== "remind_me_later" && input.mode !== "ignore"
      ? recommendations.filter((item) => item.id === input.recommendationId)
      : recommendations.slice(0, 3);

  if (!selectedRecommendations.length) {
    throw new DecisionActionError("Choose a recommendation before taking action.");
  }

  const relevantActions = generatedActions.filter((item) => selectedRecommendations.some((recommendation) => recommendation.id === item.recommendationId));
  const taskActions = relevantActions.filter((item) => item.kind === "task");
  const reminderActions = relevantActions.filter((item) => item.kind !== "task");
  const decisions: EmailPipelineAgentDecision[] = [];
  const tasks: DecisionTaskArtifact[] = [];
  const reminderDrafts: DecisionReminderArtifact[] = [];
  const approval: EmailPipelineApproval = {
    status: "not_required",
    requestedBy: "guardian_agent",
    blockerReasons: [],
  };

  if (input.mode === "create_task" || input.mode === "apply_plan") {
    for (const action of taskActions) {
      const prioritization = await runAlfredTaskPrioritization([
        {
          id: action.id,
          title: action.title,
          notes: action.detail,
          dueDate: action.scheduledFor.slice(0, 10),
          sourceContext: input.source,
          financialRisk: input.source !== "simulation_plan",
        },
      ]);
      const classification = prioritization[0]?.classification;
      const task = await createTask({
        title: action.title,
        description: action.detail,
        status: "open",
        priority: classification?.urgent ? "high" : classification?.important ? "medium" : "low",
        dueDate: action.scheduledFor.slice(0, 10),
        dueAt: action.scheduledFor,
        reminderAt: action.scheduledFor,
        repeatReminder: "none",
        projectId: config.projectId,
        category: config.category,
        source: "agent",
        tags: ["decision-action", input.source],
        urgent: classification?.urgent ?? false,
        important: classification?.important ?? true,
        rationale: classification?.rationale || action.followUpSummary,
      });

      tasks.push({
        id: randomUUID(),
        recommendationId: action.recommendationId,
        taskId: task.id,
        title: task.title,
        status: task.status,
        dueAt: task.dueAt,
        dueDate: task.dueDate,
        reminderAt: task.reminderAt,
        eisenhower: classification,
      });
    }

    if (tasks.length) {
      createDecision(
        decisions,
        "task_agent",
        "create_tasks",
        `${getAgentDisplayName("task_agent")} created ${tasks.length} action item${tasks.length === 1 ? "" : "s"} from ${getAgentDisplayName(config.systemName)}'s recommendation${tasks.length === 1 ? "" : "s"}.`,
      );
      logEvent(`${getAgentDisplayName("task_agent")} created tasks from decision recommendations.`, {
        source: input.source,
        count: tasks.length,
      });
    }
  }

  if (input.mode === "schedule_reminder" || input.mode === "apply_plan" || input.mode === "remind_me_later") {
    for (const action of reminderActions) {
      const linkedTaskId = tasks.find((task) => task.recommendationId === action.recommendationId)?.taskId || "";
      const blockedReason = action.kind === "calendar_draft" && !input.allowCalendarWrites
        ? "Batman blocked a calendar draft until calendar writes are explicitly approved."
        : "";
      const status = blockedReason ? "blocked" : input.mode === "remind_me_later" ? "review_required" : "draft";

      if (blockedReason) {
        approval.status = "blocked";
        approval.blockerReasons.push(blockedReason);
      }

      reminderDrafts.push({
        id: randomUUID(),
        recommendationId: action.recommendationId,
        linkedTaskId,
        title: action.title,
        draftKind: action.kind === "calendar_draft" ? "calendar_event" : "reminder",
        status,
        scheduledFor: action.scheduledFor,
        dateOnly: false,
        blockedReason,
      });
    }

    if (reminderDrafts.length) {
      createDecision(
        decisions,
        "calendar_agent",
        "create_reminders",
        `${getAgentDisplayName("calendar_agent")} drafted ${reminderDrafts.length} reminder${reminderDrafts.length === 1 ? "" : "s"} from the decision output.`,
      );
      logEvent(`${getAgentDisplayName("calendar_agent")} drafted reminders from decision recommendations.`, {
        source: input.source,
        count: reminderDrafts.length,
      });
    }
  }

  let state: DecisionActionRecord["state"] = "accepted";
  if (input.mode === "dismiss") {
    state = "dismissed";
    createDecision(
      decisions,
      "task_agent",
      "dismiss_recommendation",
      `${getAgentDisplayName("task_agent")} dismissed the selected recommendation without creating follow-up work.`,
    );
  } else if (input.mode === "ignore") {
    state = "ignored";
    createDecision(
      decisions,
      "jarbis_core",
      "ignore_recommendations",
      `${getAgentDisplayName("jarbis_core")} marked these recommendations as ignored.`,
    );
  } else if (input.mode === "remind_me_later") {
    state = "scheduled_later";
    createDecision(
      decisions,
      "calendar_agent",
      "schedule_later",
      `${getAgentDisplayName("calendar_agent")} queued these recommendations for a later reminder instead of immediate work.`,
    );
  }

  if (approval.blockerReasons.length) {
    createDecision(
      decisions,
      "guardian_agent",
      "approval_gate",
      `${getAgentDisplayName("guardian_agent")} requested approval before any calendar write could happen.`,
    );
    logEvent(`${getAgentDisplayName("guardian_agent")} requested approval before a calendar write.`, {
      source: input.source,
      blocked: approval.blockerReasons.length,
    });
  }

  createDecision(
    decisions,
    "memory_agent",
    "persist_decision_actions",
    `${getAgentDisplayName("memory_agent")} saved the recommendation and action record for future follow-up.`,
  );

  const record: DecisionActionRecord = {
    id: randomUUID(),
    source: input.source,
    sourceLabel: config.sourceLabel,
    agentSystemName: config.systemName,
    agentDisplayName: getAgentDisplayName(config.systemName),
    engine: "monte_carlo",
    mode: input.mode,
    state,
    decisionSummary: input.summary.trim() || `${config.sourceLabel} recommendations`,
    recommendations: selectedRecommendations,
    generatedActions: relevantActions,
    tasks,
    reminderDrafts,
    agentDecisions: decisions,
    approval,
    linkedTaskIds: tasks.map((item) => item.taskId),
    linkedReminderIds: reminderDrafts.map((item) => item.id),
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };

  await recordDecisionActionRecord(record);
  logEvent(`${getAgentDisplayName("memory_agent")} stored the decision action record.`, {
    source: input.source,
    mode: input.mode,
  });

  return {
    record: {
      ...record,
      agentDecisions: decisions,
    },
    message: summarizeRecord({
      ...record,
      agentDecisions: decisions,
    }),
  };
}
