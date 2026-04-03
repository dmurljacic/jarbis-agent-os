import type {
  JarbisAgentMode,
  JarbisAgentModeContract,
  JarbisDomainAgentMode,
  OrchestratorMessage,
  OrchestratorModeMatch,
  OrchestratorRequest,
  OrchestratorRouteDecision,
} from "@/lib/types";
import { listDomainAgentModeDefinitions } from "@/lib/agent-mode-definitions";
import { getPrimaryAgentForMode, getSupportingAgentsForMode } from "@/lib/agent-registry";

type RoutingRuleSet = {
  terms: string[];
  phrases?: string[];
  score: number;
  reason: string;
};

const DOMAIN_MODE_SURFACES: Record<
  JarbisDomainAgentMode,
  Pick<JarbisAgentModeContract, "routeEntryPoints" | "serviceEntryPoints" | "modelEntryPoints" | "uiEntryPoints" | "implemented">
> = {
  finance: {
    routeEntryPoints: ["ui/src/app/api/money-events", "ui/src/app/api/cfo", "ui/src/app/api/money-calendar-sync"],
    serviceEntryPoints: ["ui/src/lib/server/money-calendar.ts", "ui/src/lib/server/cfo.ts", "ui/src/lib/server/cfo-sync.ts"],
    modelEntryPoints: ["services/money_calendar_sync.py", "integrations/ynab_client.py", "tools/plaid_tool.py"],
    uiEntryPoints: ["ui/src/app/money/page.tsx", "ui/src/app/cfo/page.tsx"],
    implemented: true,
  },
  groceries_receipts: {
    routeEntryPoints: ["ui/src/app/api/grocery", "ui/src/app/api/approve-recipe"],
    serviceEntryPoints: ["ui/src/lib/server/store.ts"],
    modelEntryPoints: ["tools", "services"],
    uiEntryPoints: ["ui/src/app/grocery/page.tsx", "ui/src/components/grocery"],
    implemented: true,
  },
  housing_home: {
    routeEntryPoints: ["ui/src/app/api/tasks", "ui/src/app/api/calendar"],
    serviceEntryPoints: ["ui/src/lib/server/store.ts", "ui/src/lib/server/calendar.ts"],
    modelEntryPoints: ["agents/home_agent.py", "core/orchestrator.py"],
    uiEntryPoints: ["ui/src/app/tasks/page.tsx", "ui/src/app/calendar/page.tsx"],
    implemented: false,
  },
  yard_garden: {
    routeEntryPoints: ["ui/src/app/api/tasks", "ui/src/app/api/calendar"],
    serviceEntryPoints: ["ui/src/lib/server/store.ts", "ui/src/lib/server/calendar.ts"],
    modelEntryPoints: ["agents/home_agent.py", "core/orchestrator.py"],
    uiEntryPoints: ["ui/src/app/tasks/page.tsx", "ui/src/app/calendar/page.tsx"],
    implemented: false,
  },
  entertainment_streaming: {
    routeEntryPoints: ["ui/src/app/api/streaming"],
    serviceEntryPoints: ["ui/src/lib/server/streaming.ts"],
    modelEntryPoints: ["integrations/tmdb_client.py", "tools/tmdb_tool.py", "agents/entertainment_agent.py"],
    uiEntryPoints: ["ui/src/app/streaming/page.tsx"],
    implemented: true,
  },
  calendar_tasks: {
    routeEntryPoints: ["ui/src/app/api/tasks", "ui/src/app/api/calendar", "ui/src/app/api/eisenhower"],
    serviceEntryPoints: ["ui/src/lib/server/store.ts", "ui/src/lib/server/calendar.ts"],
    modelEntryPoints: ["ui/src/lib/server/ollama.ts"],
    uiEntryPoints: ["ui/src/app/tasks/page.tsx", "ui/src/app/calendar/page.tsx"],
    implemented: true,
  },
  email_comms: {
    routeEntryPoints: ["ui/src/app/api/settings", "ui/src/app/api/tasks"],
    serviceEntryPoints: ["ui/src/lib/server/store.ts"],
    modelEntryPoints: ["services", "integrations"],
    uiEntryPoints: ["ui/src/app/settings/page.tsx", "ui/src/app/tasks/page.tsx"],
    implemented: false,
  },
  travel: {
    routeEntryPoints: ["ui/src/app/api/calendar", "ui/src/app/api/tasks"],
    serviceEntryPoints: ["ui/src/lib/server/calendar.ts", "ui/src/lib/server/store.ts"],
    modelEntryPoints: ["services", "tools"],
    uiEntryPoints: ["ui/src/app/calendar/page.tsx", "ui/src/app/tasks/page.tsx"],
    implemented: false,
  },
  meal_planning: {
    routeEntryPoints: ["ui/src/app/api/meal-plan", "ui/src/app/api/recipes"],
    serviceEntryPoints: ["ui/src/lib/server/store.ts"],
    modelEntryPoints: ["services", "tools"],
    uiEntryPoints: ["ui/src/app/meal-plan/page.tsx", "ui/src/app/recipes/page.tsx"],
    implemented: true,
  },
};

