import { createTask } from "@/lib/server/store";
import { readAgentMemoryStore, recordAgentEngineDecision, writeAgentMemoryStore } from "@/lib/server/agent-memory";
import { runHedwigEmailPrioritization, runPamSchedulingDecision } from "@/lib/server/agent-intelligence";
import { assertFeatureEnabled, FeatureFlagServiceError } from "@/lib/server/feature-flags";
import { getAgentDisplayName, getAgentRegistryEntry } from "@/lib/agent-registry";
import type {
  EmailMemoryStore,
  EmailPipelineActionType,
  EmailPipelineAgentDecision,
  EmailPipelineApproval,
  EmailReminderArtifact,
  EmailReminderDraftKind,
  EmailReminderDraftStatus,
  EmailTaskArtifact,
  EisenhowerClassificationResult,
  InboundEmailPayload,
  JarbisAgentSystemName,
  ParsedInboundEmail,
  ProcessInboundEmailRequest,
  ProcessInboundEmailResult,
  TaskStatus,
} from "@/lib/types";

export class EmailPipelineError extends Error {
  status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.status = status;
  }
}

function nowIso() {
  return new Date().toISOString();
}

function createId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function logAgentAction(systemName: Parameters<typeof getAgentDisplayName>[0], message: string, metadata?: Record<string, unknown>) {
  const displayName = getAgentDisplayName(systemName);
  const payload = metadata ? ` ${JSON.stringify(metadata)}` : "";
  console.info(`[email-pipeline] ${displayName} ${message}${payload}`);
}

