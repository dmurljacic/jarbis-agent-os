/**
 * Named-agent wrappers around the shared internal brains.
 *
 * The engines remain reusable infrastructure, while these helpers give the
 * system a stable place to log, persist, and describe how Oscar, Bob, Alfred,
 * Hedwig, and Pam use them in plain English.
 */
import { getAgentDisplayName } from "@/lib/agent-registry";
import { classifyPriority, prioritizeTasks } from "@/lib/server/eisenhower-engine";
import {
  evaluateHomePurchase,
  evaluateLargePurchase,
  evaluateProjectCost,
  evaluateRetirementPlan,
} from "@/lib/server/monte-carlo-engine";
import { recordAgentEngineDecision } from "@/lib/server/agent-memory";
import type {
  HomeAffordabilityRequest,
  RetirementGuideRequest,
} from "@/lib/simulation";
import type { EisenhowerClassificationInput, EmailPipelineApproval, ParsedInboundEmail } from "@/lib/types";

function logAgentAction(
  systemName: "finance_agent" | "homeops_agent" | "task_agent" | "comms_agent" | "calendar_agent",
  message: string,
  metadata?: Record<string, unknown>,
) {
  const payload = metadata ? ` ${JSON.stringify(metadata)}` : "";
  console.info(`[agent-intelligence] ${getAgentDisplayName(systemName)} ${message}${payload}`);
}

export async function runOscarHomeAffordabilityAnalysis(input: HomeAffordabilityRequest) {
  const response = await evaluateHomePurchase(input);
  await recordAgentEngineDecision({
    agentSystemName: "finance_agent",
    engine: "monte_carlo",
    moduleKey: "money",
    action: "home_affordability_analysis",
    summary: `Oscar ran a home affordability analysis and concluded: ${response.summary.headline}`,
    inputSummary: `Home price $${Math.round(input.home_price).toLocaleString()}, down payment ${input.down_payment_percent !== null ? `${Math.round(input.down_payment_percent * 100)}%` : "custom"}, target success ${Math.round(input.target_success_probability * 100)}%.`,
    outputSummary: `${response.summary.detail} Biggest risk: ${response.risk_analysis.biggest_risk}`,
    relatedRoute: "/api/simulate/home-affordability",
  });
  logAgentAction("finance_agent", "ran a home affordability analysis using Monte Carlo planning.", {
    verdict: response.summary.verdict,
  });
  return response;
}

export async function runOscarRetirementGuide(input: RetirementGuideRequest) {
  const response = await evaluateRetirementPlan(input);
  await recordAgentEngineDecision({
    agentSystemName: "finance_agent",
    engine: "monte_carlo",
    moduleKey: "money",
    action: "retirement_guide_analysis",
    summary: `Oscar evaluated retirement readiness: ${response.summary.headline}`,
    inputSummary: `Age ${input.current_age}, retirement target ${input.target_retirement_age}, monthly retirement savings $${Math.round(input.monthly_retirement_contribution).toLocaleString()}.`,
    outputSummary: `${response.summary.detail} Biggest risk: ${response.risk_analysis.biggest_risk}`,
    relatedRoute: "/api/simulate/retirement-guide",
  });
  logAgentAction("finance_agent", "ran a retirement guide analysis using Monte Carlo planning.", {
    verdict: response.summary.verdict,
  });
  return response;
}

export async function runOscarLargePurchaseAnalysis(input: Parameters<typeof evaluateLargePurchase>[0]) {
  const response = await evaluateLargePurchase(input);
  await recordAgentEngineDecision({
    agentSystemName: "finance_agent",
    engine: "monte_carlo",
    moduleKey: "money",
    action: "large_purchase_analysis",
    summary: "Oscar evaluated a large purchase tradeoff using Monte Carlo planning.",
    inputSummary: `Purchase amount $${Math.round(input.purchaseAmount).toLocaleString()} with ${input.years} year horizon.`,
    outputSummary: `Success probability ${Math.round(response.summary.overall_probability_hit_target * 100)}%, downside case $${Math.round(response.summary.final_p10).toLocaleString()}.`,
  });
  logAgentAction("finance_agent", "evaluated a large purchase tradeoff.", {
    years: input.years,
    purchaseAmount: input.purchaseAmount,
  });
  return response;
}