const AGENT_MODE_CONTRACTS: Record<JarbisAgentMode, JarbisAgentModeContract> = {
  builder: {
    mode: "builder",
    label: "Builder",
    description: "Plans and coordinates product or codebase changes for Jarbis itself.",
    routeEntryPoints: ["ui/src/app/api/builder", "ui/src/app/api/builder/requests"],
    serviceEntryPoints: ["ui/src/lib/server/builder.ts", "ui/src/lib/server/builder-requests.ts", "ui/src/lib/server/repo-inspector.ts"],
    modelEntryPoints: ["ui/src/lib/server/builder-prompts.ts", "ui/src/lib/builder-codex-prompt.ts"],
    uiEntryPoints: ["ui/src/app/builder/page.tsx", "ui/src/components/builder"],
    implemented: true,
    ownerAgentSystemName: "jarbis_core",
    ownerAgentDisplayName: "Jarbis",
  },
  ...Object.fromEntries(
    listDomainAgentModeDefinitions().map((definition) => [
      definition.mode,
      {
        mode: definition.mode,
        label: definition.name,
        description: definition.purpose,
        routeEntryPoints: DOMAIN_MODE_SURFACES[definition.mode].routeEntryPoints,
        serviceEntryPoints: DOMAIN_MODE_SURFACES[definition.mode].serviceEntryPoints,
        modelEntryPoints: DOMAIN_MODE_SURFACES[definition.mode].modelEntryPoints,
        uiEntryPoints: DOMAIN_MODE_SURFACES[definition.mode].uiEntryPoints,
        implemented: DOMAIN_MODE_SURFACES[definition.mode].implemented,
        definition,
        ownerAgentSystemName: getPrimaryAgentForMode(definition.mode).systemName,
        ownerAgentDisplayName: getPrimaryAgentForMode(definition.mode).displayName,
      } satisfies JarbisAgentModeContract,
    ]),
  ),
} as Record<JarbisAgentMode, JarbisAgentModeContract>;

const MODE_RULES: Record<JarbisAgentMode, RoutingRuleSet[]> = {
  builder: [
    {
      terms: ["jarbis", "repo", "repository", "codebase", "feature flag", "build manager", "build request", "build plan", "builder agent", "codex", "orchestrator"],
      phrases: ["improve jarbis", "change jarbis", "build jarbis", "inside my jarbis codebase", "add to jarbis"],
      score: 4,
      reason: "The request explicitly references Jarbis, the repo, or Builder workflows.",
    },
    {
      terms: ["api route", "route handler", "service layer", "schema", "migration", "component", "page", "pocketbase", "next.js", "fastapi", "prompt template"],
      phrases: ["add a new route", "create a new page", "implement a feature", "change the architecture", "update the schema"],
      score: 2,
      reason: "The request sounds like implementation work inside the Jarbis codebase.",
    },
  ],
  finance: [
    {
      terms: ["budget", "money", "finance", "ynab", "plaid", "account", "cashflow", "retirement", "debt", "mortgage", "investment", "cfo"],
      phrases: ["monthly budget", "sync ynab", "financial plan"],
      score: 3,
      reason: "The request uses finance and budgeting language.",
    },
  ],
  groceries_receipts: [
    {
      terms: ["grocery", "groceries", "shopping list", "receipt", "receipts", "costco", "supermarket", "buy milk", "pantry"],
      phrases: ["add to groceries", "grocery list"],
      score: 3,
      reason: "The request is about grocery capture or shopping flow.",
    },
  ],
  housing_home: [
    {
      terms: ["house", "home", "repair", "renovation", "plumber", "hvac", "roof", "appliance", "cleaning", "maintenance", "contractor"],
      phrases: ["home project", "fix the house", "house maintenance"],
      score: 3,
      reason: "The request is about household operations or repairs.",
    },
  ],
  yard_garden: [
    {
      terms: ["yard", "garden", "lawn", "mulch", "mow", "watering", "plants", "weed", "prune", "compost", "flower bed"],
      phrases: ["yard work", "garden plan", "mow the lawn"],
      score: 3,
      reason: "The request is about yard or garden work.",
    },
  ],
  entertainment_streaming: [
    {
      terms: ["movie", "show", "streaming", "netflix", "hulu", "watch", "episode", "series", "film", "tv", "watchlist", "tmdb"],
      phrases: ["what should i watch", "continue watching"],
      score: 3,
      reason: "The request is about entertainment or streaming.",
    },
  ],
  calendar_tasks: [
    {
      terms: ["calendar", "task", "tasks", "reminder", "schedule", "scheduling", "time block", "todo", "to-do", "deadline", "appointment", "plan my day"],
      phrases: ["add to my calendar", "remind me", "create a task", "schedule this"],
      score: 3,
      reason: "The request is about scheduling, reminders, or tasks.",
    },
  ],
  email_comms: [
    {
      terms: ["email", "gmail", "inbox", "newsletter", "message", "thread", "reply", "unread"],
      phrases: ["check my email", "triage inbox"],
      score: 3,
      reason: "The request is about email or inbox handling.",
    },
  ],
  travel: [
    {
      terms: ["travel", "trip", "flight", "hotel", "itinerary", "vacation", "airbnb", "booking", "passport", "airport"],
      phrases: ["plan a trip", "travel itinerary"],
      score: 3,
      reason: "The request is about travel planning or logistics.",
    },
  ],
  meal_planning: [
    {
      terms: ["meal plan", "meal planning", "dinner", "lunch", "breakfast", "prep session", "meal prep", "menu", "cook this week", "recipe plan"],
      phrases: ["plan meals", "meal prep", "what should we eat"],
      score: 3,
      reason: "The request is about planning meals instead of shopping.",
    },
  ],
};