function recordDecision(
  decisions: EmailPipelineAgentDecision[],
  systemName: Parameters<typeof getAgentDisplayName>[0],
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

async function readEmailMemoryStore() {
  return readAgentMemoryStore();
}

async function writeEmailMemoryStore(store: EmailMemoryStore) {
  await writeAgentMemoryStore(store);
}

function decodeHtmlEntities(value: string) {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"');
}

function stripHtml(html: string) {
  return decodeHtmlEntities(
    html
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n")
      .replace(/<\/div>/gi, "\n")
      .replace(/<li>/gi, "- ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\r/g, ""),
  )
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function normalizeEmailBody(email: InboundEmailPayload) {
  const htmlText = email.htmlBody.trim() ? stripHtml(email.htmlBody) : "";
  if (htmlText) {
    return {
      body: htmlText,
      sourceFormat: "html" as const,
    };
  }

  return {
    body: email.textBody.trim(),
    sourceFormat: "text" as const,
  };
}

function summarizeBody(body: string) {
  const summary = body
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 3)
    .join(" ");
  return summary.length > 220 ? `${summary.slice(0, 217).trim()}...` : summary;
}

function parseAmount(body: string) {
  const match = body.match(/\$\s?(\d[\d,]*(?:\.\d{2})?)/);
  return match ? `$${match[1]}` : "";
}

function toDateAtTime(date: Date, hours: number, minutes = 0) {
  const next = new Date(date);
  next.setHours(hours, minutes, 0, 0);
  return next;
}

function formatDate(value: Date) {
  return value.toISOString().slice(0, 10);
}

function formatTime(value: Date) {
  return value.toISOString().slice(11, 16);
}

function parseNaturalTime(value: string) {
  const normalized = value.trim().toLowerCase();
  if (!normalized) {
    return null;
  }

  if (normalized === "noon") {
    return { hours: 12, minutes: 0 };
  }
  if (normalized === "midnight") {
    return { hours: 0, minutes: 0 };
  }

  const match = normalized.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
  if (!match) {
    return null;
  }

  let hours = Number(match[1]);
  const minutes = Number(match[2] || "0");
  const meridiem = match[3];

  if (meridiem === "pm" && hours < 12) {
    hours += 12;
  }
  if (meridiem === "am" && hours === 12) {
    hours = 0;
  }

  return { hours, minutes };
}

function parseDueDateTime(body: string, receivedAt: string) {
  const baseDate = new Date(receivedAt || nowIso());
  const lower = body.toLowerCase();

  const keywordMatch = lower.match(/\b(today|tomorrow)\b(?:\s+at\s+([a-z0-9: ]+?))?(?:[.,\n]|$)/);
  if (keywordMatch) {
    const target = new Date(baseDate);
    if (keywordMatch[1] === "tomorrow") {
      target.setDate(target.getDate() + 1);
    }
    const parsedTime = parseNaturalTime(keywordMatch[2] || "");
    if (parsedTime) {
      const withTime = toDateAtTime(target, parsedTime.hours, parsedTime.minutes);
      return {
        dueDate: formatDate(withTime),
        dueTime: formatTime(withTime),
        isoAt: withTime.toISOString(),
        ambiguous: false,
      };
    }

    return {
      dueDate: formatDate(target),
      dueTime: "",
      isoAt: `${formatDate(target)}T17:00:00.000Z`,
      ambiguous: false,
    };
  }

  const monthMatch = body.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:,\s*(\d{4}))?(?:\s+at\s+([a-z0-9: ]+))?/i);
  if (monthMatch) {
    const monthDate = new Date(`${monthMatch[1]} ${monthMatch[2]}, ${monthMatch[3] || baseDate.getFullYear()}`);
    const parsedTime = parseNaturalTime(monthMatch[4] || "");
    const normalized = parsedTime ? toDateAtTime(monthDate, parsedTime.hours, parsedTime.minutes) : monthDate;
    return {
      dueDate: formatDate(normalized),
      dueTime: parsedTime ? formatTime(normalized) : "",
      isoAt: parsedTime ? normalized.toISOString() : `${formatDate(normalized)}T17:00:00.000Z`,
      ambiguous: false,
    };
  }

  const numericMatch = body.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?:\s+at\s+([a-z0-9: ]+))?/);
  if (numericMatch) {
    const month = Number(numericMatch[1]);
    const day = Number(numericMatch[2]);
    const year = Number(numericMatch[3] || baseDate.getFullYear());
    const fullYear = year < 100 ? 2000 + year : year;
    const numericDate = new Date(Date.UTC(fullYear, month - 1, day));
    const parsedTime = parseNaturalTime(numericMatch[4] || "");
    if (parsedTime) {
      numericDate.setUTCHours(parsedTime.hours, parsedTime.minutes, 0, 0);
    }
    return {
      dueDate: numericDate.toISOString().slice(0, 10),
      dueTime: parsedTime ? numericDate.toISOString().slice(11, 16) : "",
      isoAt: parsedTime ? numericDate.toISOString() : `${numericDate.toISOString().slice(0, 10)}T17:00:00.000Z`,
      ambiguous: false,
    };
  }

  return {
    dueDate: "",
    dueTime: "",
    isoAt: "",
    ambiguous: false,
  };
}

function inferActionType(body: string, subject: string, amount: string): EmailPipelineActionType {
  const combined = `${subject} ${body}`.toLowerCase();

  if (/\b(reply|respond|response needed)\b/.test(combined)) {
    return "reply";
  }
  if (/\b(schedule|meeting|appointment|call|calendar|invite)\b/.test(combined)) {
    return "schedule";
  }
  if (amount && /\b(pay|invoice|bill|payment|due)\b/.test(combined)) {
    return "pay";
  }
  if (/\b(review|confirm|approve|check)\b/.test(combined)) {
    return "review";
  }
  if (/\bfollow up|follow-up|remind\b/.test(combined)) {
    return "follow_up";
  }
  return "information";
}

function priorityFromClassification(classification: EisenhowerClassificationResult) {
  if (classification.quadrant === "do" || classification.quadrant === "delegate") {
    return "high" as const;
  }
  if (classification.quadrant === "schedule") {
    return "medium" as const;
  }
  return "low" as const;
}