export async function runBobProjectCostAnalysis(input: Parameters<typeof evaluateProjectCost>[0]) {
  const response = await evaluateProjectCost(input);
  await recordAgentEngineDecision({
    agentSystemName: "homeops_agent",
    engine: "monte_carlo",
    moduleKey: "home",
    action: "project_cost_analysis",
    summary: "Bob evaluated a home project cost and timing tradeoff.",
    inputSummary: `Project cost $${Math.round(input.projectCost).toLocaleString()} with ${input.years} year horizon.`,
    outputSummary: `Success probability ${Math.round(response.summary.overall_probability_hit_target * 100)}%, reserve-floor breach probability ${Math.round(response.summary.probability_breaching_reserve_floor * 100)}%.`,
  });
  logAgentAction("homeops_agent", "evaluated a project-cost tradeoff using Monte Carlo planning.", {
    projectCost: input.projectCost,
  });
  return response;
}

export async function runAlfredTaskPrioritization(inputs: EisenhowerClassificationInput[]) {
  const prioritized = await prioritizeTasks(inputs);
  await recordAgentEngineDecision({
    agentSystemName: "task_agent",
    engine: "eisenhower",
    moduleKey: "tasks",
    action: "task_prioritization",
    summary: `Alfred prioritized ${inputs.length} task${inputs.length === 1 ? "" : "s"} using Eisenhower logic.`,
    inputSummary: inputs.slice(0, 3).map((item) => item.title).join(" | ") || "No tasks",
    outputSummary: prioritized.slice(0, 3).map((item) => `${item.title}: ${item.classification.label}`).join(" | ") || "No prioritized tasks",
    relatedRoute: "/api/eisenhower",
  });
  logAgentAction("task_agent", `prioritized ${inputs.length} tasks using Eisenhower logic.`, {
    topQuadrant: prioritized[0]?.classification.quadrant || "none",
  });
  return prioritized;
}

export async function runHedwigEmailPrioritization(
  input: EisenhowerClassificationInput,
  options?: { relatedRecordId?: string },
) {
  const classification = await classifyPriority(input);
  await recordAgentEngineDecision({
    agentSystemName: "comms_agent",
    engine: "eisenhower",
    moduleKey: "inbox",
    action: "email_urgency_classification",
    summary: `Hedwig marked this email as ${classification.label}.`,
    inputSummary: input.title,
    outputSummary: classification.rationale,
    relatedRecordId: options?.relatedRecordId,
  });
  logAgentAction("comms_agent", `flagged an inbound email as ${classification.label}.`, {
    quadrant: classification.quadrant,
  });
  return classification;
}

export async function runPamSchedulingDecision(
  parsed: ParsedInboundEmail,
  approval: EmailPipelineApproval,
  options?: { relatedRecordId?: string; relatedTaskId?: string },
) {
  const recommendation =
    !parsed.proposedDueDate || (!parsed.reminderNeeded && !parsed.calendarEventNeeded)
      ? {
          kind: "no_action" as const,
          summary: "Pam recommends no reminder or calendar draft for this email.",
        }
      : parsed.calendarEventNeeded && (parsed.needsReview || approval.status !== "not_required")
        ? {
            kind: "review_needed" as const,
            summary: "Pam recommends a review-needed scheduling suggestion instead of a calendar event.",
          }
        : parsed.calendarEventNeeded
          ? {
              kind: "calendar_draft" as const,
              summary: "Pam recommends a calendar draft because the email includes a clear scheduling signal.",
            }
          : {
              kind: "reminder_draft" as const,
              summary: "Pam recommends a reminder instead of a calendar event.",
            };

  await recordAgentEngineDecision({
    agentSystemName: "calendar_agent",
    engine: "eisenhower",
    moduleKey: "calendar",
    action: "scheduling_recommendation",
    summary: recommendation.summary,
    inputSummary: parsed.proposedTaskTitle,
    outputSummary: `${parsed.eisenhower.label}. Confidence ${Math.round(parsed.confidenceScore * 100)}%.`,
    relatedRecordId: options?.relatedRecordId,
    relatedTaskId: options?.relatedTaskId,
  });
  logAgentAction("calendar_agent", recommendation.summary.replace(/^Pam recommends /, "").toLowerCase(), {
    kind: recommendation.kind,
    quadrant: parsed.eisenhower.quadrant,
  });
  return recommendation;
}