const BUILDER_CHANGE_TERMS = [
  "add",
  "build",
  "create",
  "change",
  "update",
  "improve",
  "implement",
  "refactor",
  "fix",
  "wire",
  "support",
];

function logEvent(message: string, metadata?: Record<string, unknown>) {
  const payload = metadata ? ` ${JSON.stringify(metadata)}` : "";
  console.info(`[orchestrator] ${message}${payload}`);
}

function normalizeText(value: string) {
  return value.trim().toLowerCase();
}

function historyToText(history?: OrchestratorMessage[]) {
  if (!history || history.length === 0) {
    return "";
  }

  return history
    .slice(-6)
    .map((message) => `${message.role}: ${message.content.trim()}`)
    .join("\n");
}

function matchesTerm(text: string, term: string) {
  return text.includes(term);
}

function addMatchReason(match: OrchestratorModeMatch, reason: string) {
  if (!match.reasons.includes(reason)) {
    match.reasons.push(reason);
  }
}

function addMatchedTerm(match: OrchestratorModeMatch, term: string) {
  if (!match.matchedTerms.includes(term)) {
    match.matchedTerms.push(term);
  }
}

function createEmptyMatch(mode: JarbisAgentMode): OrchestratorModeMatch {
  return {
    mode,
    score: 0,
    matchedTerms: [],
    reasons: [],
  };
}

function scoreMode(mode: JarbisAgentMode, text: string): OrchestratorModeMatch {
  const match = createEmptyMatch(mode);

  MODE_RULES[mode].forEach((rule) => {
    let ruleMatched = false;

    rule.terms.forEach((term) => {
      if (matchesTerm(text, term)) {
        match.score += rule.score;
        addMatchedTerm(match, term);
        ruleMatched = true;
      }
    });

    (rule.phrases || []).forEach((phrase) => {
      if (matchesTerm(text, phrase)) {
        match.score += rule.score + 1;
        addMatchedTerm(match, phrase);
        ruleMatched = true;
      }
    });

    if (ruleMatched) {
      addMatchReason(match, rule.reason);
    }
  });

  return match;
}

function shouldForceBuilderPrimary(text: string) {
  const referencesJarbis = ["jarbis", "repo", "repository", "codebase", "builder", "feature flag", "route handler", "service layer", "api route"].some((term) =>
    matchesTerm(text, term),
  );
  const expressesChangeIntent = BUILDER_CHANGE_TERMS.some((term) => matchesTerm(text, term));
  return referencesJarbis && expressesChangeIntent;
}

function summarizeDecision(primaryMode: JarbisAgentMode, secondaryModes: JarbisAgentMode[], usedFallback: boolean) {
  const primaryAgent = getPrimaryAgentForMode(primaryMode);
  const secondarySummary = secondaryModes.length > 0 ? ` Secondary modes: ${secondaryModes.join(", ")}.` : "";
  const fallbackSummary = usedFallback ? " Fallback routing was used." : "";
  return `Primary mode: ${primaryMode} via ${primaryAgent.displayName}.${secondarySummary}${fallbackSummary}`.trim();
}

