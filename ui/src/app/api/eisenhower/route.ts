import { NextRequest, NextResponse } from "next/server";
import { runAlfredTaskPrioritization } from "@/lib/server/agent-intelligence";

type InputTask = {
  id: string;
  title: string;
  project?: string;
  dueDate?: string;
  reminderAt?: string;
  notes?: string;
};

export async function POST(request: NextRequest) {
  const body = (await request.json()) as { tasks?: InputTask[] };
  const tasks = body.tasks || [];

  const prioritized = await runAlfredTaskPrioritization(
    tasks.map((task) => ({
      id: task.id,
      title: task.title,
      project: task.project,
      dueDate: task.dueDate,
      reminderAt: task.reminderAt,
      notes: task.notes,
      sourceContext: "tasks_api",
    })),
  );

  return NextResponse.json({
    items: prioritized.map((item) => ({
      id: item.id,
      urgent: item.classification.urgent,
      important: item.classification.important,
      rationale: item.classification.rationale,
      quadrant: item.classification.quadrant,
      label: item.classification.label,
      score: item.classification.score,
    })),
    source: prioritized.some((item) => item.classification.source === "ollama") ? "ollama" : "fallback",
    model: prioritized.find((item) => item.classification.model)?.classification.model || "",
  });
}