function buildProposedTaskTitle(actionType: EmailPipelineActionType, subject: string) {
  const trimmedSubject = subject.trim() || "Email follow-up";
  if (actionType === "reply") {
    return `Reply: ${trimmedSubject}`;
  }
  if (actionType === "schedule") {
    return `Schedule: ${trimmedSubject}`;
  }
  if (actionType === "pay") {
    return `Pay: ${trimmedSubject}`;
  }
  if (actionType === "review") {
    return `Review: ${trimmedSubject}`;
  }
  if (actionType === "follow_up") {
    return `Follow up: ${trimmedSubject}`;
  }
  return trimmedSubject;
}

async function parseInboundEmail(email: InboundEmailPayload) {
  const { body, sourceFormat } = normalizeEmailBody(email);
  const plainSummary = summarizeBody(body);
  const amount = parseAmount(body);
  const dateTime = parseDueDateTime(body, email.receivedAt);
  const actionType = inferActionType(body, email.subject, amount);
  const actionRequired = actionType !== "information" || Boolean(dateTime.dueDate) || /\bplease\b/i.test(body);
  const reminderNeeded = actionRequired && Boolean(dateTime.dueDate);
  const calendarEventNeeded = actionType === "schedule" && Boolean(dateTime.dueDate);

  let confidenceScore = 0.35;
  if (actionRequired) {
    confidenceScore += 0.2;
  }
  if (dateTime.dueDate) {
    confidenceScore += 0.2;
  }
  if (dateTime.dueTime) {
    confidenceScore += 0.1;
  }
  if (amount) {
    confidenceScore += 0.05;
  }
  if (sourceFormat === "html") {
    confidenceScore += 0.05;
  }
  if (/forwarded message|from:|sent:|subject:/i.test(body) && !dateTime.dueDate) {
    confidenceScore -= 0.1;
  }

  const normalizedConfidence = Math.max(0.05, Math.min(0.99, Number(confidenceScore.toFixed(2))));
  const needsReview = normalizedConfidence < 0.75 || dateTime.ambiguous;
  const eisenhower = await runHedwigEmailPrioritization(
    {
      id: email.id,
      title: buildProposedTaskTitle(actionType, email.subject),
      notes: plainSummary,
      dueDate: dateTime.dueDate,
      reminderAt: dateTime.isoAt,
      project: actionRequired ? "email-comms" : "",
      sourceContext: `email:${actionType}`,
      senderImportance: /boss|manager|landlord|doctor|bank|ynab|contractor/i.test(email.sender) ? 0.85 : 0.5,
      actionRequiredConfidence: normalizedConfidence,
      financialRisk: Boolean(amount),
      projectRisk: actionType === "schedule" || actionType === "review",
    },
    { relatedRecordId: email.id },
  );

  return {
    sender: email.sender.trim(),
    subject: email.subject.trim(),
    receivedAt: email.receivedAt,
    plainSummary,
    actionRequired,
    actionType,
    proposedTaskTitle: buildProposedTaskTitle(actionType, email.subject),
    proposedDueDate: dateTime.dueDate,
    proposedDueTime: dateTime.dueTime,
    reminderNeeded,
    calendarEventNeeded,
    amount,
    confidenceScore: normalizedConfidence,
    needsReview,
    parsedBody: body,
    sourceFormat,
    eisenhower,
  } satisfies ParsedInboundEmail;
}

function determineTaskStatus(parsed: ParsedInboundEmail): TaskStatus {
  if (parsed.needsReview) {
    return "inbox";
  }
  if (parsed.actionRequired) {
    return "open";
  }
  if (parsed.reminderNeeded || parsed.calendarEventNeeded) {
    return "waiting";
  }
  return "inbox";
}

