import type { JarbisEngineDefinition, JarbisSharedEngine } from "@/lib/types";

const ENGINE_REGISTRY: Record<JarbisSharedEngine, JarbisEngineDefinition> = {
  monte_carlo: {
    key: "monte_carlo",
    label: "Monte Carlo",
    summary: "Scenario-based planning for affordability, long-range tradeoffs, and downside risk.",
    capabilities: [
      "Affordability analysis",
      "Retirement planning",
      "Large purchase tradeoffs",
      "Project cost safety checks",
    ],
    primaryFunctions: [
      "evaluate_plan(...)",
      "evaluate_home_purchase(...)",
      "evaluate_retirement_plan(...)",
      "evaluate_large_purchase(...)",
      "evaluate_project_cost(...)",
    ],
  },
  eisenhower: {
    key: "eisenhower",
    label: "Eisenhower",
    summary: "Urgency and importance prioritization for action ordering, scheduling, and review paths.",
    capabilities: [
      "Task prioritization",
      "Email urgency classification",
      "Reminder versus calendar drafting",
      "Recommendation ordering",
    ],
    primaryFunctions: [
      "classify_priority(...)",
      "prioritize_tasks(...)",
      "recommend_next_actions(...)",
    ],
  },
};

export function listRegisteredEngines() {
  return Object.values(ENGINE_REGISTRY);
}

export function getEngineDefinition(key: JarbisSharedEngine) {
  return ENGINE_REGISTRY[key];
}

export function getEngineLabel(key: JarbisSharedEngine) {
  return getEngineDefinition(key).label;
}
