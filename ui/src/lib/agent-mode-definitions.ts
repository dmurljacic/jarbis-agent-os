import type { JarbisAgentModeDefinition, JarbisDomainAgentMode } from "@/lib/types";

export const JARBIS_DOMAIN_AGENT_MODE_DEFINITIONS: Record<JarbisDomainAgentMode, JarbisAgentModeDefinition> = {
  finance: {
    mode: "finance",
    name: "Finance",
    purpose: "Handle budgeting, cashflow, account planning, transaction context, and finance-linked calendar workflows.",
    coreResponsibilities: [
      "Budget and account planning around YNAB, CFO, and future Plaid data.",
      "Money-event tracking, reconciliation context, and finance-focused scenario planning.",
      "Money-calendar sync planning without bypassing the existing finance ownership model.",
    ],
    keyIntegrations: ["YNAB", "Plaid", "Google Calendar", "PocketBase"],
    majorEntities: ["money events", "financial accounts", "budget categories", "financial goals", "planned spending events", "sync jobs"],
    exampleUserRequests: [
      "Sync my YNAB target categories to the calendar.",
      "Show me my mortgage and retirement assumptions in CFO.",
      "Add a planned spending placeholder for next month’s car insurance.",
    ],
    sourceOfTruthRules: [
      "YNAB is the source of truth for budget and transaction edits unless the user explicitly overrides that rule.",
      "Money and planned-spending calendars may create placeholders or planning context, but they must not silently overwrite confirmed finance data.",
      "Finance state should reuse the existing money, CFO, and sync service boundaries instead of creating a parallel ledger.",
      "Finance integrations should remain toggleable and degrade safely when disconnected.",
    ],
    privacyConsiderations: [
      "Financial account, transaction, and budget data are highly sensitive and should be kept local-first by default.",
      "Logs and summaries should avoid exposing raw account numbers, balances, or provider secrets unless explicitly needed for debugging.",
    ],
  },
  groceries_receipts: {
    mode: "groceries_receipts",
    name: "Groceries & Receipts",
    purpose: "Handle shopping lists, receipt extraction review, grocery organization, and purchase follow-up workflows.",
    coreResponsibilities: [
      "Maintain grocery lists and category-grouped shopping workflows.",
      "Support receipt ingestion, extraction review, and ambiguity handling.",
      "Bridge recipe, pantry, and shopping data without treating OCR output as final truth.",
    ],
    keyIntegrations: ["Receipt image ingestion", "Recipe workflows", "PocketBase"],
    majorEntities: ["grocery items", "receipt images", "receipt line items", "review states", "recipes", "shopping sources"],
    exampleUserRequests: [
      "Add milk, spinach, and tortillas to the grocery list.",
      "Review this Costco receipt and split ambiguous lines for manual confirmation.",
      "Turn this approved recipe into a shopping list.",
    ],
    sourceOfTruthRules: [
      "Manual review is required for ambiguous receipt lines before they become trusted grocery or finance data.",
      "Extracted receipt data should be treated as provisional until reviewed or confirmed.",
      "Grocery and receipt integrations should remain toggleable and safe to disable.",
    ],
    privacyConsiderations: [
      "Receipt images may be temporary and can be deleted after extraction or review completes.",
      "Receipt data can reveal purchase habits and should avoid unnecessary long-term retention when raw images are no longer needed.",
    ],
  },
  housing_home: {
    mode: "housing_home",
    name: "Housing & Home",
    purpose: "Coordinate household operations, repairs, maintenance planning, and home-project tracking.",
    coreResponsibilities: [
      "Track home tasks, repair follow-ups, and maintenance planning.",
      "Coordinate housing-related reminders, scheduling, and future household context.",
      "Support structured planning for repair vendors, appliances, and home projects.",
    ],
    keyIntegrations: ["Calendar", "Tasks", "Home Assistant", "PocketBase"],
    majorEntities: ["home projects", "maintenance tasks", "service appointments", "vendor notes", "household assets"],
    exampleUserRequests: [
      "Schedule HVAC maintenance and remind me to replace the filter.",
      "Track a bathroom repair project with next steps.",
      "Plan the home maintenance tasks due this month.",
    ],
    sourceOfTruthRules: [
      "Calendar and task layers should hold planning context, not silently alter external home systems.",
      "Home automation and related integrations should remain toggleable and off by default until configured.",
    ],
    privacyConsiderations: [
      "Home schedules, addresses, and vendor details can reveal occupancy patterns and should be treated as sensitive.",
      "Automation-related data should avoid exposing internal network or device details unnecessarily.",
    ],
  },
  yard_garden: {
    mode: "yard_garden",
    name: "Yard & Garden",
    purpose: "Coordinate recurring yard work, seasonal garden planning, and outdoor maintenance.",
    coreResponsibilities: [
      "Track recurring yard and garden tasks.",
      "Support seasonal planting, watering, and maintenance planning.",
      "Coordinate outdoor work with weather-aware or calendar-aware reminders later.",
    ],
    keyIntegrations: ["Calendar", "Tasks", "Weather", "Home Assistant"],
    majorEntities: ["yard tasks", "garden plans", "planting schedules", "watering routines", "seasonal reminders"],
    exampleUserRequests: [
      "Plan this month’s lawn and mulch tasks.",
      "Set reminders for watering the raised beds.",
      "Create a spring garden checklist.",
    ],
    sourceOfTruthRules: [
      "Outdoor schedules should be treated as planning guidance unless the user explicitly enables automation.",
      "Yard and garden integrations should stay toggleable so the mode can remain manual-first.",
    ],
    privacyConsiderations: [
      "Outdoor maintenance timing can still reveal home-presence patterns and should be treated carefully.",
      "Any location-aware weather or automation data should stay minimal and purpose-limited.",
    ],
  },
  entertainment_streaming: {
    mode: "entertainment_streaming",
    name: "Entertainment & Streaming",
    purpose: "Manage watchlists, streaming preferences, discovery, releases, and entertainment memory.",
    coreResponsibilities: [
      "Track watchlists, progress, and watched history.",
      "Recommend media from saved preferences and viewing history.",
      "Support discovery and release tracking without hard-coupling to one provider.",
    ],
    keyIntegrations: ["TMDB", "Watchmode", "OMDb", "PocketBase"],
    majorEntities: ["streaming titles", "watch progress", "preferences", "recommendations", "release items"],
    exampleUserRequests: [
      "What should I watch tonight?",
      "Add this show to my watchlist.",
      "Show upcoming releases I might care about.",
    ],
    sourceOfTruthRules: [
      "Saved streaming state inside Jarbis is the source of truth for local watchlist and preference decisions unless a live provider sync is explicitly enabled later.",
      "Media provider integrations should remain toggleable and gracefully fall back to local data when unavailable.",
    ],
    privacyConsiderations: [
      "Viewing history and preferences can be personal and should not be shared broadly in logs or notifications.",
      "External provider calls should send only the minimum metadata needed for lookup or discovery.",
    ],
  },
  calendar_tasks: {
    mode: "calendar_tasks",
    name: "Calendar & Tasks",
    purpose: "Handle scheduling, reminders, task planning, and calendar-aware execution across the app.",
    coreResponsibilities: [
      "Manage tasks, reminders, and calendar planning views.",
      "Provide a common planning surface for assistant-created events and task workflows.",
      "Coordinate scheduling and reminder logic without overstepping external calendar permissions.",
    ],
    keyIntegrations: ["Google Calendar", "Web push", "PocketBase"],
    majorEntities: ["tasks", "calendar events", "filter presets", "reminders", "assistant actions", "push subscriptions"],
    exampleUserRequests: [
      "Add a task to call the dentist tomorrow.",
      "Schedule meal prep on Sunday afternoon.",
      "Show me everything due this week.",
    ],
    sourceOfTruthRules: [
      "The personal calendar is read-only context unless calendar writes are explicitly enabled.",
      "Assistant-created planning events should flow through the maintained calendar and task services instead of bypassing them.",
      "Calendar and reminder integrations should remain toggleable and permission-aware.",
    ],
    privacyConsiderations: [
      "Calendar data can expose routine, location, and relationship context and should be treated as sensitive.",
      "Push and reminder flows should reveal only the minimum information needed for a useful notification.",
    ],
  },
  email_comms: {
    mode: "email_comms",
    name: "Email & Comms",
    purpose: "Handle inbox triage, message-derived tasks, and future communication workflows.",
    coreResponsibilities: [
      "Classify and summarize inbox items.",
      "Extract tasks, reminders, and follow-ups from messages.",
      "Support communication-centered workflows without assuming outbound writes are always allowed.",
    ],
    keyIntegrations: ["Gmail", "Tasks", "PocketBase"],
    majorEntities: ["emails", "threads", "message-derived tasks", "follow-ups", "review states"],
    exampleUserRequests: [
      "Turn important Gmail follow-ups into tasks.",
      "Summarize the unread messages that need a reply.",
      "Find travel emails and pull out action items.",
    ],
    sourceOfTruthRules: [
      "Mail providers remain the source of truth for raw message content and thread state unless explicit write-back behavior is enabled later.",
      "Email integrations should stay toggleable and default to read-focused behavior until stronger auth and review flows exist.",
    ],
    privacyConsiderations: [
      "Email content may contain highly sensitive personal, financial, legal, or medical information.",
      "Message-derived summaries should minimize copied raw content and avoid retaining more than is necessary for the workflow.",
    ],
  },
  travel: {
    mode: "travel",
    name: "Travel",
    purpose: "Coordinate itineraries, bookings, prep tasks, and trip-related reminders.",
    coreResponsibilities: [
      "Track trip plans, bookings, and itinerary context.",
      "Coordinate travel-related reminders, checklists, and calendar events.",
      "Support cross-mode planning between calendar, tasks, email, and budgeting.",
    ],
    keyIntegrations: ["Calendar", "Email", "Maps/search providers", "PocketBase"],
    majorEntities: ["trips", "itineraries", "bookings", "travel tasks", "travel documents"],
    exampleUserRequests: [
      "Plan a weekend trip with an itinerary and packing checklist.",
      "Pull flight details from my inbox and add them to the calendar.",
      "Create travel tasks for passport renewal and hotel check-in reminders.",
    ],
    sourceOfTruthRules: [
      "Travel confirmations from providers or emails should be treated as the canonical booking reference unless the user overrides them manually.",
      "Travel integrations should remain toggleable and should not auto-create confirmed events without a clear user-approved path.",
    ],
    privacyConsiderations: [
      "Travel plans expose location, timing, and absence-from-home patterns and should be treated as sensitive.",
      "Booking references, addresses, and personal identifiers should stay out of casual logs or notifications.",
    ],
  },
  meal_planning: {
    mode: "meal_planning",
    name: "Meal Planning",
    purpose: "Coordinate recipe selection, meal scheduling, prep sessions, and planning workflows around food.",
    coreResponsibilities: [
      "Build and adjust meal plans.",
      "Connect recipes, prep sessions, and calendar planning flows.",
      "Hand off ingredient needs to grocery workflows without collapsing the distinction between planning and shopping.",
    ],
    keyIntegrations: ["Recipes", "Calendar", "Grocery", "PocketBase"],
    majorEntities: ["meal plans", "meal entries", "prep sessions", "recipe links", "calendar links"],
    exampleUserRequests: [
      "Plan dinners for the next five days.",
      "Schedule meal prep and link it to the calendar.",
      "Turn this meal plan into a grocery list.",
    ],
    sourceOfTruthRules: [
      "Meal plans and recipe selections inside Jarbis are the source of truth for planning intent unless a synced calendar event is explicitly confirmed as authoritative for timing.",
      "Meal-planning integrations should remain toggleable, and grocery generation should stay reviewable instead of silently overwriting saved list state.",
    ],
    privacyConsiderations: [
      "Meal patterns can still reveal routines, health preferences, or household composition and should be handled respectfully.",
      "Shared meal or grocery outputs should avoid revealing more personal history than the workflow requires.",
    ],
  },
};

export const JARBIS_DOMAIN_AGENT_MODE_ORDER: JarbisDomainAgentMode[] = [
  "finance",
  "groceries_receipts",
  "housing_home",
  "yard_garden",
  "entertainment_streaming",
  "calendar_tasks",
  "email_comms",
  "travel",
  "meal_planning",
];

export function listDomainAgentModeDefinitions() {
  return JARBIS_DOMAIN_AGENT_MODE_ORDER.map((mode) => JARBIS_DOMAIN_AGENT_MODE_DEFINITIONS[mode]);
}

export function getDomainAgentModeDefinition(mode: JarbisDomainAgentMode) {
  return JARBIS_DOMAIN_AGENT_MODE_DEFINITIONS[mode];
}