async function createEmailTasks(emailId: string, parsed: ParsedInboundEmail, decisions: EmailPipelineAgentDecision[]) {
  const title = parsed.needsReview ? `Needs Review: ${parsed.subject}` : parsed.proposedTaskTitle;
  const dueAt = parsed.proposedDueDate && parsed.proposedDueTime
    ? `${parsed.proposedDueDate}T${parsed.proposedDueTime}`
    : "";
  const reminderAt = parsed.reminderNeeded && dueAt ? dueAt : "";
  const priority = priorityFromClassification(parsed.eisenhower);
  const task = await createTask({
    title,
    description: parsed.plainSummary,
    status: determineTaskStatus(parsed),
    priority,
    source: "gmail",
    dueDate: parsed.proposedDueDate,
    dueAt,
    reminderAt,
    category: "Email",
    projectId: "email-comms",
    tags: ["email", `email:${emailId}`, parsed.actionType],
    rationale: `Created from inbound email: ${parsed.subject}. Prioritized by Alfred using Eisenhower logic: ${parsed.eisenhower.label}. ${parsed.eisenhower.rationale}`,
    urgent: parsed.eisenhower.urgent,
    important: parsed.eisenhower.important,
  });

  recordDecision(
    decisions,
    "task_agent",
    "task_creation",
    parsed.needsReview
      ? `Created a review task for "${parsed.subject}" because confidence was ${parsed.confidenceScore} and Eisenhower marked it ${parsed.eisenhower.label}.`
      : `Created an action item "${task.title}" with status ${task.status} and ${parsed.eisenhower.label} priority.`,
  );
  logAgentAction("task_agent", `created ${parsed.needsReview ? "a review task" : "1 action item"} prioritized with Eisenhower.`, {
    taskId: task.id,
    status: task.status,
    quadrant: parsed.eisenhower.quadrant,
  });
  await recordAgentEngineDecision({
    agentSystemName: "task_agent",
    engine: "eisenhower",
    moduleKey: "tasks",
    action: "email_task_prioritization",
    summary: `Alfred prioritized an email-derived task as ${parsed.eisenhower.label}.`,
    inputSummary: parsed.proposedTaskTitle,
    outputSummary: parsed.eisenhower.rationale,
    relatedRecordId: emailId,
    relatedTaskId: task.id,
  });

  return [
    {
      id: createId("email_task"),
      taskId: task.id,
      title: task.title,
      status: task.status,
      dueAt: task.dueAt,
      dueDate: task.dueDate,
      reminderAt: task.reminderAt,
      needsReview: parsed.needsReview,
      eisenhower: parsed.eisenhower,
    } satisfies EmailTaskArtifact,
  ];
}

async function createReminderDrafts(emailId: string, linkedTaskId: string, parsed: ParsedInboundEmail, approval: EmailPipelineApproval, decisions: EmailPipelineAgentDecision[]) {
  const pamRecommendation = await runPamSchedulingDecision(parsed, approval, {
    relatedRecordId: emailId,
    relatedTaskId: linkedTaskId,
  });

  if (!parsed.proposedDueDate || (!parsed.reminderNeeded && !parsed.calendarEventNeeded)) {
    recordDecision(decisions, "calendar_agent", "reminder_draft", pamRecommendation.summary);
    logAgentAction("calendar_agent", "did not create any reminder drafts.", {
      emailId,
    });
    return [] as EmailReminderArtifact[];
  }

  const blockedReason =
    parsed.calendarEventNeeded && (parsed.needsReview || approval.status !== "not_required")
      ? "Calendar write blocked until the date parsing is clear and explicitly approved."
      : parsed.needsReview
        ? "Reminder stays in review because the parse confidence is low."
        : "";
  const status: EmailReminderDraftStatus = blockedReason
    ? (parsed.calendarEventNeeded ? "blocked" : "review_required")
    : "draft";
  const draftKind: EmailReminderDraftKind = parsed.calendarEventNeeded ? "calendar_event" : "reminder";
  const scheduledFor = parsed.proposedDueTime
    ? `${parsed.proposedDueDate}T${parsed.proposedDueTime}`
    : `${parsed.proposedDueDate}T17:00`;

  const draft = {
    id: createId("email_reminder"),
    emailId,
    linkedTaskId,
    title: parsed.proposedTaskTitle,
    draftKind,
    status,
    scheduledFor,
    dateOnly: !parsed.proposedDueTime,
    confidenceScore: parsed.confidenceScore,
    blockedReason,
    eisenhower: parsed.eisenhower,
  } satisfies EmailReminderArtifact;

  recordDecision(
    decisions,
    "calendar_agent",
    "reminder_draft",
    status === "draft"
      ? `${pamRecommendation.summary} Drafted 1 ${draftKind === "calendar_event" ? "calendar" : "reminder"} artifact for ${scheduledFor}.`
      : `Drafted a ${draftKind} artifact but left it ${status} because ${blockedReason}`,
  );
  logAgentAction("calendar_agent", `drafted ${draftKind === "calendar_event" ? "1 calendar draft" : "1 reminder draft"} using Eisenhower priority.`, {
    linkedTaskId,
    status,
    quadrant: parsed.eisenhower.quadrant,
  });

  return [draft];
}

