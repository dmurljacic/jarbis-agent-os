import type {
  GroceryCategory,
  GroceryItem,
  HomeSnapshot,
  IntegrationConfig,
  IntegrationField,
  IntegrationStatus,
  CalendarItemLink,
  MealPlan,
  MealPlanEntry,
  MealPrepSession,
  MoneyEvent,
  MoneyEventStatus,
  NotificationPreferences,
  ProjectSummary,
  Recipe,
  SettingsData,
  Task,
  TaskChecklistItem,
  TaskType,
  TaskPriority,
  TaskRepeatReminder,
  TaskSource,
  TaskStatus,
} from "@/lib/types";
import { generateDashboardBrief } from "@/lib/server/dashboard-brief";
import { testOllamaConnection } from "@/lib/server/ollama";
import { getPersistenceAdapter, getRuntimeEnvironment, testPocketBaseConnection } from "@/lib/server/persistence";

type TasksFile = { items: Task[] };
type GroceryFile = { items: GroceryItem[] };
type MoneyFile = { items: MoneyEvent[] };
type MealPlanFile = {
  created_at?: string;
  start_date?: string;
  updated_at?: string;
  entries?: Array<{
    id?: string;
    date?: string;
    meal_type?: string;
    recipe_id?: string;
    recipe_name?: string;
    title?: string;
    notes?: string;
    servings?: number;
    source_type?: string;
    created_at?: string;
    updated_at?: string;
  }>;
  prep_sessions?: Array<{
    id?: string;
    title?: string;
    date?: string;
    start_time?: string;
    end_time?: string;
    linked_meal_plan_entry_ids?: string[];
    notes?: string;
    source_type?: string;
    created_at?: string;
    updated_at?: string;
  }>;
  calendar_links?: Array<{
    id?: string;
    source_type?: string;
    source_id?: string;
    calendar_id?: string;
    calendar_event_id?: string;
    provider?: string;
    sync_state?: string;
    last_synced_at?: string;
  }>;
  dinners?: Array<{
    id?: string;
    date?: string;
    title?: string;
    recipe_id?: string;
    recipe_name?: string;
    notes?: string;
  }>;
};

const persistence = getPersistenceAdapter();
const runtime = getRuntimeEnvironment();

function nowIso() {
  return new Date().toISOString();
}

function todayDate() {
  return nowIso().slice(0, 10);
}

function addDays(date: string, days: number) {
  const value = new Date(`${date}T12:00:00`);
  value.setDate(value.getDate() + days);
  return value.toISOString().slice(0, 10);
}