function mergeModeMatches(matches: OrchestratorModeMatch[]) {
  const byMode = new Map<JarbisAgentMode, OrchestratorModeMatch>();

  matches.forEach((match) => {
    const existing = byMode.get(match.mode);
    if (!existing) {
      byMode.set(match.mode, {
        ...match,
        matchedTerms: [...match.matchedTerms],
        reasons: [...match.reasons],
      });
      return;
    }

    existing.score = Math.max(existing.score, match.score);
    match.matchedTerms.forEach((term) => addMatchedTerm(existing, term));
    match.reasons.forEach((reason) => addMatchReason(existing, reason));
  });

  return Array.from(byMode.values()).sort((left, right) => right.score - left.score);
}

export function listAgentModeContracts() {
  return Object.values(AGENT_MODE_CONTRACTS);
}

export function getAgentModeContract(mode: JarbisAgentMode) {
  return AGENT_MODE_CONTRACTS[mode];
}

export function routeAgentRequest(input: OrchestratorRequest | string): OrchestratorRouteDecision {
  const request = typeof input === "string" ? input : input.message;
  const historyText = typeof input === "string" ? "" : historyToText(input.history);
  const normalizedMessage = normalizeText(request);
  const normalizedContext = normalizeText(`${historyText}\n${request}`);

  const matches = (Object.keys(AGENT_MODE_CONTRACTS) as JarbisAgentMode[])
    .map((mode) => scoreMode(mode, normalizedContext))
    .filter((match) => match.score > 0)
    .sort((left, right) => right.score - left.score);

  let primaryMode: JarbisAgentMode;
  let usedFallback = false;

  if (shouldForceBuilderPrimary(normalizedMessage)) {
    primaryMode = "builder";
  } else if (matches.length > 0) {
    primaryMode = matches[0].mode;
  } else {
    primaryMode = "calendar_tasks";
    usedFallback = true;
  }

  const rankedMatches = matches.length > 0 ? [...matches] : [createEmptyMatch(primaryMode)];
  if (rankedMatches[0].mode !== primaryMode) {
    rankedMatches.unshift({
      ...createEmptyMatch(primaryMode),
      score: rankedMatches[0]?.score || 1,
      reasons: primaryMode === "builder"
        ? ["The request looks like a change to Jarbis itself, so Builder mode takes precedence."]
        : ["Fallback routing selected the safest general planning surface."],
    });
  }

  const mergedMatches = mergeModeMatches(rankedMatches);

  const primaryScore = mergedMatches[0]?.score || 0;
  const secondaryModes = mergedMatches
    .filter((match, index) => index > 0)
    .filter((match) => match.score >= 3 && match.score >= primaryScore - 2)
    .slice(0, 3)
    .map((match) => match.mode);

  const contracts = [primaryMode, ...secondaryModes].map((mode) => AGENT_MODE_CONTRACTS[mode]);
  const multiAgentSuggested = secondaryModes.length > 0;
  const primaryAgent = getPrimaryAgentForMode(primaryMode);
  const supportingAgents = Array.from(
    new Map(
      [
        ...secondaryModes.map((mode) => getPrimaryAgentForMode(mode)),
        ...getSupportingAgentsForMode(primaryMode),
      ].map((agent) => [
        agent.systemName,
        {
          systemName: agent.systemName,
          displayName: agent.displayName,
          reason: agent.orchestratorModes?.includes(primaryMode)
            ? `${agent.displayName} directly owns one of the routed modes.`
            : `${agent.displayName} is a configured handoff target for ${primaryAgent.displayName}.`,
        },
      ]),
    ).values(),
  ).filter((agent) => agent.systemName !== primaryAgent.systemName);

  logEvent("Routed request.", {
    primaryMode,
    primaryAgent: primaryAgent.displayName,
    secondaryModes,
    usedFallback,
    matchedModes: mergedMatches.map((match) => ({ mode: match.mode, score: match.score })),
  });

  // TODO(orchestrator-multi-agent): fan out shared context to multiple mode executors when more than one strong match is present.
  // TODO(orchestrator-multi-agent): add a coordination layer that can merge responses from Builder plus domain-specific modes.
  return {
    request: request.trim(),
    primaryMode,
    secondaryModes,
    matches: mergedMatches,
    usedFallback,
    multiAgentSuggested,
    summary: summarizeDecision(primaryMode, secondaryModes, usedFallback),
    contracts,
    primaryAgent: {
      systemName: primaryAgent.systemName,
      displayName: primaryAgent.displayName,
      reason: `${primaryAgent.displayName} owns the ${primaryMode} route.`,
    },
    supportingAgents,
  };
}