function evaluateApproval(parsed: ParsedInboundEmail, approvals: ProcessInboundEmailRequest["approvals"], decisions: EmailPipelineAgentDecision[]) {
  const blockerReasons: string[] = [];

  if (parsed.actionType === "reply" && !approvals?.allowOutbound) {
    blockerReasons.push("Outbound send or reply actions require explicit approval.");
  }

  if (parsed.calendarEventNeeded && (parsed.needsReview || !parsed.proposedDueDate)) {
    blockerReasons.push("Final calendar writes are blocked until the date parsing is unambiguous.");
  }

  if (parsed.needsReview) {
    blockerReasons.push("Low-confidence parse results must be reviewed before unsafe auto-actions.");
  }

  const approval: EmailPipelineApproval = {
    status: blockerReasons.length === 0 ? "not_required" : parsed.needsReview ? "blocked" : "required",
    requestedBy: "guardian_agent",
    blockerReasons,
  };

  recordDecision(
    decisions,
    "guardian_agent",
    "guardrails",
    blockerReasons.length === 0
      ? "No approval gate was required for the current email-derived actions."
      : `Requested review because ${blockerReasons.join(" ")}`,
  );
  logAgentAction(
    "guardian_agent",
    blockerReasons.length === 0 ? "allowed the draft workflow to continue." : "requested approval before risky actions.",
    {
      approvalStatus: approval.status,
      blockerReasons,
    },
  );

  return approval;
}

async function saveEmailRecord(record: ProcessInboundEmailResult["record"], decisions: EmailPipelineAgentDecision[]) {
  recordDecision(
    decisions,
    "memory_agent",
    "persistence",
    `Saved the raw email, parsed result, tasks, reminders, and approval trace under record ${record.id}.`,
  );
  const store = await readEmailMemoryStore();
  const next = {
    records: [{ ...record, agentDecisions: decisions }, ...store.records.filter((item) => item.id !== record.id)].slice(0, 200),
    engineDecisions: store.engineDecisions,
    decisionActions: store.decisionActions,
    updatedAt: nowIso(),
  } satisfies EmailMemoryStore;
  await writeEmailMemoryStore(next);
  logAgentAction("memory_agent", "saved the processing record.", {
    recordId: record.id,
  });
}

function validateInboundEmailRequest(body: unknown): ProcessInboundEmailRequest {
  if (!body || typeof body !== "object") {
    throw new EmailPipelineError("Inbound email request body must be an object.", 400);
  }

  const request = body as Partial<ProcessInboundEmailRequest>;
  const email = request.email as Partial<InboundEmailPayload> | undefined;
  if (!email || typeof email !== "object") {
    throw new EmailPipelineError("Inbound email payload is required.", 400);
  }

  const sender = (email.sender || "").trim();
  const subject = (email.subject || "").trim();
  const receivedAt = (email.receivedAt || "").trim();

  if (!sender || !subject || !receivedAt) {
    throw new EmailPipelineError("Email sender, subject, and receivedAt are required.", 400);
  }

  if (!(email.htmlBody || "").trim() && !(email.textBody || "").trim()) {
    throw new EmailPipelineError("Email htmlBody or textBody is required.", 400);
  }

  return {
    email: {
      id: email.id?.trim(),
      provider: email.provider?.trim() || "gmail",
      messageId: email.messageId?.trim(),
      sender,
      subject,
      receivedAt,
      htmlBody: email.htmlBody || "",
      textBody: email.textBody || "",
    },
    approvals: request.approvals || {},
  };
}

