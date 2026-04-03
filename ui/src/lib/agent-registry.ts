import type { JarbisAgentMode, JarbisAgentRegistryEntry, JarbisAgentSystemName } from "@/lib/types";

export const JARBIS_AGENT_REGISTRY: Record<JarbisAgentSystemName, JarbisAgentRegistryEntry> = {
  jarbis_core: {
    systemName: "jarbis_core",
    displayName: "Jarbis",
    domain: "orchestration",
    responsibilities: [
      "Coordinate multi-agent workflows and route requests to the right specialist agent.",
      "Own Builder-oriented system changes, repo-aware planning, and high-level workflow sequencing.",
    ],
    allowedTools: ["orchestrator", "builder_plans", "repo_inspector", "feature_flags", "backup_restore"],
    handoffTargets: ["comms_agent", "calendar_agent", "task_agent", "memory_agent", "guardian_agent", "finance_agent"],
    orchestratorModes: ["builder"],
    sharedEngines: ["monte_carlo", "eisenhower"],
  },
  comms_agent: {
    systemName: "comms_agent",
    displayName: "Hedwig",
    domain: "email_comms",
    responsibilities: [
      "Parse inbound email and inbox content into structured action-oriented summaries.",
      "Identify action requirements, dates, reminders, and follow-up opportunities from message content.",
    ],
    allowedTools: ["email_parser", "html_to_text", "message_summarizer", "eisenhower"],
    handoffTargets: ["task_agent", "calendar_agent", "memory_agent", "guardian_agent"],
    orchestratorModes: ["email_comms"],
    sharedEngines: ["eisenhower"],
  },
  calendar_agent: {
    systemName: "calendar_agent",
    displayName: "Pam",
    domain: "calendar_tasks",
    responsibilities: [
      "Draft reminders and calendar-oriented follow-ups from high-confidence signals.",
      "Protect the live calendar from ambiguous or unsafe writes.",
    ],
    allowedTools: ["calendar_drafts", "reminder_drafts", "date_parsing", "eisenhower"],
    handoffTargets: ["task_agent", "memory_agent", "guardian_agent"],
    orchestratorModes: ["calendar_tasks", "travel"],
    sharedEngines: ["eisenhower"],
  },
  task_agent: {
    systemName: "task_agent",
    displayName: "Alfred",
    domain: "calendar_tasks",
    responsibilities: [
      "Turn structured inputs into tasks, action items, and follow-up work.",
      "Choose sensible task statuses and due-date defaults based on confidence and urgency.",
    ],
    allowedTools: ["task_creation", "task_updates", "follow_up_planning", "eisenhower"],
    handoffTargets: ["calendar_agent", "memory_agent", "guardian_agent"],
    orchestratorModes: ["calendar_tasks"],
    sharedEngines: ["eisenhower"],
  },
  finance_agent: {
    systemName: "finance_agent",
    displayName: "Oscar",
    domain: "finance",
    responsibilities: [
      "Handle affordability, budget context, and finance-linked planning decisions.",
      "Flag finance-sensitive emails and tasks for the right review path.",
    ],
    allowedTools: ["money_context", "ynab_context", "finance_review", "monte_carlo"],
    handoffTargets: ["guardian_agent", "memory_agent", "calendar_agent"],
    orchestratorModes: ["finance"],
    sharedEngines: ["monte_carlo"],
  },
  homeops_agent: {
    systemName: "homeops_agent",
    displayName: "Bob",
    domain: "housing_home",
    responsibilities: [
      "Track home projects, contractors, and household follow-up work.",
    ],
    allowedTools: ["tasks", "calendar_drafts", "project_notes", "monte_carlo"],
    handoffTargets: ["task_agent", "calendar_agent", "memory_agent"],
    orchestratorModes: ["housing_home"],
    sharedEngines: ["monte_carlo"],
  },
  provisioning_agent: {
    systemName: "provisioning_agent",
    displayName: "ChefBoyarbis",
    domain: "groceries_receipts",
    responsibilities: [
      "Coordinate groceries, recipes, and meal-prep adjacent planning.",
    ],
    allowedTools: ["grocery_lists", "recipes", "meal_plan"],
    handoffTargets: ["memory_agent", "task_agent"],
    orchestratorModes: ["groceries_receipts", "meal_planning"],
    sharedEngines: ["eisenhower"],
  },
  groundskeeper_agent: {
    systemName: "groundskeeper_agent",
    displayName: "Neville",
    domain: "yard_garden",
    responsibilities: [
      "Plan yard, garden, and seasonal outdoor work.",
    ],
    allowedTools: ["tasks", "calendar_drafts", "weather_context", "monte_carlo", "eisenhower"],
    handoffTargets: ["calendar_agent", "task_agent", "memory_agent"],
    orchestratorModes: ["yard_garden"],
    sharedEngines: ["monte_carlo", "eisenhower"],
  },
  leisure_agent: {
    systemName: "leisure_agent",
    displayName: "Kelly",
    domain: "entertainment_streaming",
    responsibilities: [
      "Handle entertainment, streaming, and recommendation workflows.",
    ],
    allowedTools: ["streaming", "recommendations", "watchlists"],
    handoffTargets: ["memory_agent"],
    orchestratorModes: ["entertainment_streaming"],
  },
  memory_agent: {
    systemName: "memory_agent",
    displayName: "Creed",
    domain: "memory",
    responsibilities: [
      "Persist reusable records, logs, and cross-linked workflow artifacts.",
      "Store raw inputs alongside normalized outputs and agent decisions.",
    ],
    allowedTools: ["persistence", "obsidian", "backup_restore"],
    handoffTargets: ["guardian_agent", "jarbis_core"],
  },
  guardian_agent: {
    systemName: "guardian_agent",
    displayName: "Batman",
    domain: "approvals",
    responsibilities: [
      "Enforce approval gates, safety rules, and ambiguity guardrails.",
      "Block risky actions until the user explicitly approves them.",
    ],
    allowedTools: ["approvals", "policy_checks", "safety_rules"],
    handoffTargets: ["jarbis_core", "memory_agent"],
  },
};

const MODE_PRIMARY_AGENT: Record<JarbisAgentMode, JarbisAgentSystemName> = {
  builder: "jarbis_core",
  finance: "finance_agent",
  groceries_receipts: "provisioning_agent",
  housing_home: "homeops_agent",
  yard_garden: "groundskeeper_agent",
  entertainment_streaming: "leisure_agent",
  calendar_tasks: "task_agent",
  email_comms: "comms_agent",
  travel: "calendar_agent",
  meal_planning: "provisioning_agent",
};

export function listRegisteredAgents() {
  return Object.values(JARBIS_AGENT_REGISTRY);
}

export function getAgentRegistryEntry(systemName: JarbisAgentSystemName) {
  return JARBIS_AGENT_REGISTRY[systemName];
}

export function getAgentDisplayName(systemName: JarbisAgentSystemName) {
  return getAgentRegistryEntry(systemName).displayName;
}

export function getPrimaryAgentForMode(mode: JarbisAgentMode) {
  return getAgentRegistryEntry(MODE_PRIMARY_AGENT[mode]);
}

export function getSupportingAgentsForMode(mode: JarbisAgentMode) {
  const primary = getPrimaryAgentForMode(mode);
  return primary.handoffTargets.map((systemName) => getAgentRegistryEntry(systemName));
}
