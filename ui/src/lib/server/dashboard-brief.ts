import { generateWithOllama } from "@/lib/server/ollama";

export type DashboardSuggestionTarget = "ask" | "plans" | "memory" | "review" | "tools";

export type DashboardSuggestion = {
  title: string;
  detail: string;
  target: DashboardSuggestionTarget;
};

export type DashboardBrief = {
  summary: string;
  quick_actions: DashboardSuggestion[];
  suggestions: DashboardSuggestion[];
  focus_items: Array<{
    title: string;
    detail: string;
    level: "high" | "medium";
  }>;
};

export type DashboardBriefContext = {
  recipeCount: number;
  pendingApprovals: number;
  dinners: Array<{ date: string; recipeName: string }>;
  recipeNames: string[];
};

export type DashboardBriefResponse = DashboardBrief & {
  metadata: {
    model: string;
    source: "ollama" | "fallback";
    recipe_count: number;
    pending_approvals: number;
    active_plan_count: number;
  };
};

export function buildFallbackBrief(input: DashboardBriefContext): DashboardBrief {
  const nextDinners = input.dinners.slice(0, 3);

  return {
    summary:
      input.pendingApprovals > 0
        ? `You have ${input.pendingApprovals} recipe approvals waiting, ${input.recipeCount} saved recipes, and ${nextDinners.length} dinners already mapped in your current plan.`
        : `You have ${input.recipeCount} saved recipes and ${nextDinners.length} dinners in your current plan. Jarbis is ready to help turn that into a cleaner weekly workflow.`,
    quick_actions: [
      {
        title: "Review recipe approvals",
        detail: input.pendingApprovals > 0 ? `${input.pendingApprovals} uploads are waiting to be saved.` : "Open recipes and add a fresh recipe photo.",
        target: "memory",
      },
      {
        title: "Open active meal plan",
        detail: nextDinners[0]?.recipeName ? `Next up: ${nextDinners[0].recipeName}.` : "See what is already planned for dinner.",
        target: "plans",
      },
      {
        title: "Ask Jarbis for a grocery pass",
        detail: "Use your saved recipes and current dinners to build the next shopping list.",
        target: "ask",
      },
    ],
    suggestions: [
      {
        title: "Create a Costco-first grocery list",
        detail: "Use the current meal plan and saved recipes to generate the next trip.",
        target: "ask",
      },
      {
        title: "Clean up OCR-heavy recipes",
        detail: "Some imported recipes likely need a quick review before they are useful.",
        target: "memory",
      },
      {
        title: "Refresh this week's dinners",
        detail: "Use saved recipes to swap weak meals for stronger repeats.",
        target: "plans",
      },
    ],
    focus_items: [
      {
        title: input.pendingApprovals > 0 ? "Pending recipe approvals" : "Recipe library growth",
        detail: input.pendingApprovals > 0
          ? "Uploaded recipes are not in your library until you review and save them."
          : "Add a few more recipes so future meal plans have better options.",
        level: "high",
      },
      {
        title: "Active dinners",
        detail: nextDinners.length > 0
          ? nextDinners.map((dinner) => dinner.recipeName || "Untitled dinner").join(", ")
          : "No current dinners are mapped yet.",
        level: "medium",
      },
      {
        title: "Recipe planning surface",
        detail: input.recipeCount > 0 ? `${input.recipeCount} recipes are available for planning and grocery workflows.` : "Add your first saved recipe to start planning.",
        level: "medium",
      },
    ],
  };
}

function extractJsonObject(raw: string): DashboardBrief | null {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    return null;
  }

  try {
    return JSON.parse(raw.slice(start, end + 1)) as DashboardBrief;
  } catch {
    return null;
  }
}

export async function generateDashboardBrief(input: DashboardBriefContext): Promise<DashboardBriefResponse> {
  const fallback = buildFallbackBrief(input);
  const prompt = [
    "You are Jarbis, a local-first personal assistant.",
    "Return JSON only.",
    "Create a concise dashboard brief for the home screen with this exact shape:",
    '{"summary":"string","quick_actions":[{"title":"string","detail":"string","target":"ask|plans|memory|review|tools"}],"suggestions":[{"title":"string","detail":"string","target":"ask|plans|memory|review|tools"}],"focus_items":[{"title":"string","detail":"string","level":"high|medium"}]}',
    "Keep the summary under 40 words.",
    "Keep quick_actions to exactly 3 items, suggestions to exactly 3 items, focus_items to exactly 3 items.",
    "Prefer concrete, actionable suggestions grounded in the user's real data.",
    `Saved recipes: ${input.recipeCount}.`,
    `Pending recipe approvals: ${input.pendingApprovals}.`,
    `Recipe names: ${input.recipeNames.join(", ") || "none"}.`,
    `Upcoming dinners: ${input.dinners.map((item) => `${item.date}:${item.recipeName || "Untitled"}`).join(" | ") || "none"}.`,
  ].join("\n");

  const result = await generateWithOllama(prompt);
  const ollamaBrief = result.ok && result.response ? extractJsonObject(result.response) : null;
  const brief = ollamaBrief || fallback;

  return {
    ...brief,
    metadata: {
      model: result.model,
      source: ollamaBrief ? "ollama" : "fallback",
      recipe_count: input.recipeCount,
      pending_approvals: input.pendingApprovals,
      active_plan_count: input.dinners.length,
    },
  };
}
