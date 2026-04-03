import { getAgentRegistryEntry } from "@/lib/agent-registry";
import { getEngineDefinition } from "@/lib/engine-registry";
import type { AppNavItem, JarbisModuleDefinition, JarbisModuleKey } from "@/lib/types";

const MODULE_DEFINITIONS: JarbisModuleDefinition[] = [
  {
    key: "dashboard",
    label: "Dashboard",
    href: "/",
    description: "Overview, quick actions, and cross-module guidance from Jarbis.",
    leadAgentSystemName: "jarbis_core",
    supportingAgentSystemNames: ["task_agent", "calendar_agent", "guardian_agent"],
    sharedEngines: ["eisenhower"],
    routePrefixes: ["/"],
  },
  {
    key: "money",
    label: "Money",
    href: "/money",
    description: "Affordability, planning, and upcoming cash decisions with YNAB-safe rules.",
    leadAgentSystemName: "finance_agent",
    supportingAgentSystemNames: ["task_agent", "memory_agent", "guardian_agent"],
    sharedEngines: ["monte_carlo"],
    routePrefixes: ["/money", "/cfo"],
  },
  {
    key: "home",
    label: "Home",
    href: "/home",
    description: "Projects, contractors, and household decisions that need planning.",
    leadAgentSystemName: "homeops_agent",
    supportingAgentSystemNames: ["finance_agent", "task_agent", "memory_agent"],
    sharedEngines: ["monte_carlo"],
    routePrefixes: ["/home"],
  },
  {
    key: "tasks",
    label: "Tasks",
    href: "/tasks",
    description: "Action items, follow-ups, and prioritization with Eisenhower support.",
    leadAgentSystemName: "task_agent",
    supportingAgentSystemNames: ["calendar_agent", "memory_agent", "guardian_agent"],
    sharedEngines: ["eisenhower"],
    routePrefixes: ["/tasks"],
  },
  {
    key: "calendar",
    label: "Calendar",
    href: "/calendar",
    description: "Scheduling, reminders, and planning blocks grounded in your real calendar.",
    leadAgentSystemName: "calendar_agent",
    supportingAgentSystemNames: ["task_agent", "guardian_agent", "memory_agent"],
    sharedEngines: ["eisenhower"],
    routePrefixes: ["/calendar"],
  },
  {
    key: "inbox",
    label: "Inbox",
    href: "/inbox",
    description: "Inbound email triage, action extraction, and review-ready follow-up.",
    leadAgentSystemName: "comms_agent",
    supportingAgentSystemNames: ["task_agent", "calendar_agent", "memory_agent", "guardian_agent"],
    sharedEngines: ["eisenhower"],
    routePrefixes: ["/inbox"],
  },
  {
    key: "food",
    label: "Food",
    href: "/food",
    description: "Recipes, meal planning, and grocery prep in one calmer workflow.",
    leadAgentSystemName: "provisioning_agent",
    supportingAgentSystemNames: ["task_agent", "memory_agent"],
    sharedEngines: ["eisenhower"],
    routePrefixes: ["/food", "/meal-plan", "/grocery", "/recipes"],
  },
  {
    key: "yard",
    label: "Yard",
    href: "/yard",
    description: "Outdoor planning, maintenance windows, and seasonal follow-up work.",
    leadAgentSystemName: "groundskeeper_agent",
    supportingAgentSystemNames: ["calendar_agent", "task_agent", "memory_agent"],
    sharedEngines: ["monte_carlo", "eisenhower"],
    routePrefixes: ["/yard"],
  },
  {
    key: "entertainment",
    label: "Entertainment",
    href: "/streaming",
    description: "Watchlists, recommendations, and what to watch next.",
    leadAgentSystemName: "leisure_agent",
    supportingAgentSystemNames: ["memory_agent"],
    sharedEngines: [],
    routePrefixes: ["/streaming"],
  },
  {
    key: "memory",
    label: "Memory",
    href: "/memory",
    description: "Local knowledge, notes, receipts, logs, and long-term memory traces.",
    leadAgentSystemName: "memory_agent",
    supportingAgentSystemNames: ["jarbis_core", "guardian_agent"],
    sharedEngines: [],
    routePrefixes: ["/memory"],
  },
  {
    key: "approvals",
    label: "Approvals",
    href: "/approvals",
    description: "Safety gates, blocked actions, and decisions waiting on you.",
    leadAgentSystemName: "guardian_agent",
    supportingAgentSystemNames: ["jarbis_core", "memory_agent"],
    sharedEngines: ["eisenhower"],
    routePrefixes: ["/approvals"],
  },
  {
    key: "builder_agents",
    label: "Builder / Agents",
    href: "/builder",
    description: "Builder plans, agent workflows, and the system that improves Jarbis itself.",
    leadAgentSystemName: "jarbis_core",
    supportingAgentSystemNames: ["memory_agent", "guardian_agent"],
    sharedEngines: ["monte_carlo", "eisenhower"],
    routePrefixes: ["/builder"],
  },
];

const TOOL_NAV_ITEMS: AppNavItem[] = [
  {
    href: "/simulator",
    label: "Simulator",
    secondaryLabel: "Monte Carlo",
    description: "Advanced planning workspace for affordability, retirement, and scenario analysis.",
    section: "tool",
  },
  {
    href: "/chat",
    label: "Ask",
    secondaryLabel: "Jarbis",
    description: "Chat with Jarbis through your local model stack.",
    section: "tool",
  },
];

const SYSTEM_NAV_ITEMS: AppNavItem[] = [
  {
    href: "/settings",
    label: "Settings",
    secondaryLabel: "System",
    description: "Preferences, feature flags, integrations, and provider setup.",
    section: "system",
  },
];

export function listModuleDefinitions() {
  return MODULE_DEFINITIONS;
}

export function getModuleDefinition(key: JarbisModuleKey) {
  return MODULE_DEFINITIONS.find((module) => module.key === key) || null;
}

export function findModuleDefinitionForPath(pathname: string) {
  return (
    MODULE_DEFINITIONS.find((module) =>
      module.routePrefixes.some((prefix) => {
        if (prefix === "/") {
          return pathname === "/";
        }

        return pathname === prefix || pathname.startsWith(`${prefix}/`);
      }),
    ) || null
  );
}

export function toModuleNavItems() {
  return MODULE_DEFINITIONS.map((moduleDef) => ({
    href: moduleDef.href,
    label: moduleDef.label,
    description: moduleDef.description,
    secondaryLabel: getAgentRegistryEntry(moduleDef.leadAgentSystemName).displayName,
    section: "module" as const,
    moduleKey: moduleDef.key,
  }));
}

export function listToolNavItems() {
  return TOOL_NAV_ITEMS;
}

export function listSystemNavItems() {
  return SYSTEM_NAV_ITEMS;
}

export function describeModuleOwnership(key: JarbisModuleKey) {
  const moduleDef = getModuleDefinition(key);
  if (!moduleDef) {
    return null;
  }

  return {
    ...moduleDef,
    leadAgent: getAgentRegistryEntry(moduleDef.leadAgentSystemName),
    supportingAgents: moduleDef.supportingAgentSystemNames.map((systemName) => getAgentRegistryEntry(systemName)),
    sharedEngineDefinitions: moduleDef.sharedEngines.map((engine) => getEngineDefinition(engine)),
  };
}