function createId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function toTitle(value: string) {
  return value
    .trim()
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

function toProjectId(value: string) {
  const cleaned = value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return cleaned || "general";
}

function dashboardTargetToHref(target: "ask" | "plans" | "memory" | "review" | "tools") {
  if (target === "ask") {
    return "/chat";
  }
  if (target === "plans") {
    return "/meal-plan";
  }
  if (target === "memory") {
    return "/recipes";
  }
  if (target === "review") {
    return "/tasks";
  }
  return "/settings";
}

async function readJsonDocument<T>(key: Parameters<typeof persistence.readDocument>[0], fallback: T): Promise<T> {
  return persistence.readDocument(key, fallback);
}

async function writeJsonDocument<T>(key: Parameters<typeof persistence.writeDocument>[0], data: T) {
  await persistence.writeDocument(key, data);
}

function defaultTasks(): Task[] {
  const createdAt = nowIso();

  return [
    {
      id: createId("task"),
      taskType: "project",
      title: "Review imported recipes",
      description: "Approve or fix OCR-heavy recipes before they go into the meal plan.",
      status: "next",
      priority: "high",
      dueAt: `${addDays(todayDate(), 1)}T18:00`,
      dueDate: addDays(todayDate(), 1),
      reminderAt: `${todayDate()}T18:00`,
      repeatReminder: "none",
      projectId: "recipes",
      category: "Kitchen",
      source: "recipe",
      tags: ["ocr", "kitchen"],
      checklist: [
        { id: createId("check"), title: "Review OCR warnings", completed: false },
        { id: createId("check"), title: "Approve clean recipes", completed: false },
      ],
      urgent: true,
      important: true,
      rationale: "Pending recipe approvals block better meal planning.",
      createdAt,
      updatedAt: createdAt,
      completedAt: "",
      lastPushReminderAt: "",
      snoozeCount: 0,
    },
    {
      id: createId("task"),
      taskType: "project",
      title: "Plan the next five dinners",
      description: "Use the best saved recipes and fill the next workweek.",
      status: "next",
      priority: "medium",
      dueAt: `${addDays(todayDate(), 2)}T09:00`,
      dueDate: addDays(todayDate(), 2),
      reminderAt: "",
      repeatReminder: "none",
      projectId: "meal-planning",
      category: "Home",
      source: "manual",
      tags: ["meal-plan"],
      checklist: [
        { id: createId("check"), title: "Choose dinners", completed: true },
        { id: createId("check"), title: "Review grocery gaps", completed: false },
      ],
      urgent: true,
      important: true,
      rationale: "Directly supports family planning and grocery prep.",
      createdAt,
      updatedAt: createdAt,
      completedAt: "",
      lastPushReminderAt: "",
      snoozeCount: 0,
    },
    {
      id: createId("task"),
      taskType: "quick_task",
      title: "Reconcile monthly subscriptions",
      description: "Check recurring items before copying anything into YNAB.",
      status: "scheduled",
      priority: "medium",
      dueAt: `${addDays(todayDate(), 5)}T09:00`,
      dueDate: addDays(todayDate(), 5),
      reminderAt: "",
      repeatReminder: "weekly",
      projectId: "finance",
      category: "Finance",
      source: "money",
      tags: ["ynab", "subscriptions"],
      checklist: [],
      urgent: false,
      important: true,
      rationale: "Important finance review, but not due immediately.",
      createdAt,
      updatedAt: createdAt,
      completedAt: "",
      lastPushReminderAt: "",
      snoozeCount: 0,
    },
  ];
}

function normalizeTaskStatus(status: string | undefined, input: Partial<Task>): TaskStatus {
  if (status === "todo") {
    return "inbox";
  }
  if (status === "in_progress") {
    return "next";
  }
  if (status === "inbox" || status === "open" || status === "waiting" || status === "next" || status === "scheduled" || status === "done" || status === "canceled") {
    return status;
  }
  if (input.reminderAt || input.dueAt || input.dueDate) {
    return "scheduled";
  }
  return "inbox";
}

function normalizeTaskChecklist(items: TaskChecklistItem[] | undefined): TaskChecklistItem[] {
  if (!Array.isArray(items)) {
    return [];
  }

  return items
    .map((item) => ({
      id: item.id || createId("check"),
      title: (item.title || "").trim(),
      completed: Boolean(item.completed),
    }))
    .filter((item) => item.title.length > 0);
}

function normalizeRepeatReminder(value: string | undefined): TaskRepeatReminder {
  if (value === "daily" || value === "weekly") {
    return value;
  }
  return "none";
}

function normalizeTask(input: Partial<Task>): Task {
  const createdAt = input.createdAt || nowIso();
  const updatedAt = input.updatedAt || createdAt;
  const title = (input.title || "").trim() || "Untitled task";
  const dueAt = input.dueAt || "";
  const dueDate = input.dueDate || (dueAt ? dueAt.slice(0, 10) : "");
  const status = normalizeTaskStatus(input.status, { ...input, dueAt, dueDate });
  const checklist = normalizeTaskChecklist(input.checklist);
  const taskType = (input.taskType as TaskType) || (checklist.length > 0 || input.description ? "project" : "quick_task");
  const completedAt = status === "done" ? input.completedAt || updatedAt : "";

  return {
    id: input.id || createId("task"),
    taskType,
    title,
    description: input.description || "",
    status,
    priority: (input.priority as TaskPriority) || "medium",
    dueAt,
    dueDate,
    reminderAt: input.reminderAt || "",
    repeatReminder: normalizeRepeatReminder(input.repeatReminder),
    projectId: input.projectId ? toProjectId(input.projectId) : "general",
    category: input.category || "",
    source: (input.source as TaskSource) || "manual",
    tags: Array.isArray(input.tags) ? input.tags.filter(Boolean) : [],
    checklist,
    urgent: Boolean(input.urgent),
    important: Boolean(input.important),
    rationale: input.rationale || "",
    createdAt,
    updatedAt,
    completedAt,
    lastPushReminderAt: input.lastPushReminderAt || "",
    snoozeCount: typeof input.snoozeCount === "number" && Number.isFinite(input.snoozeCount) ? Math.max(0, input.snoozeCount) : 0,
  };
}

function normalizeRecipe(input: Record<string, unknown>): Recipe {
  const name = typeof input.name === "string" && input.name.trim() ? input.name.trim() : "Untitled recipe";
  const addedAt =
    typeof input.added_at === "string"
      ? input.added_at
      : typeof input.addedAt === "string"
        ? input.addedAt
        : nowIso();
  const updatedAt =
    typeof input.updatedAt === "string"
      ? input.updatedAt
      : typeof input.approved_at === "string"
        ? input.approved_at
        : addedAt;

  return {
    id: typeof input.id === "string" ? input.id : createId("recipe"),
    name,
    description: typeof input.description === "string" ? input.description : "",
    ingredients: Array.isArray(input.ingredients)
      ? input.ingredients.filter((value): value is string => typeof value === "string" && value.trim().length > 0)
      : [],
    steps: Array.isArray(input.steps)
      ? input.steps.filter((value): value is string => typeof value === "string" && value.trim().length > 0)
      : [],
    tags: Array.isArray(input.tags)
      ? input.tags.filter((value): value is string => typeof value === "string" && value.trim().length > 0)
      : [],
    source: typeof input.source === "string" ? input.source : "manual",
    sourceUrl: typeof input.source_url === "string" ? input.source_url : typeof input.sourceUrl === "string" ? input.sourceUrl : undefined,
    sourceFile: typeof input.source_file === "string" ? input.source_file : typeof input.sourceFile === "string" ? input.sourceFile : undefined,
    addedAt,
    updatedAt,
  };
}

function recipeToFile(recipe: Recipe) {
  return {
    id: recipe.id,
    name: recipe.name,
    description: recipe.description,
    ingredients: recipe.ingredients,
    steps: recipe.steps,
    tags: recipe.tags,
    source: recipe.source,
    source_url: recipe.sourceUrl,
    source_file: recipe.sourceFile,
    added_at: recipe.addedAt,
    updatedAt: recipe.updatedAt,
  };
}

function defaultMealPlan(): MealPlan {
  const startDate = todayDate();
  const updatedAt = nowIso();

  return {
    id: "meal_plan_primary",
    startDate,
    updatedAt,
    entries: Array.from({ length: 5 }).map((_, index) => ({
      id: createId("meal"),
      date: addDays(startDate, index),
      mealType: "dinner",
      recipeId: "",
      recipeName: "",
      title: "",
      notes: "",
      servings: 4,
      sourceType: "manual",
      createdAt: updatedAt,
      updatedAt,
    })),
    prepSessions: [],
    calendarLinks: [],
  };
}

function normalizeMealPlan(file: MealPlanFile): MealPlan {
  const fallback = defaultMealPlan();
  const startDate = file.start_date || fallback.startDate;
  const entries = Array.isArray(file.entries) && file.entries.length > 0
    ? file.entries
      .filter((entry) => entry.date)
      .map((entry) => ({
        id: entry.id || createId("meal"),
        date: entry.date || startDate,
        mealType: (entry.meal_type as MealPlanEntry["mealType"]) || "dinner",
        recipeId: entry.recipe_id || "",
        recipeName: entry.recipe_name || "",
        title: entry.title || entry.recipe_name || "",
        notes: entry.notes || "",
        servings: typeof entry.servings === "number" ? entry.servings : 4,
        sourceType: (entry.source_type as MealPlanEntry["sourceType"]) || "manual",
        createdAt: entry.created_at || file.updated_at || fallback.updatedAt,
        updatedAt: entry.updated_at || file.updated_at || fallback.updatedAt,
      }))
      .sort((left, right) => left.date.localeCompare(right.date))
    : Array.from({ length: 5 }).map((_, index) => {
      const date = addDays(startDate, index);
      const existing = (file.dinners || []).find((item) => item.date === date);

      return {
        id: existing?.id || createId("meal"),
        date,
        mealType: "dinner" as const,
        recipeId: existing?.recipe_id || "",
        recipeName: existing?.recipe_name || existing?.title?.replace(/^Dinner:\s*/, "") || "",
        title: existing?.recipe_name || existing?.title?.replace(/^Dinner:\s*/, "") || "",
        notes: existing?.notes || "",
        servings: 4,
        sourceType: "manual" as const,
        createdAt: file.updated_at || fallback.updatedAt,
        updatedAt: file.updated_at || fallback.updatedAt,
      };
    });
  const prepSessions: MealPrepSession[] = Array.isArray(file.prep_sessions)
    ? file.prep_sessions
      .filter((session) => session.date)
      .map((session) => ({
        id: session.id || createId("prep"),
        title: session.title || "Meal prep",
        date: session.date || startDate,
        startTime: session.start_time || "",
        endTime: session.end_time || "",
        linkedMealPlanEntryIds: Array.isArray(session.linked_meal_plan_entry_ids) ? session.linked_meal_plan_entry_ids.filter(Boolean) : [],
        notes: session.notes || "",
        sourceType: (session.source_type as MealPrepSession["sourceType"]) || "manual",
        createdAt: session.created_at || file.updated_at || fallback.updatedAt,
        updatedAt: session.updated_at || file.updated_at || fallback.updatedAt,
      }))
    : [];
  const calendarLinks: CalendarItemLink[] = Array.isArray(file.calendar_links)
    ? file.calendar_links.map((link) => ({
      id: link.id || createId("calendar_link"),
      sourceType: (link.source_type as CalendarItemLink["sourceType"]) || "meal_plan_entry",
      sourceId: link.source_id || "",
      calendarId: link.calendar_id || "",
      calendarEventId: link.calendar_event_id || "",
      provider: (link.provider as CalendarItemLink["provider"]) || "local",
      syncState: (link.sync_state as CalendarItemLink["syncState"]) || "local",
      lastSyncedAt: link.last_synced_at || "",
    }))
    : [];

  return {
    id: "meal_plan_primary",
    startDate,
    entries,
    prepSessions,
    calendarLinks,
    updatedAt: file.updated_at || fallback.updatedAt,
  };
}

function mealPlanToFile(plan: MealPlan): MealPlanFile {
  return {
    created_at: plan.updatedAt.slice(0, 10),
    start_date: plan.startDate,
    updated_at: plan.updatedAt,
    entries: plan.entries.map((entry) => ({
      id: entry.id,
      date: entry.date,
      meal_type: entry.mealType,
      recipe_id: entry.recipeId,
      recipe_name: entry.recipeName,
      title: entry.title,
      notes: entry.notes,
      servings: entry.servings,
      source_type: entry.sourceType,
      created_at: entry.createdAt,
      updated_at: entry.updatedAt,
    })),
    prep_sessions: plan.prepSessions.map((session) => ({
      id: session.id,
      title: session.title,
      date: session.date,
      start_time: session.startTime,
      end_time: session.endTime,
      linked_meal_plan_entry_ids: session.linkedMealPlanEntryIds,
      notes: session.notes,
      source_type: session.sourceType,
      created_at: session.createdAt,
      updated_at: session.updatedAt,
    })),
    calendar_links: plan.calendarLinks.map((link) => ({
      id: link.id,
      source_type: link.sourceType,
      source_id: link.sourceId,
      calendar_id: link.calendarId,
      calendar_event_id: link.calendarEventId,
      provider: link.provider,
      sync_state: link.syncState,
      last_synced_at: link.lastSyncedAt,
    })),
    dinners: plan.entries.map((entry) => ({
      id: entry.id,
      date: entry.date,
      title: (entry.title || entry.recipeName) ? `Dinner: ${entry.title || entry.recipeName}` : "Dinner",
      recipe_id: entry.recipeId,
      recipe_name: entry.recipeName,
      notes: entry.notes,
    })),
  };
}

function defaultGrocery(): GroceryItem[] {
  return [
    {
      id: createId("grocery"),
      name: "Coconut cream",
      category: "Pantry",
      quantity: "1 can",
      checked: false,
      source: "recipe",
      notes: "",
      recipeIds: [],
      updatedAt: nowIso(),
    },
    {
      id: createId("grocery"),
      name: "Limes",
      category: "Produce",
      quantity: "4",
      checked: false,
      source: "meal-plan",
      notes: "",
      recipeIds: [],
      updatedAt: nowIso(),
    },
  ];
}

function normalizeGroceryItem(input: Partial<GroceryItem>): GroceryItem {
  return {
    id: input.id || createId("grocery"),
    name: (input.name || "").trim() || "Untitled item",
    category: (input.category as GroceryCategory) || "Other",
    quantity: input.quantity || "",
    checked: Boolean(input.checked),
    source: input.source || "manual",
    notes: input.notes || "",
    recipeIds: Array.isArray(input.recipeIds) ? input.recipeIds.filter(Boolean) : [],
    updatedAt: input.updatedAt || nowIso(),
  };
}

function defaultMoneyEvents(): MoneyEvent[] {
  return [
    {
      id: createId("money"),
      title: "Mortgage",
      amount: 2215,
      date: addDays(todayDate(), 3),
      recurrence: "monthly",
      account: "Checking",
      category: "Housing",
      notes: "Tracked here for planning. Final edits still happen inside YNAB.",
      status: "complete",
      source: "ynab",
      ynabSync: "disabled",
      updatedAt: nowIso(),
    },
    {
      id: createId("money"),
      title: "Car insurance renewal",
      amount: 196,
      date: addDays(todayDate(), 10),
      recurrence: "monthly",
      account: "Visa",
      category: "Insurance",
      notes: "Review policy before next renewal.",
      status: "needs_review",
      source: "manual",
      ynabSync: "manual",
      updatedAt: nowIso(),
    },
  ];
}

function normalizeMoneyEvent(input: Partial<MoneyEvent>): MoneyEvent {
  return {
    id: input.id || createId("money"),
    title: (input.title || "").trim() || "Untitled event",
    amount: typeof input.amount === "number" ? input.amount : Number(input.amount || 0),
    date: input.date || todayDate(),
    recurrence: input.recurrence || "once",
    account: input.account || "",
    category: input.category || "",
    notes: input.notes || "",
    status: (input.status as MoneyEventStatus) || "needs_review",
    source: input.source || "manual",
    ynabSync: input.ynabSync || "manual",
    updatedAt: input.updatedAt || nowIso(),
  };
}

function integrationFields(fields: Array<Partial<IntegrationField>>): IntegrationField[] {
  return fields.map((field) => ({
    key: field.key || createId("field"),
    label: field.label || "Field",
    value: field.value || "",
    type: field.type || "text",
    placeholder: field.placeholder,
  }));
}

function integration(
  key: string,
  label: string,
  status: IntegrationStatus,
  description: string,
  fields: Array<Partial<IntegrationField>>,
): IntegrationConfig {
  return {
    id: key,
    key,
    label,
    status,
    description,
    fields: integrationFields(fields),
    lastTestedAt: "",
  };
}

function defaultSettings(): SettingsData {
  return {
    general: {
      assistantName: "Jarbis",
      timezone: "America/New_York",
      weekStartsOn: "Monday",
    },
    agents: {
      home: true,
      cooking: true,
      finance: true,
      grocery: true,
      entertainment: false,
      planner: true,
    },
    storage: {
      mode: "local_json",
      dataRoot: runtime.roots.data,
    },
    notifications: {
      enabled: false,
      lastPermission: "default",
      updatedAt: "",
      lastTestedAt: "",
    },
    integrations: [
      integration("openai", "OpenAI / LLM", "not_connected", "Primary hosted LLM provider configuration.", [
        { key: "apiKey", label: "API key", type: "password", placeholder: "sk-..." },
        { key: "model", label: "Model", value: "gpt-5.4-mini", placeholder: "gpt-5.4-mini" },
        { key: "baseUrl", label: "Base URL", type: "url", placeholder: "https://api.openai.com/v1" },
      ]),
      integration("ollama", "Ollama", "mock", "Local-first model runtime for planning, tagging, and summaries.", [
        { key: "url", label: "Server URL", type: "url", value: "http://127.0.0.1:11434", placeholder: "http://127.0.0.1:11434" },
        { key: "model", label: "Model", value: "llama3.2", placeholder: "llama3.2" },
      ]),
      integration("codex", "Codex CLI", "mock", "Local coding-model execution path for Builder prompts. Runs inside the repo and never auto-commits.", [
        { key: "provider", label: "Execution provider", value: "codex_cli", placeholder: "codex_cli" },
        { key: "binaryPath", label: "Binary path", value: "codex", placeholder: "/path/to/codex" },
        { key: "model", label: "Model", value: "gpt-5-codex", placeholder: "gpt-5-codex" },
      ]),
      integration("gmail", "Gmail", "coming_soon", "Email ingestion and reminder extraction.", [
        { key: "clientId", label: "Client ID", placeholder: "Google OAuth client id" },
      ]),
      integration("google-calendar", "Google Calendar", "mock", "Calendar routing for read-only context plus optional meal-planning and assistant writes.", [
        { key: "enableWrites", label: "Enable writes", type: "checkbox", value: "false" },
        { key: "personalCalendarId", label: "Personal calendar ID", value: "primary", placeholder: "primary" },
        { key: "tasksCalendarId", label: "Tasks / assistant calendar ID", placeholder: "primary" },
        { key: "mealPlanningCalendarId", label: "Meal planning calendar ID", placeholder: "meal-planning@group.calendar.google.com" },
        { key: "moneyCalendarId", label: "YNAB transactions calendar ID", placeholder: "ynab-transactions@group.calendar.google.com" },
        { key: "moneyScheduledCalendarId", label: "YNAB scheduled calendar ID", placeholder: "ynab-scheduled@group.calendar.google.com" },
      ]),
      integration("ynab", "YNAB", "coming_soon", "Budget source of truth. Jarbis mirrors money events without writing back by default.", [
        { key: "budgetId", label: "Budget ID", placeholder: "ynab-budget-id" },
      ]),
      integration("plaid", "Plaid", "coming_soon", "Future account verification and richer money event context.", [
        { key: "clientId", label: "Client ID", placeholder: "Plaid client id" },
      ]),
      integration("home-assistant", "Home Assistant", "coming_soon", "Future home automation triggers and household context.", [
        { key: "url", label: "Server URL", type: "url", placeholder: "http://homeassistant.local:8123" },
      ]),
      integration("media", "TMDB / Watchmode / OMDb", "coming_soon", "Entertainment discovery and media memory.", [
        { key: "tmdbApiKey", label: "TMDB API key", type: "password", placeholder: "TMDB key" },
      ]),
      integration("obsidian", "Obsidian", "mock", "Local markdown knowledge vault for Builder exports, architecture notes, and reusable Jarbis memory.", [
        { key: "enabled", label: "Enable exports", type: "checkbox", value: "false" },
        { key: "vaultPath", label: "Vault path", placeholder: "/Users/you/Documents/ObsidianVault" },
        { key: "jarbisRoot", label: "Jarbis root folder", value: "Jarbis", placeholder: "Jarbis" },
      ]),
      integration("pocketbase", "PocketBase", "mock", "Durable persistence backend for shared app documents plus builder-management collections.", [
        { key: "url", label: "Server URL", type: "url", value: runtime.storage.pocketbaseUrl, placeholder: "http://127.0.0.1:8090" },
      ]),
    ],
  };
}

function normalizeSettings(input: Partial<SettingsData>): SettingsData {
  const fallback = defaultSettings();
  const incomingIntegrations = Array.isArray(input.integrations) ? input.integrations : fallback.integrations;

  return {
    general: {
      assistantName: input.general?.assistantName || fallback.general.assistantName,
      timezone: input.general?.timezone || fallback.general.timezone,
      weekStartsOn: input.general?.weekStartsOn || fallback.general.weekStartsOn,
    },
    agents: {
      home: input.agents?.home ?? fallback.agents.home,
      cooking: input.agents?.cooking ?? fallback.agents.cooking,
      finance: input.agents?.finance ?? fallback.agents.finance,
      grocery: input.agents?.grocery ?? fallback.agents.grocery,
      entertainment: input.agents?.entertainment ?? fallback.agents.entertainment,
      planner: input.agents?.planner ?? fallback.agents.planner,
    },
    storage: {
      mode: runtime.storage.driver === "pocketbase" ? "pocketbase" : "local_json",
      dataRoot: runtime.roots.data,
    },
    notifications: {
      enabled: input.notifications?.enabled ?? fallback.notifications.enabled,
      lastPermission: input.notifications?.lastPermission ?? fallback.notifications.lastPermission,
      updatedAt: input.notifications?.updatedAt ?? fallback.notifications.updatedAt,
      lastTestedAt: input.notifications?.lastTestedAt ?? fallback.notifications.lastTestedAt,
    },
    integrations: fallback.integrations.map((defaults) => {
      const existing = incomingIntegrations.find((item) => item.key === defaults.key);
      return {
        ...defaults,
        ...existing,
        fields: defaults.fields.map((field) => {
          const existingField = existing?.fields.find((item) => item.key === field.key);
          return {
            ...field,
            value: existingField?.value || field.value,
          };
        }),
      };
    }),
  };
}

export async function listTasks() {
  const data = await readJsonDocument<TasksFile>("tasks", { items: defaultTasks() });
  return data.items.map(normalizeTask);
}

export async function saveTasks(items: Task[]) {
  const normalized = items.map((item) => normalizeTask({ ...item, updatedAt: nowIso() }));
  await writeJsonDocument("tasks", { items: normalized });
  return normalized;
}

export async function createTask(input: Partial<Task>) {
  const tasks = await listTasks();
  const task = normalizeTask({ ...input, id: undefined, createdAt: nowIso(), updatedAt: nowIso() });
  tasks.unshift(task);
  await writeJsonDocument("tasks", { items: tasks });
  return task;
}

export async function updateTask(id: string, input: Partial<Task>) {
  const tasks = await listTasks();
  const updated = tasks.map((item) => (item.id === id ? normalizeTask({ ...item, ...input, id, updatedAt: nowIso() }) : item));
  await writeJsonDocument("tasks", { items: updated });
  return updated.find((item) => item.id === id) || null;
}

export async function deleteTask(id: string) {
  const tasks = await listTasks();
  const next = tasks.filter((item) => item.id !== id);
  await writeJsonDocument("tasks", { items: next });
}

export async function listRecipes() {
  const data = await readJsonDocument<Record<string, unknown>[]>("recipes", []);
  return data.map(normalizeRecipe);
}

export async function getRecipe(id: string) {
  const recipes = await listRecipes();
  return recipes.find((item) => item.id === id) || null;
}

export async function createRecipe(input: Partial<Recipe>) {
  const recipes = await listRecipes();
  const recipe = normalizeRecipe({
    ...input,
    id: createId("recipe"),
    addedAt: undefined,
  });
  recipes.unshift(recipe);
  await writeJsonDocument("recipes", recipes.map(recipeToFile));
  return recipe;
}

export async function updateRecipe(id: string, input: Partial<Recipe>) {
  const recipes = await listRecipes();
  const next = recipes.map((item) => {
    if (item.id !== id) {
      return item;
    }

    return normalizeRecipe({
      ...item,
      ...input,
      id,
      updatedAt: nowIso(),
      sourceUrl: input.sourceUrl ?? item.sourceUrl,
      sourceFile: input.sourceFile ?? item.sourceFile,
    });
  });
  await writeJsonDocument("recipes", next.map(recipeToFile));
  return next.find((item) => item.id === id) || null;
}

export async function deleteRecipe(id: string) {
  const recipes = await listRecipes();
  const next = recipes.filter((item) => item.id !== id);
  await writeJsonDocument("recipes", next.map(recipeToFile));
}

export async function getMealPlan() {
  const file = await readJsonDocument<MealPlanFile>("mealPlan", mealPlanToFile(defaultMealPlan()));
  return normalizeMealPlan(file);
}

export async function saveMealPlan(plan: MealPlan) {
  const updatedAt = nowIso();
  const normalized: MealPlan = {
    ...plan,
    updatedAt,
    entries: plan.entries.map((entry: MealPlanEntry) => ({
      id: entry.id || createId("meal"),
      date: entry.date,
      mealType: entry.mealType || "dinner",
      recipeId: entry.recipeId || "",
      recipeName: entry.recipeName || "",
      title: entry.title || entry.recipeName || "",
      notes: entry.notes || "",
      servings: Number.isFinite(entry.servings) ? entry.servings : 4,
      sourceType: entry.sourceType || "manual",
      createdAt: entry.createdAt || updatedAt,
      updatedAt,
    })),
    prepSessions: plan.prepSessions.map((session) => ({
      id: session.id || createId("prep"),
      title: session.title || "Meal prep",
      date: session.date,
      startTime: session.startTime || "",
      endTime: session.endTime || "",
      linkedMealPlanEntryIds: Array.isArray(session.linkedMealPlanEntryIds) ? session.linkedMealPlanEntryIds.filter(Boolean) : [],
      notes: session.notes || "",
      sourceType: session.sourceType || "manual",
      createdAt: session.createdAt || updatedAt,
      updatedAt,
    })),
    calendarLinks: plan.calendarLinks.map((link) => ({
      id: link.id || createId("calendar_link"),
      sourceType: link.sourceType,
      sourceId: link.sourceId || "",
      calendarId: link.calendarId || "",
      calendarEventId: link.calendarEventId || "",
      provider: link.provider || "local",
      syncState: link.syncState || "local",
      lastSyncedAt: link.lastSyncedAt || "",
    })),
  };
  await writeJsonDocument("mealPlan", mealPlanToFile(normalized));
  return normalized;
}

export async function listGroceryItems() {
  const data = await readJsonDocument<GroceryFile>("grocery", { items: defaultGrocery() });
  return data.items.map(normalizeGroceryItem);
}

export async function createGroceryItem(input: Partial<GroceryItem>) {
  const items = await listGroceryItems();
  const item = normalizeGroceryItem({ ...input, updatedAt: nowIso() });
  items.unshift(item);
  await writeJsonDocument("grocery", { items });
  return item;
}

export async function updateGroceryItem(id: string, input: Partial<GroceryItem>) {
  const items = await listGroceryItems();
  const next = items.map((item) => (item.id === id ? normalizeGroceryItem({ ...item, ...input, id, updatedAt: nowIso() }) : item));
  await writeJsonDocument("grocery", { items: next });
  return next.find((item) => item.id === id) || null;
}

export async function deleteGroceryItem(id: string) {
  const items = await listGroceryItems();
  const next = items.filter((item) => item.id !== id);
  await writeJsonDocument("grocery", { items: next });
}

export async function listMoneyEvents() {
  const data = await readJsonDocument<MoneyFile>("money", { items: defaultMoneyEvents() });
  return data.items.map(normalizeMoneyEvent);
}

export async function createMoneyEvent(input: Partial<MoneyEvent>) {
  const items = await listMoneyEvents();
  const event = normalizeMoneyEvent({ ...input, updatedAt: nowIso() });
  items.unshift(event);
  await writeJsonDocument("money", { items });
  return event;
}

export async function updateMoneyEvent(id: string, input: Partial<MoneyEvent>) {
  const items = await listMoneyEvents();
  const next = items.map((item) => (item.id === id ? normalizeMoneyEvent({ ...item, ...input, id, updatedAt: nowIso() }) : item));
  await writeJsonDocument("money", { items: next });
  return next.find((item) => item.id === id) || null;
}

export async function deleteMoneyEvent(id: string) {
  const items = await listMoneyEvents();
  const next = items.filter((item) => item.id !== id);
  await writeJsonDocument("money", { items: next });
}

export async function getSettings() {
  const data = await readJsonDocument<SettingsData>("settings", defaultSettings());
  return normalizeSettings(data);
}

export async function saveSettings(input: SettingsData) {
  const next = normalizeSettings(input);
  await writeJsonDocument("settings", next);
  return next;
}

export async function saveNotificationPreferences(input: Partial<NotificationPreferences>) {
  const settings = await getSettings();
  const nextNotifications: NotificationPreferences = {
    ...settings.notifications,
    updatedAt: nowIso(),
  };

  if (input.enabled !== undefined) {
    nextNotifications.enabled = input.enabled;
  }
  if (input.lastPermission !== undefined) {
    nextNotifications.lastPermission = input.lastPermission;
  }
  if (input.lastTestedAt !== undefined) {
    nextNotifications.lastTestedAt = input.lastTestedAt;
  }
  if (input.updatedAt !== undefined) {
    nextNotifications.updatedAt = input.updatedAt;
  }

  const next = normalizeSettings({
    ...settings,
    notifications: nextNotifications,
  });
  await writeJsonDocument("settings", next);
  return next.notifications;
}

export async function testIntegrationConnection(key: string) {
  const settings = await getSettings();
  const integration = settings.integrations.find((item) => item.key === key);

  if (!integration) {
    return { ok: false, status: "not_connected" as IntegrationStatus, message: "Integration not found." };
  }

  if (key === "ollama") {
    const result = await testOllamaConnection(settings);
    if (!result.ok) {
      return {
        ok: false,
        status: "not_connected" as IntegrationStatus,
        message: result.error || "Could not reach Ollama on the configured URL.",
      };
    }

    return {
      ok: true,
      status: "connected" as IntegrationStatus,
      message: result.modelAvailable
        ? `Ollama responded successfully and model ${result.model} is available.`
        : `Ollama responded successfully, but model ${result.model} was not listed by /api/tags.`,
    };
  }

  if (key === "pocketbase") {
    const url = integration.fields.find((item) => item.key === "url")?.value || runtime.storage.pocketbaseUrl;
    const result = await testPocketBaseConnection(url);
    return {
      ok: result.ok,
      status: result.ok ? ("connected" as IntegrationStatus) : ("not_connected" as IntegrationStatus),
      message: result.message,
    };
  }

  return { ok: true, status: integration.status, message: "Configuration saved. Live testing is not wired yet for this integration." };
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const tasks = await listTasks();
  const map = new Map<string, ProjectSummary>();

  tasks.forEach((task) => {
    const id = task.projectId || "general";
    map.set(id, {
      id,
      title: toTitle(id),
    });
  });

  if (!map.size) {
    map.set("general", { id: "general", title: "General" });
  }

  return Array.from(map.values()).sort((left, right) => left.title.localeCompare(right.title));
}

export async function listPendingRecipeApprovals() {
  return persistence.listTempFiles("recipe_");
}

export async function getHomeSnapshot(): Promise<HomeSnapshot> {
  const [tasks, recipes, mealPlan, grocery, settings, pendingApprovals] = await Promise.all([
    listTasks(),
    listRecipes(),
    getMealPlan(),
    listGroceryItems(),
    getSettings(),
    listPendingRecipeApprovals(),
  ]);

  const openTasks = tasks.filter((item) => item.status !== "done");
  const dueSoon = tasks.filter((item) => item.status !== "done" && item.dueDate && item.dueDate <= addDays(todayDate(), 3));
  const groceryOpen = grocery.filter((item) => !item.checked);
  const recipeNames = recipes.map((recipe) => recipe.name || "Untitled recipe").slice(0, 12);
  const dinners = mealPlan.entries
    .filter((entry) => entry.recipeName)
    .slice(0, 5)
    .map((entry) => ({
      date: entry.date,
      recipeName: entry.recipeName,
    }));
  const [brief, ollamaConnection] = await Promise.all([
    generateDashboardBrief({
      recipeCount: recipes.length,
      pendingApprovals: pendingApprovals.length,
      dinners,
      recipeNames,
    }),
    testOllamaConnection(settings),
  ]);

  return {
    metrics: [
      {
        label: "Open tasks",
        value: `${openTasks.length}`,
        detail: dueSoon.length > 0 ? `${dueSoon.length} due within three days` : "No urgent due dates right now",
      },
      {
        label: "Recipes",
        value: `${recipes.length}`,
        detail: pendingApprovals.length > 0 ? `${pendingApprovals.length} awaiting review` : "Library ready for planning",
      },
      {
        label: "Meal plan",
        value: `${mealPlan.entries.filter((item) => item.recipeName).length}/5`,
        detail: "Five-day dinner foundation",
      },
      {
        label: "Grocery",
        value: `${groceryOpen.length}`,
        detail: groceryOpen.length > 0 ? "Unchecked items still pending" : "List is cleared",
      },
    ],
    quickActions: brief.quick_actions.map((item) => ({
      title: item.title,
      detail: item.detail,
      href: dashboardTargetToHref(item.target),
    })),
    assistantSuggestions: brief.suggestions.map((item) => ({
      title: item.title,
      detail: item.detail,
      href: dashboardTargetToHref(item.target),
    })),
    pendingApprovals,
    activePlans: mealPlan.entries.map((entry) => ({
      title: entry.date,
      detail: entry.recipeName || "No dinner assigned yet",
    })),
    assistantBrief: {
      summary: brief.summary,
      source: brief.metadata.source,
      model: brief.metadata.model,
      focusItems: brief.focus_items,
    },
    assistantStatus: {
      provider: "Ollama",
      status: brief.metadata.source === "ollama" || ollamaConnection.ok ? "connected" : "not_connected",
      detail:
        brief.metadata.source === "ollama"
          ? `Local model is live for the home dashboard and task ranking. Active model: ${brief.metadata.model}.`
          : ollamaConnection.ok
            ? `Ollama is reachable, but the home brief fell back to local logic. Active model: ${brief.metadata.model}.`
            : "Ollama is not reachable right now, so Jarbis is using local fallback logic where available.",
    },
  };
}
