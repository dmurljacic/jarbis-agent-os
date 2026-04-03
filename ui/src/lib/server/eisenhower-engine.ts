/**
 * Shared Eisenhower prioritization engine for Alfred, Hedwig, Pam, and routes.
 *
 * This keeps prioritization logic in one place so standalone UI tools and
 * agent-driven flows do not drift apart over time.
 */
import { generateWithOllama } from "@/lib/server/ollama";
import type {
  EisenhowerClassificationInput,
  EisenhowerClassificationResult,
  EisenhowerQuadrant,
  PrioritizedTaskRecommendation,
} from "@/lib/types";

type ClassifiedTask = {
  id: string;
  urgent: boolean;
  important: boolean;
  rationale: string;
};

function now() {
  return new Date();
}

function clampScore(value: number) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function quadrantFromFlags(urgent: boolean, important: boolean): EisenhowerQuadrant {
  if (urgent && important) {
    return "do";
  }
  if (!urgent && important) {
    return "schedule";
  }
  if (urgent && !important) {
    return "delegate";
  }
  return "eliminate";
}

function quadrantLabel(quadrant: EisenhowerQuadrant): EisenhowerClassificationResult["label"] {
  if (quadrant === "do") {
    return "Urgent + Important";
  }
  if (quadrant === "schedule") {
    return "Not Urgent + Important";
  }
  if (quadrant === "delegate") {
    return "Urgent + Not Important";
  }
  return "Not Urgent + Not Important";
}

function scoreClassification(urgent: boolean, important: boolean, dueSoon: boolean) {
  return clampScore((important ? 60 : 20) + (urgent ? 25 : 0) + (dueSoon ? 15 : 0));
}

function buildClassification(
  input: EisenhowerClassificationInput,
  urgent: boolean,
  important: boolean,
  rationale: string,
  source: "ollama" | "heuristic",
  model?: string,
) {
  const dueDate = input.dueDate ? new Date(`${input.dueDate}T23:59:59`) : null;
  const reminder = input.reminderAt ? new Date(input.reminderAt) : null;
  const referenceNow = now();
  const dueSoon =
    Boolean(reminder && reminder <= referenceNow) ||
    Boolean(dueDate && (dueDate.getTime() - referenceNow.getTime()) / (1000 * 60 * 60 * 24) <= 3);
  const quadrant = quadrantFromFlags(urgent, important);

  return {
    urgent,
    important,
    quadrant,
    label: quadrantLabel(quadrant),
    rationale,
    score: scoreClassification(urgent, important, dueSoon),
    source,
    model,
  } satisfies EisenhowerClassificationResult;
}

function heuristicClassification(input: EisenhowerClassificationInput) {
  const dueDate = input.dueDate ? new Date(`${input.dueDate}T23:59:59`) : null;
  const reminder = input.reminderAt ? new Date(input.reminderAt) : null;
  const referenceNow = now();
  const daysUntilDue = dueDate ? (dueDate.getTime() - referenceNow.getTime()) / (1000 * 60 * 60 * 24) : null;
  const combined = `${input.title} ${input.notes || ""} ${input.project || ""} ${input.sourceContext || ""}`.toLowerCase();
  let urgent =
    Boolean(reminder && reminder <= referenceNow) ||
    (daysUntilDue !== null && daysUntilDue <= 3) ||
    /\basap|urgent|today|tomorrow|deadline|confirm|reply\b/.test(combined);
  let important =
    Boolean(input.project) ||
    /\bbudget|plan|doctor|dentist|review|approval|ynab|invoice|family|contractor|house|payment|follow up\b/.test(combined);

  if ((input.senderImportance || 0) >= 0.8) {
    important = true;
  }

  if ((input.actionRequiredConfidence || 0) >= 0.85 && (daysUntilDue !== null && daysUntilDue <= 7)) {
    urgent = true;
  }

  if (input.financialRisk || input.projectRisk) {
    important = true;
  }

  if (input.priorityOverride === "urgent") {
    urgent = true;
  }
  if (input.priorityOverride === "important") {
    important = true;
  }
  if (input.priorityOverride === "defer") {
    urgent = false;
  }

  const rationale = urgent
    ? "Time-sensitive signals or a near deadline put this near the top."
    : important
      ? "This ties back to a meaningful commitment, project, or consequence."
      : "No strong deadline or high-impact signal was detected yet.";

  return buildClassification(input, urgent, important, rationale, "heuristic");
}

function extractJsonArray(raw: string): ClassifiedTask[] | null {
  const start = raw.indexOf("[");
  const end = raw.lastIndexOf("]");
  if (start === -1 || end === -1 || end <= start) {
    return null;
  }

  try {
    return JSON.parse(raw.slice(start, end + 1)) as ClassifiedTask[];
  } catch {
    return null;
  }
}

async function classifyWithOllama(inputs: EisenhowerClassificationInput[]) {
  const prompt = [
    "You are classifying personal work with Eisenhower logic.",
    "Return JSON only as an array of objects with keys: id, urgent, important, rationale.",
    "Urgent means actively time-sensitive soon.",
    "Important means tied to meaningful goals, health, finances, family, or high-value outcomes.",
    `Items: ${JSON.stringify(inputs.map((item, index) => ({
      id: item.id || `item_${index + 1}`,
      title: item.title,
      notes: item.notes || "",
      project: item.project || "",
      dueDate: item.dueDate || "",
      reminderAt: item.reminderAt || "",
      sourceContext: item.sourceContext || "",
      senderImportance: item.senderImportance || 0,
      actionRequiredConfidence: item.actionRequiredConfidence || 0,
      financialRisk: Boolean(item.financialRisk),
      projectRisk: Boolean(item.projectRisk),
      priorityOverride: item.priorityOverride || "",
    })))}.`,
  ].join("\n");

  const result = await generateWithOllama(prompt, { temperature: 0.1 });
  return {
    items: result.ok && result.response ? extractJsonArray(result.response) : null,
    model: result.model,
  };
}

export async function classifyPriority(input: EisenhowerClassificationInput): Promise<EisenhowerClassificationResult> {
  const [result] = await classifyPriorityBatch([input]);
  return result;
}

export async function classifyPriorityBatch(
  inputs: EisenhowerClassificationInput[],
): Promise<EisenhowerClassificationResult[]> {
  if (inputs.length === 0) {
    return [];
  }

  const ollamaResult = await classifyWithOllama(inputs);
  if (ollamaResult.items && ollamaResult.items.length === inputs.length) {
    return inputs.map((input, index) => {
      const item = ollamaResult.items?.[index];
      return buildClassification(
        input,
        Boolean(item?.urgent),
        Boolean(item?.important),
        item?.rationale || "Ollama classified this item.",
        "ollama",
        ollamaResult.model,
      );
    });
  }

  return inputs.map((input) => heuristicClassification(input));
}

export async function prioritizeTasks(tasks: EisenhowerClassificationInput[]) {
  const classifications = await classifyPriorityBatch(tasks);

  return tasks
    .map((task, index) => ({
      id: task.id || `item_${index + 1}`,
      title: task.title,
      classification: classifications[index],
    }))
    .sort((left, right) => right.classification.score - left.classification.score);
}

export async function recommendNextActions(tasks: EisenhowerClassificationInput[]) {
  const prioritized = await prioritizeTasks(tasks);
  return prioritized.slice(0, 3).map((item) => ({
    id: item.id,
    title: item.title,
    quadrant: item.classification.quadrant,
    rationale: item.classification.rationale,
    score: item.classification.score,
  })) satisfies PrioritizedTaskRecommendation[];
}