export async function listEmailProcessingRecords() {
  const store = await readEmailMemoryStore();
  return store.records;
}

export async function processInboundEmail(input: ProcessInboundEmailRequest | unknown): Promise<ProcessInboundEmailResult> {
  try {
    await assertFeatureEnabled(
      "email_task_pipeline",
      "Inbound email processing is currently disabled by feature flag.",
    );
  } catch (error) {
    if (error instanceof FeatureFlagServiceError) {
      throw new EmailPipelineError(error.message, error.status);
    }
    throw error;
  }

  const request = validateInboundEmailRequest(input);
  const emailId = request.email.id || request.email.messageId || createId("email");
  const processingStartedAt = nowIso();
  const decisions: EmailPipelineAgentDecision[] = [];

  logAgentAction("jarbis_core", "received an inbound email workflow.", {
    emailId,
    subject: request.email.subject,
  });
  recordDecision(
    decisions,
    "jarbis_core",
    "orchestration",
    `Coordinating inbound email ${request.email.subject} through Hedwig, Alfred, Pam, Creed, and Batman.`,
  );

  const parsed = await parseInboundEmail({
    ...request.email,
    id: emailId,
  });

  recordDecision(
    decisions,
    "comms_agent",
    "email_parse",
    `Parsed the inbound email into a structured summary with confidence ${parsed.confidenceScore} and ${parsed.eisenhower.label} urgency.`,
  );
  logAgentAction("comms_agent", "parsed inbound email.", {
    emailId,
    actionRequired: parsed.actionRequired,
    actionType: parsed.actionType,
    confidenceScore: parsed.confidenceScore,
    quadrant: parsed.eisenhower.quadrant,
  });

  if (parsed.amount) {
    recordDecision(
      decisions,
      "finance_agent",
      "finance_signal",
      `Detected financial context (${parsed.amount}) and flagged it for Oscar-aware follow-up if needed.`,
    );
    logAgentAction("finance_agent", "flagged finance context from the email.", {
      emailId,
      amount: parsed.amount,
    });
  }

  const approval = evaluateApproval(parsed, request.approvals, decisions);
  const tasks = await createEmailTasks(emailId, parsed, decisions);
  const reminderDrafts = await createReminderDrafts(emailId, tasks[0]?.taskId || "", parsed, approval, decisions);

  const record = {
    id: emailId,
    rawEmail: {
      ...request.email,
      id: emailId,
    },
    parsedEmail: parsed,
    tasks,
    reminderDrafts,
    agentDecisions: decisions,
    approval,
    createdAt: processingStartedAt,
    updatedAt: nowIso(),
    processingStartedAt,
    processingCompletedAt: nowIso(),
  };

  await saveEmailRecord(record, decisions);
  const respondingAgents: JarbisAgentSystemName[] = ["comms_agent", "task_agent", "calendar_agent", "memory_agent", "guardian_agent"];
  if (parsed.amount) {
    respondingAgents.splice(3, 0, "finance_agent");
  }

  return {
    record: {
      ...record,
      agentDecisions: decisions,
    },
    orchestrator: {
      systemName: getAgentRegistryEntry("jarbis_core").systemName,
      displayName: getAgentRegistryEntry("jarbis_core").displayName,
    },
    agents: respondingAgents
      .map((systemName) => getAgentRegistryEntry(systemName))
      .map((agent) => ({
        systemName: agent.systemName,
        displayName: agent.displayName,
      })),
  };
}
