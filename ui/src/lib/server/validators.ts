import type {
  BuilderAgentRunSummary,
  BuilderArchitectureComponent,
  BuilderArtifactKind,
  BuilderBuildPlan,
  BuilderBuildRequest,
  BuilderCreateRequestInput,
  BuilderDocumentationNotes,
  BuilderFileTask,
  BuilderImplementationStep,
  BuilderQaChecklist,
  BuilderRequestStatus,
  BuilderStoredPlan,
  BuilderStoredRequest,
  CFOAccountSource,
  CFOAccountSyncState,
  CFOContributionSourceType,
  CFOContributionStopScope,
  CFOCryptoScenarioMode,
  CFOData,
  CFODebtPayoffStrategy,
  CFOImportProvider,
  CFORecurringCashflowCadence,
  CFORecurringCashflowSource,
  CFORecurringCashflowTaxTreatment,
  CFORecurringCashflowType,
  CFORetirementWithdrawalStrategy,
  ContributionPlanCategory,
  ContributionPlanFrequency,
  DataSourceSyncState,
  DataSyncJobStatus,
  DataSyncJobType,
  FinancialAccountCategory,
  FinancialAccountType,
  FinancialTransactionSourceType,
  FinancialTransactionType,
  FinancialGoalFundingSource,
  FinancialGoalType,
  FeatureFlagRecord,
  FeatureFlagUpdateInput,
  FinancialPlanningEventCategory,
  FinancialPlanningEventImpactTarget,
  FinancialPlanningEventRecurrence,
  FinancialPlanningEventType,
  HouseholdFinanceEventSourceType,
  HouseholdFinanceEventType,
  ReconciliationStatus,
  GroceryCategory,
  GroceryItem,
  IntegrationField,
  MealPlan,
  NetWorthAccount,
  NetWorthAccountCategory,
  NetWorthAccountKind,
  MoneyEvent,
  MoneyEventRecurrence,
  MoneyEventStatus,
  Recipe,
  SettingsData,
  StreamingData,
  StreamingTitle,
  StreamingTitlePriority,
  StreamingTitleStatus,
  StreamingTitleType,
  Task,
  TaskChecklistItem,
  TaskPriority,
  BuilderPlanChange,
  BuilderPlanIssue,
  BuilderQaChecklistSectionKey,
  BuilderPlanTestCase,
  TaskRepeatReminder,
  BuilderReuseOpportunity,
  TaskSource,
  TaskStatus,
} from "@/lib/types";

const builderQaChecklistSectionKeys: BuilderQaChecklistSectionKey[] = [
  "happy_path_tests",
  "error_path_tests",
  "edge_cases",
  "data_validation_checks",
  "ui_checks",
  "integration_checks",
  "logging_checks",
  "rollback_fallback_checks",
];

const builderArtifactKinds: BuilderArtifactKind[] = [
  "codex_prompt",
  "qa_checklist",
  "documentation_notes",
];

const taskStatuses: TaskStatus[] = ["inbox", "open", "waiting", "next", "scheduled", "done", "canceled"];
const taskPriorities: TaskPriority[] = ["low", "medium", "high"];
const taskRepeatReminders: TaskRepeatReminder[] = ["none", "daily", "weekly"];
const taskSources: TaskSource[] = ["manual", "gmail", "calendar", "agent", "recipe", "money"];
const groceryCategories: GroceryCategory[] = ["Produce", "Protein", "Dairy", "Frozen", "Pantry", "Bakery", "Household", "Other"];
const moneyRecurrence: MoneyEventRecurrence[] = ["once", "weekly", "monthly", "yearly"];
const moneyStatuses: MoneyEventStatus[] = ["complete", "needs_review"];
const moneySources: MoneyEvent["source"][] = ["manual", "ynab", "calendar_context", "agent"];
const ynabModes: MoneyEvent["ynabSync"][] = ["manual", "disabled", "explicit_opt_in"];
const netWorthAccountKinds: NetWorthAccountKind[] = ["asset", "liability"];
const netWorthAccountCategories: NetWorthAccountCategory[] = [
  "cash",
  "investment",
  "retirement",
  "real_estate",
  "vehicle",
  "credit_card",
  "loan",
  "mortgage",
  "other",
];
const integrationFieldTypes: IntegrationField["type"][] = ["text", "password", "url", "checkbox"];
const accountTypes: FinancialAccountType[] = ["asset", "liability"];
const accountCategories: FinancialAccountCategory[] = [
  "checking",
  "savings",
  "brokerage",
  "retirement",
  "credit_card",
  "loan",
  "mortgage",
  "crypto",
  "other",
];
const goalFundingSources: FinancialGoalFundingSource[] = [
  "liquid_assets",
  "invested_assets",
  "retirement_assets",
  "net_worth",
];
const cfoAccountSources: CFOAccountSource[] = ["manual", "ynab", "plaid", "csv"];
const cfoAccountSyncStates: CFOAccountSyncState[] = ["manual", "mapped", "synced", "stale", "error"];
const cfoImportProviders: CFOImportProvider[] = ["ynab", "plaid", "csv"];
const cfoDebtStrategies: CFODebtPayoffStrategy[] = ["minimum", "planned", "aggressive"];
const cfoContributionScopes: CFOContributionStopScope[] = ["all", "taxable", "retirement"];
const cfoCryptoModes: CFOCryptoScenarioMode[] = ["step_up", "higher_growth", "account_override"];
const cfoContributionSourceTypes: CFOContributionSourceType[] = [
  "taxable_savings",
  "retirement_employee",
  "retirement_employer",
  "retirement_withdrawal",
];
const cfoRecurringCashflowTypes: CFORecurringCashflowType[] = ["income", "expense"];
const cfoRecurringCashflowCadences: CFORecurringCashflowCadence[] = ["monthly", "quarterly", "yearly"];
const cfoRecurringCashflowTaxTreatments: CFORecurringCashflowTaxTreatment[] = ["pretax", "aftertax"];
const cfoRecurringCashflowSources: CFORecurringCashflowSource[] = [
  "manual",
  "ynab",
  "plaid",
  "csv",
  "ynab_rule",
  "plaid_stream",
  "csv_template",
];
const cfoRetirementWithdrawalStrategies: CFORetirementWithdrawalStrategy[] = ["retirement_first", "pro_rata"];
const contributionPlanFrequencies: ContributionPlanFrequency[] = ["monthly", "quarterly", "yearly"];
const contributionPlanCategories: ContributionPlanCategory[] = [
  "taxable_brokerage",
  "401k_employee",
  "employer_match",
  "ira",
  "hsa",
  "cash_reserve",
  "debt_paydown",
  "crypto",
  "other",
];
const transactionTypes: FinancialTransactionType[] = ["income", "expense", "transfer", "adjustment"];
const transactionSourceTypes: FinancialTransactionSourceType[] = ["manual", "imported", "synced", "derived"];
const householdFinanceEventTypes: HouseholdFinanceEventType[] = [
  "house_purchase",
  "child_expense",
  "tuition",
  "car_purchase",
  "debt_payoff",
  "salary_increase",
  "bonus",
  "inheritance",
  "renovation",
  "relocation",
  "retirement",
  "custom",
];
const householdFinanceEventSourceTypes: HouseholdFinanceEventSourceType[] = ["manual", "imported", "synced", "derived"];
const dataSourceSyncStates: DataSourceSyncState[] = ["never_synced", "ready", "connected", "needs_attention", "error", "stale", "mock"];
const reconciliationStatuses: ReconciliationStatus[] = ["unmatched", "suggested_match", "matched", "duplicate", "conflict"];
const dataSyncJobStatuses: DataSyncJobStatus[] = ["success", "warning", "error", "running", "mock"];
const dataSyncJobTypes: DataSyncJobType[] = ["csv_import", "sync", "manual_refresh", "validation"];
const goalTypes: FinancialGoalType[] = ["custom", "emergency_fund", "down_payment", "retirement", "debt_free"];
const planningEventTypes: FinancialPlanningEventType[] = [
  "custom",
  "windfall",
  "bonus_income",
  "inheritance",
  "large_expense",
  "house_purchase",
  "down_payment",
  "mortgage_start",
  "planned_debt_payoff",
  "contribution_stop",
  "contribution_increase",
  "crypto_override",
];
const planningEventCategories: FinancialPlanningEventCategory[] = ["income", "expense", "housing", "debt", "investment", "crypto", "custom"];
const planningEventTargets: FinancialPlanningEventImpactTarget[] = ["cash", "invested", "retirement", "crypto", "debt", "home"];
const planningEventRecurrence: FinancialPlanningEventRecurrence[] = ["once", "yearly"];
const streamingTypes: StreamingTitleType[] = ["movie", "show"];
const streamingStatuses: StreamingTitleStatus[] = ["watchlist", "in_progress", "watched", "dropped"];
const streamingPriorities: StreamingTitlePriority[] = ["low", "medium", "high"];
const streamingSources: StreamingTitle["sourceType"][] = ["manual", "mock", "synced"];
const builderRequestStatuses: BuilderRequestStatus[] = ["new", "planning", "planned", "archived"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown) {
  return typeof value === "string" ? value : "";
}

function asStringArray(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function asTaskChecklist(value: unknown): TaskChecklistItem[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item): item is Record<string, unknown> => isRecord(item))
    .map((item, index) => ({
      id: asString(item.id) || `checklist_${index}`,
      title: asString(item.title).trim(),
      completed: Boolean(item.completed),
    }))
    .filter((item) => item.title.length > 0);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === "string" && allowed.includes(value as T);
}

export function validateTaskInput(body: unknown) {
  if (!isRecord(body)) {
    return { ok: false as const, error: "Task payload must be an object." };
  }

  const title = asString(body.title).trim();
  if (!title) {
    return { ok: false as const, error: "Task title is required." };
  }

  if (body.status !== undefined && !isOneOf(body.status, [...taskStatuses, "todo", "in_progress"])) {
    return { ok: false as const, error: "Task status is invalid." };
  }

  if (body.priority !== undefined && !isOneOf(body.priority, taskPriorities)) {
    return { ok: false as const, error: "Task priority is invalid." };
  }

  if (body.source !== undefined && !isOneOf(body.source, taskSources)) {
    return { ok: false as const, error: "Task source is invalid." };
  }

  if (body.repeatReminder !== undefined && !isOneOf(body.repeatReminder, taskRepeatReminders)) {
    return { ok: false as const, error: "Task repeat reminder is invalid." };
  }

  const normalizedStatus: TaskStatus | undefined =
    body.status === "todo"
      ? "inbox"
      : body.status === "in_progress"
        ? "next"
        : isOneOf(body.status, taskStatuses)
          ? body.status
          : undefined;
  const snoozeCount = isFiniteNumber(body.snoozeCount) ? body.snoozeCount : undefined;

  return {
    ok: true as const,
    value: {
      title,
      taskType: body.taskType === "project" ? "project" : "quick_task",
      description: asString(body.description),
      status: normalizedStatus,
      priority: isOneOf(body.priority, taskPriorities) ? body.priority : undefined,
      dueAt: asString(body.dueAt),
      dueDate: asString(body.dueDate),
      reminderAt: asString(body.reminderAt),
      repeatReminder: isOneOf(body.repeatReminder, taskRepeatReminders) ? body.repeatReminder : undefined,
      projectId: asString(body.projectId),
      category: asString(body.category),
      source: isOneOf(body.source, taskSources) ? body.source : undefined,
      tags: asStringArray(body.tags),
      checklist: asTaskChecklist(body.checklist),
      urgent: Boolean(body.urgent),
      important: Boolean(body.important),
      rationale: asString(body.rationale),
      completedAt: asString(body.completedAt),
      lastPushReminderAt: asString(body.lastPushReminderAt),
      snoozeCount,
    } satisfies Partial<Task>,
  };
}

export function validateTaskCollection(body: unknown) {
  if (!isRecord(body) || !Array.isArray(body.items)) {
    return { ok: false as const, error: "Task collection payload must include an items array." };
  }

  for (const item of body.items) {
    const result = validateTaskInput(item);
    if (!result.ok) {
      return result;
    }
  }

  return { ok: true as const, value: body.items as Task[] };
}

export function validateRecipeInput(body: unknown) {
  if (!isRecord(body)) {
    return { ok: false as const, error: "Recipe payload must be an object." };
  }

  const name = asString(body.name).trim();
  if (!name) {
    return { ok: false as const, error: "Recipe name is required." };
  }

  return {
    ok: true as const,
    value: {
      name,
      description: asString(body.description),
      ingredients: asStringArray(body.ingredients),
      steps: asStringArray(body.steps),
      tags: asStringArray(body.tags),
      source: asString(body.source),
      sourceUrl: asString(body.sourceUrl),
      sourceFile: asString(body.sourceFile),
    } satisfies Partial<Recipe>,
  };
}

export function validateMealPlanInput(body: unknown) {
  if (!isRecord(body) || !Array.isArray(body.entries)) {
    return { ok: false as const, error: "Meal plan payload must include entries." };
  }

  for (const entry of body.entries) {
    if (!isRecord(entry) || !asString(entry.date)) {
      return { ok: false as const, error: "Each meal plan entry must include a date." };
    }
  }

  if (body.prepSessions !== undefined && !Array.isArray(body.prepSessions)) {
    return { ok: false as const, error: "Prep sessions must be an array." };
  }

  if (Array.isArray(body.prepSessions)) {
    for (const session of body.prepSessions) {
      if (!isRecord(session) || !asString(session.date) || !asString(session.title)) {
        return { ok: false as const, error: "Each prep session must include a title and date." };
      }
    }
  }

  if (body.calendarLinks !== undefined && !Array.isArray(body.calendarLinks)) {
    return { ok: false as const, error: "Calendar links must be an array." };
  }

  return { ok: true as const, value: body as MealPlan };
}

export function validateGroceryInput(body: unknown) {
  if (!isRecord(body)) {
    return { ok: false as const, error: "Grocery payload must be an object." };
  }

  const name = asString(body.name).trim();
  if (!name) {
    return { ok: false as const, error: "Grocery item name is required." };
  }

  if (body.category !== undefined && !isOneOf(body.category, groceryCategories)) {
    return { ok: false as const, error: "Grocery category is invalid." };
  }

  return {
    ok: true as const,
    value: {
      name,
      category: body.category,
      quantity: asString(body.quantity),
      checked: Boolean(body.checked),
      source: asString(body.source),
      notes: asString(body.notes),
      recipeIds: asStringArray(body.recipeIds),
    } satisfies Partial<GroceryItem>,
  };
}

export function validateMoneyEventInput(body: unknown) {
  if (!isRecord(body)) {
    return { ok: false as const, error: "Money event payload must be an object." };
  }

  const title = asString(body.title).trim();
  if (!title) {
    return { ok: false as const, error: "Money event title is required." };
  }

  const amount = Number(body.amount);
  if (!Number.isFinite(amount)) {
    return { ok: false as const, error: "Money event amount must be a number." };
  }

  if (body.recurrence !== undefined && !isOneOf(body.recurrence, moneyRecurrence)) {
    return { ok: false as const, error: "Money event recurrence is invalid." };
  }

  if (body.status !== undefined && !isOneOf(body.status, moneyStatuses)) {
    return { ok: false as const, error: "Money event status is invalid." };
  }

  if (body.source !== undefined && !isOneOf(body.source, moneySources)) {
    return { ok: false as const, error: "Money event source is invalid." };
  }

  if (body.ynabSync !== undefined && !isOneOf(body.ynabSync, ynabModes)) {
    return { ok: false as const, error: "Money event write-back mode is invalid." };
  }

  return {
    ok: true as const,
    value: {
      title,
      amount,
      date: asString(body.date),
      recurrence: body.recurrence,
      account: asString(body.account),
      category: asString(body.category),
      notes: asString(body.notes),
      status: body.status,
      source: body.source,
      ynabSync: body.ynabSync,
    } satisfies Partial<MoneyEvent>,
  };
}

export function validateNetWorthAccountsInput(body: unknown) {
  if (!isRecord(body) || !Array.isArray(body.accounts)) {
    return { ok: false as const, error: "Net worth payload must include an accounts array." };
  }

  const accounts: NetWorthAccount[] = [];

  for (const [index, value] of body.accounts.entries()) {
    if (!isRecord(value)) {
      return { ok: false as const, error: `Net worth account ${index + 1} is invalid.` };
    }

    const name = asString(value.name).trim();
    if (!name) {
      return { ok: false as const, error: `Net worth account ${index + 1} needs a name.` };
    }

    const balance = Number(value.balance);
    if (!Number.isFinite(balance)) {
      return { ok: false as const, error: `Net worth account ${name} must have a numeric balance.` };
    }

    if (!isOneOf(value.kind, netWorthAccountKinds)) {
      return { ok: false as const, error: `Net worth account ${name} has an invalid asset/liability type.` };
    }

    if (value.category !== undefined && !isOneOf(value.category, netWorthAccountCategories)) {
      return { ok: false as const, error: `Net worth account ${name} has an invalid account type.` };
    }

    accounts.push({
      id: asString(value.id),
      name,
      category: (value.category as NetWorthAccountCategory) || (value.kind === "liability" ? "credit_card" : "cash"),
      kind: value.kind as NetWorthAccountKind,
      balance,
      source: "manual",
      note: asString(value.note),
      lastUpdatedAt: asString(value.lastUpdatedAt),
    });
  }

  return {
    ok: true as const,
    value: accounts,
  };
}

export function validateSettingsInput(body: unknown) {
  if (!isRecord(body) || !isRecord(body.general) || !isRecord(body.agents) || !isRecord(body.storage) || !Array.isArray(body.integrations)) {
    return { ok: false as const, error: "Settings payload is invalid." };
  }

  if (body.notifications !== undefined && !isRecord(body.notifications)) {
    return { ok: false as const, error: "Notification settings payload is invalid." };
  }

  for (const integration of body.integrations) {
    if (!isRecord(integration) || typeof integration.key !== "string" || !Array.isArray(integration.fields)) {
      return { ok: false as const, error: "Integration payload is invalid." };
    }

    for (const field of integration.fields) {
      if (!isRecord(field) || typeof field.key !== "string" || !isOneOf(field.type, integrationFieldTypes)) {
        return { ok: false as const, error: "Integration field payload is invalid." };
      }
    }
  }

  return { ok: true as const, value: body as SettingsData };
}

function asBoolean(value: unknown) {
  return typeof value === "boolean" ? value : null;
}

function asStoredFeatureFlagRecord(value: unknown): FeatureFlagRecord | null {
  if (!isRecord(value)) {
    return null;
  }

  const key = asString(value.key).trim();
  const enabled = asBoolean(value.enabled);

  if (!key || enabled === null) {
    return null;
  }

  return {
    key,
    description: asString(value.description).trim(),
    enabled,
    scope: asString(value.scope).trim(),
    updatedAt: asString(value.updatedAt).trim(),
  };
}

export function validateFeatureFlagCollection(body: unknown) {
  if (!Array.isArray(body)) {
    return { ok: false as const, error: "Feature flag payload must be an array." };
  }

  const items = body.map((item) => asStoredFeatureFlagRecord(item)).filter((item): item is FeatureFlagRecord => Boolean(item));
  return {
    ok: true as const,
    value: items,
  };
}

function asFeatureFlagUpdate(value: unknown): FeatureFlagUpdateInput | null {
  if (!isRecord(value)) {
    return null;
  }

  const key = asString(value.key).trim();
  const enabled = asBoolean(value.enabled);

  if (!key || enabled === null) {
    return null;
  }

  return {
    key,
    enabled,
  };
}

export function validateFeatureFlagUpdateRequest(body: unknown) {
  if (!isRecord(body) || !Array.isArray(body.flags)) {
    return { ok: false as const, error: "Feature flag update payload must include a flags array." };
  }

  const flags = body.flags.map((item) => asFeatureFlagUpdate(item)).filter((item): item is FeatureFlagUpdateInput => Boolean(item));
  if (flags.length !== body.flags.length) {
    return { ok: false as const, error: "Each feature flag update must include a key and enabled value." };
  }

  return {
    ok: true as const,
    value: flags,
  };
}

export function validateBuilderRequestInput(body: unknown) {
  if (!isRecord(body)) {
    return { ok: false as const, error: "Builder request payload must be an object." };
  }

  const featureRequest = asString(body.featureRequest).trim();
  if (!featureRequest) {
    return { ok: false as const, error: "Feature request is required." };
  }

  return {
    ok: true as const,
    value: {
      title: asString(body.title).trim(),
      featureRequest,
      context: asString(body.context).trim(),
      goals: asStringArray(body.goals).map((item) => item.trim()).filter(Boolean),
      constraints: asStringArray(body.constraints).map((item) => item.trim()).filter(Boolean),
      requestedBy: asString(body.requestedBy).trim(),
    } satisfies BuilderBuildRequest,
  };
}

export function validateBuilderCreateRequestInput(body: unknown) {
  if (!isRecord(body)) {
    return { ok: false as const, error: "Build request payload must be an object." };
  }

  const description = asString(body.description ?? body.featureRequest).trim();
  if (!description) {
    return { ok: false as const, error: "Build request description is required." };
  }

  if (body.status !== undefined && !isOneOf(body.status, builderRequestStatuses)) {
    return { ok: false as const, error: "Build request status is invalid." };
  }

  if (body.priority !== undefined && !isOneOf(body.priority, ["low", "medium", "high"] as const)) {
    return { ok: false as const, error: "Build request priority is invalid." };
  }

  return {
    ok: true as const,
    value: {
      title: asString(body.title).trim(),
      description,
      status: isOneOf(body.status, builderRequestStatuses) ? body.status : "new",
      priority: isOneOf(body.priority, ["low", "medium", "high"] as const) ? body.priority : "medium",
      requestedBy: asString(body.requestedBy).trim(),
      domain: asString(body.domain).trim(),
      notes: asString(body.notes).trim(),
      context: asString(body.context).trim(),
      goals: asStringArray(body.goals).map((item) => item.trim()).filter(Boolean),
      constraints: asStringArray(body.constraints).map((item) => item.trim()).filter(Boolean),
    } satisfies BuilderCreateRequestInput,
  };
}

function asStoredBuilderRequestRecord(value: unknown): BuilderStoredRequest | null {
  if (!isRecord(value)) {
    return null;
  }

  const requestPayloadResult = validateBuilderRequestInput(value.requestPayload);
  if (!requestPayloadResult.ok) {
    return null;
  }

  const id = asString(value.id).trim();
  const title = asString(value.title).trim();
  const description = asString(value.description).trim();
  const createdAt = asString(value.createdAt).trim();
  const updatedAt = asString(value.updatedAt).trim();

  if (!id || !title || !description || !createdAt || !updatedAt) {
    return null;
  }

  return {
    id,
    title,
    description,
    status: isOneOf(value.status, builderRequestStatuses) ? value.status : "new",
    priority: isOneOf(value.priority, ["low", "medium", "high"] as const) ? value.priority : "medium",
    requestedBy: asString(value.requestedBy).trim(),
    domain: asString(value.domain).trim(),
    notes: asString(value.notes).trim(),
    requestPayload: requestPayloadResult.value,
    createdAt,
    updatedAt,
  };
}

export function validateBuilderStoredRequestCollection(body: unknown) {
  if (!Array.isArray(body)) {
    return { ok: false as const, error: "Stored build request payload must be an array." };
  }

  const items = body.map((item) => asStoredBuilderRequestRecord(item)).filter((item): item is BuilderStoredRequest => Boolean(item));
  return {
    ok: true as const,
    value: items,
  };
}

function asBuilderPlanChangeArray(value: unknown): BuilderPlanChange[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item): item is Record<string, unknown> => isRecord(item))
    .map((item) => ({
      title: asString(item.title).trim(),
      summary: asString(item.summary).trim(),
      details: asStringArray(item.details).map((detail) => detail.trim()).filter(Boolean),
      touchedAreas: asStringArray(item.touchedAreas).map((area) => area.trim()).filter(Boolean),
      priority: isOneOf(item.priority, ["low", "medium", "high"] as const) ? item.priority : "medium",
    }))
    .filter((item) => item.title.length > 0 && item.summary.length > 0);
}

function asBuilderReuseOpportunities(value: unknown): BuilderReuseOpportunity[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item): item is Record<string, unknown> => isRecord(item))
    .map((item) => ({
      title: asString(item.title).trim(),
      summary: asString(item.summary).trim(),
      sourceFiles: asStringArray(item.sourceFiles).map((path) => path.trim()).filter(Boolean),
      rationale: asString(item.rationale).trim(),
    }))
    .filter((item) => item.title.length > 0 && item.summary.length > 0);
}

function asBuilderArchitectureComponents(value: unknown): BuilderArchitectureComponent[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item): item is Record<string, unknown> => isRecord(item))
    .map((item) => ({
      name: asString(item.name).trim(),
      responsibility: asString(item.responsibility).trim(),
      insertionPoints: asStringArray(item.insertionPoints).map((path) => path.trim()).filter(Boolean),
    }))
    .filter((item) => item.name.length > 0 && item.responsibility.length > 0);
}

function asBuilderImplementationSteps(value: unknown): BuilderImplementationStep[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item): item is Record<string, unknown> => isRecord(item))
    .map((item, index) => ({
      order: isFiniteNumber(item.order) ? item.order : index + 1,
      title: asString(item.title).trim(),
      summary: asString(item.summary).trim(),
      touchedAreas: asStringArray(item.touchedAreas).map((area) => area.trim()).filter(Boolean),
      dependsOn: asStringArray(item.dependsOn).map((dependency) => dependency.trim()).filter(Boolean),
    }))
    .filter((item) => item.title.length > 0 && item.summary.length > 0);
}

function asBuilderFileTasks(value: unknown): BuilderFileTask[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item): item is Record<string, unknown> => isRecord(item))
    .map((item) => ({
      path: asString(item.path).trim(),
      action: isOneOf(item.action, ["create", "update", "review"] as const) ? item.action : "review",
      summary: asString(item.summary).trim(),
    }))
    .filter((item) => item.path.length > 0 && item.summary.length > 0);
}

function asBuilderPlanIssues(value: unknown): BuilderPlanIssue[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item): item is Record<string, unknown> => isRecord(item))
    .map((item) => ({
      type: isOneOf(item.type, ["risk", "edge_case"] as const) ? item.type : "risk",
      title: asString(item.title).trim(),
      description: asString(item.description).trim(),
      mitigation: asString(item.mitigation).trim() || undefined,
    }))
    .filter((item) => item.title.length > 0 && item.description.length > 0);
}

function asBuilderPlanTestCases(value: unknown): BuilderPlanTestCase[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item): item is Record<string, unknown> => isRecord(item))
    .map((item) => ({
      layer: isOneOf(item.layer, ["unit", "integration", "manual"] as const) ? item.layer : "manual",
      area: asString(item.area).trim(),
      scenario: asString(item.scenario).trim(),
    }))
    .filter((item) => item.area.length > 0 && item.scenario.length > 0);
}

function asBuilderQaChecklist(value: unknown): BuilderQaChecklist | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  const summary = asString(value.summary).trim();
  const sections = Array.isArray(value.sections)
    ? value.sections
        .filter((item): item is Record<string, unknown> => isRecord(item))
        .map((item) => ({
          key: isOneOf(item.key, builderQaChecklistSectionKeys)
            ? item.key
            : "happy_path_tests",
          title: asString(item.title).trim(),
          items: asStringArray(item.items).map((entry) => entry.trim()).filter(Boolean),
        }))
        .filter((item) => item.title.length > 0 && item.items.length > 0)
    : [];

  if (!summary && sections.length === 0) {
    return undefined;
  }

  return {
    summary,
    sections,
  };
}

function asBuilderDocumentationNotes(value: unknown): BuilderDocumentationNotes | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  const summary = asString(value.summary).trim();
  const whatFeatureWasAdded = asString(value.whatFeatureWasAdded).trim();
  const notes = {
    summary,
    whatFeatureWasAdded,
    newEnvVars: asStringArray(value.newEnvVars).map((item) => item.trim()).filter(Boolean),
    setupMigrationSteps: asStringArray(value.setupMigrationSteps).map((item) => item.trim()).filter(Boolean),
    newRoutesEndpoints: asStringArray(value.newRoutesEndpoints).map((item) => item.trim()).filter(Boolean),
    newPagesViews: asStringArray(value.newPagesViews).map((item) => item.trim()).filter(Boolean),
    newCollectionsModels: asStringArray(value.newCollectionsModels).map((item) => item.trim()).filter(Boolean),
    localTestingSteps: asStringArray(value.localTestingSteps).map((item) => item.trim()).filter(Boolean),
    knownLimitations: asStringArray(value.knownLimitations).map((item) => item.trim()).filter(Boolean),
  };

  if (!notes.summary && !notes.whatFeatureWasAdded) {
    return undefined;
  }

  return notes;
}

function asObsidianStoredNoteReference(value: unknown) {
  if (!isRecord(value)) {
    return undefined;
  }

  const folderKey = asString(value.folderKey).trim();
  const relativePath = asString(value.relativePath).trim();
  const filename = asString(value.filename).trim();
  const exportedAt = asString(value.exportedAt).trim();

  if (
    !folderKey
    || !relativePath
    || !filename
    || !exportedAt
    || !isOneOf(folderKey, ["system", "builds", "knowledge", "finance", "home", "groceries", "travel", "health", "ideas"] as const)
  ) {
    return undefined;
  }

  return {
    folderKey,
    relativePath,
    filename,
    exportedAt,
  };
}

function asBuilderArtifactKinds(value: unknown): BuilderArtifactKind[] {
  return asStringArray(value)
    .map((item) => item.trim())
    .filter((item): item is BuilderArtifactKind => isOneOf(item, builderArtifactKinds));
}

function asBuilderAgentRunSummary(value: unknown): BuilderAgentRunSummary | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  const id = asString(value.id).trim();
  const buildRequestId = asString(value.buildRequestId).trim();
  const buildPlanId = asString(value.buildPlanId).trim();
  const requestTitle = asString(value.requestTitle).trim();
  const domain = asString(value.domain).trim();
  const summary = asString(value.summary).trim();
  const provider = asString(value.provider).trim();
  const model = asString(value.model).trim();
  const generatedAt = asString(value.generatedAt).trim();
  const updatedAt = asString(value.updatedAt).trim();

  if (!id || !buildRequestId || !buildPlanId || !summary || !provider || !model || !generatedAt || !updatedAt) {
    return undefined;
  }

  return {
    id,
    buildRequestId,
    buildPlanId,
    requestTitle,
    domain,
    summary,
    provider,
    model,
    artifactKinds: asBuilderArtifactKinds(value.artifactKinds),
    changedAreas: asStringArray(value.changedAreas).map((item) => item.trim()).filter(Boolean),
    outstandingWork: asStringArray(value.outstandingWork).map((item) => item.trim()).filter(Boolean),
    generatedAt,
    updatedAt,
  };
}

export function validateBuilderPlanOutput(body: unknown) {
  if (!isRecord(body)) {
    return { ok: false as const, error: "Builder plan payload must be an object." };
  }

  const featureRequestRecord = isRecord(body.featureRequest) ? body.featureRequest : null;
  if (!featureRequestRecord) {
    return { ok: false as const, error: "Builder plan featureRequest section is required." };
  }

  const featureRequestResult = validateBuilderRequestInput(featureRequestRecord);
  if (!featureRequestResult.ok) {
    return { ok: false as const, error: featureRequestResult.error };
  }

  const goal = asString(body.goal).trim();
  if (!goal) {
    return { ok: false as const, error: "Builder plan goal is required." };
  }

  const proposedArchitectureRecord = isRecord(body.proposedArchitecture) ? body.proposedArchitecture : null;
  if (!proposedArchitectureRecord) {
    return { ok: false as const, error: "Builder plan proposedArchitecture section is required." };
  }

  const systemsImpacted = Array.isArray(body.systemsImpacted)
    ? body.systemsImpacted
        .filter((item): item is Record<string, unknown> => isRecord(item))
        .map((item) => ({
          key: asString(item.key).trim(),
          label: asString(item.label).trim(),
          reason: asString(item.reason).trim(),
          existingModules: asStringArray(item.existingModules).map((path) => path.trim()).filter(Boolean),
        }))
        .filter((item) => item.key.length > 0 && item.label.length > 0 && item.reason.length > 0)
    : [];

  if (systemsImpacted.length === 0) {
    return { ok: false as const, error: "Builder plan must include at least one impacted system." };
  }

  const plan = {
    featureRequest: {
      ...featureRequestResult.value,
      title: featureRequestResult.value.title,
    },
    goal,
    systemsImpacted,
    reuseOpportunities: asBuilderReuseOpportunities(body.reuseOpportunities),
    proposedArchitecture: {
      summary: asString(proposedArchitectureRecord.summary).trim(),
      components: asBuilderArchitectureComponents(proposedArchitectureRecord.components),
      decisionNotes: asStringArray(proposedArchitectureRecord.decisionNotes).map((item) => item.trim()).filter(Boolean),
    },
    dataModelChanges: asBuilderPlanChangeArray(body.dataModelChanges),
    apiServiceChanges: asBuilderPlanChangeArray(body.apiServiceChanges),
    uiChanges: asBuilderPlanChangeArray(body.uiChanges),
    automationJobs: asBuilderPlanChangeArray(body.automationJobs),
    implementationPlan: asBuilderImplementationSteps(body.implementationPlan),
    fileLevelTaskList: asBuilderFileTasks(body.fileLevelTaskList),
    risksEdgeCases: asBuilderPlanIssues(body.risksEdgeCases),
    testPlan: asBuilderPlanTestCases(body.testPlan),
    qaChecklist: asBuilderQaChecklist(body.qaChecklist),
    documentationNotes: asBuilderDocumentationNotes(body.documentationNotes),
    acceptanceCriteria: asStringArray(body.acceptanceCriteria).map((item) => item.trim()).filter(Boolean),
    codexPrompt: asString(body.codexPrompt).trim(),
    metadata: isRecord(body.metadata)
      ? {
          generatedAt: asString(body.metadata.generatedAt).trim(),
          provider: asString(body.metadata.provider).trim(),
          model: asString(body.metadata.model).trim(),
          promptVersion: asString(body.metadata.promptVersion).trim(),
          usedFallback: Boolean(body.metadata.usedFallback),
          notes: asStringArray(body.metadata.notes).map((item) => item.trim()).filter(Boolean),
        }
      : {
          generatedAt: "",
          provider: "",
          model: "",
          promptVersion: "",
          usedFallback: false,
          notes: [],
        },
    extensions: isRecord(body.extensions) ? body.extensions : undefined,
  } satisfies BuilderBuildPlan;

  if (!plan.proposedArchitecture.summary) {
    return { ok: false as const, error: "Builder plan proposedArchitecture summary is required." };
  }

  if (!plan.featureRequest.title) {
    return { ok: false as const, error: "Builder plan featureRequest title is required." };
  }

  if (plan.implementationPlan.length === 0) {
    return { ok: false as const, error: "Builder plan must include an implementation plan." };
  }

  if (plan.fileLevelTaskList.length === 0) {
    return { ok: false as const, error: "Builder plan must include a file-level task list." };
  }

  if (plan.acceptanceCriteria.length === 0) {
    return { ok: false as const, error: "Builder plan must include acceptance criteria." };
  }

  if (plan.testPlan.length === 0) {
    return { ok: false as const, error: "Builder plan must include a test plan." };
  }

  if (!plan.codexPrompt) {
    return { ok: false as const, error: "Builder plan must include a Codex prompt." };
  }

  if (!plan.metadata.generatedAt || !plan.metadata.provider || !plan.metadata.model || !plan.metadata.promptVersion) {
    return { ok: false as const, error: "Builder plan metadata is incomplete." };
  }

  return {
    ok: true as const,
    value: plan,
  };
}

function asStoredBuilderPlanRecord(value: unknown): BuilderStoredPlan | null {
  if (!isRecord(value)) {
    return null;
  }

  const planPayloadResult = validateBuilderPlanOutput(value.planPayload);
  if (!planPayloadResult.ok) {
    return null;
  }

  const id = asString(value.id).trim();
  const buildRequestId = asString(value.buildRequestId).trim();
  const requestTitle = asString(value.requestTitle).trim() || planPayloadResult.value.featureRequest.title;
  const domain = asString(value.domain).trim() || "general";
  const summary = asString(value.summary).trim();
  const codexPrompt = asString(value.codexPrompt).trim();
  const createdAt = asString(value.createdAt).trim();
  const updatedAt = asString(value.updatedAt).trim();
  const latestRunSummary = asBuilderAgentRunSummary(value.latestRunSummary);
  const artifactsRecord = isRecord(value.artifacts) ? value.artifacts : null;

  if (!id || !buildRequestId || !summary || !codexPrompt || !createdAt || !updatedAt) {
    return null;
  }

  return {
    id,
    buildRequestId,
    requestTitle,
    domain,
    summary,
    architecture: planPayloadResult.value.proposedArchitecture,
    phasedPlan: planPayloadResult.value.implementationPlan,
    codexPrompt,
    artifacts: {
      codexPrompt,
      qaChecklist: asBuilderQaChecklist(artifactsRecord?.qaChecklist) || planPayloadResult.value.qaChecklist,
      documentationNotes: asBuilderDocumentationNotes(artifactsRecord?.documentationNotes) || planPayloadResult.value.documentationNotes,
      obsidianNote: asObsidianStoredNoteReference(artifactsRecord?.obsidianNote),
    },
    risks: planPayloadResult.value.risksEdgeCases,
    acceptanceCriteria: planPayloadResult.value.acceptanceCriteria,
    planPayload: planPayloadResult.value,
    latestRunSummary,
    createdAt,
    updatedAt,
  };
}

export function validateBuilderStoredPlanCollection(body: unknown) {
  if (!Array.isArray(body)) {
    return { ok: false as const, error: "Stored build plan payload must be an array." };
  }

  const items = body.map((item) => asStoredBuilderPlanRecord(item)).filter((item): item is BuilderStoredPlan => Boolean(item));
  return {
    ok: true as const,
    value: items,
  };
}

export function validateBuilderAgentRunSummaryCollection(body: unknown) {
  if (!Array.isArray(body)) {
    return { ok: false as const, error: "Builder agent run summary payload must be an array." };
  }

  return {
    ok: true as const,
    value: body
      .map((item) => asBuilderAgentRunSummary(item))
      .filter((item): item is BuilderAgentRunSummary => Boolean(item)),
  };
}

export function validateStreamingTitleInput(body: unknown) {
  if (!isRecord(body)) {
    return { ok: false as const, error: "Streaming title payload must be an object." };
  }

  const title = asString(body.title).trim();
  if (!title) {
    return { ok: false as const, error: "Streaming title is required." };
  }

  if (body.type !== undefined && !isOneOf(body.type, streamingTypes)) {
    return { ok: false as const, error: "Streaming title type is invalid." };
  }

  if (body.status !== undefined && !isOneOf(body.status, streamingStatuses)) {
    return { ok: false as const, error: "Streaming status is invalid." };
  }

  if (body.priority !== undefined && !isOneOf(body.priority, streamingPriorities)) {
    return { ok: false as const, error: "Streaming priority is invalid." };
  }

  if (body.sourceType !== undefined && !isOneOf(body.sourceType, streamingSources)) {
    return { ok: false as const, error: "Streaming source type is invalid." };
  }

  const year = Number(body.year);
  if (body.year !== undefined && !Number.isFinite(year)) {
    return { ok: false as const, error: "Streaming year must be a number." };
  }
  if (body.year !== undefined && (year < 1900 || year > new Date().getFullYear() + 2)) {
    return { ok: false as const, error: "Streaming year is out of range." };
  }

  const userRating = Number(body.userRating);
  if (body.userRating !== undefined && !Number.isFinite(userRating)) {
    return { ok: false as const, error: "User rating must be a number." };
  }
  if (body.userRating !== undefined && (userRating < 0 || userRating > 10)) {
    return { ok: false as const, error: "User rating must be between 0 and 10." };
  }

  if (body.watchProgress !== undefined && !isRecord(body.watchProgress)) {
    return { ok: false as const, error: "Streaming progress is invalid." };
  }

  if (isRecord(body.watchProgress)) {
    const seasonsWatched = Number(body.watchProgress.seasonsWatched ?? 0);
    const currentSeason = Number(body.watchProgress.currentSeason ?? 1);
    const currentEpisode = Number(body.watchProgress.currentEpisode ?? 1);

    if (!Number.isFinite(seasonsWatched) || seasonsWatched < 0) {
      return { ok: false as const, error: "Seasons watched must be a valid number." };
    }

    if (!Number.isFinite(currentSeason) || currentSeason < 1) {
      return { ok: false as const, error: "Current season must be at least 1." };
    }

    if (!Number.isFinite(currentEpisode) || currentEpisode < 1) {
      return { ok: false as const, error: "Current episode must be at least 1." };
    }
  }

  return {
    ok: true as const,
    value: {
      title,
      type: body.type,
      year: body.year === undefined ? undefined : year,
      genres: asStringArray(body.genres),
      provider: asString(body.provider),
      status: body.status,
      externalRating: asString(body.externalRating),
      userRating: body.userRating === undefined ? undefined : userRating,
      liked: body.liked === true ? true : body.liked === false ? false : null,
      priority: body.priority,
      notes: asString(body.notes),
      watchProgress: isRecord(body.watchProgress)
        ? {
            seasonsWatched: Number(body.watchProgress.seasonsWatched || 0),
            currentSeason: Number(body.watchProgress.currentSeason || 1),
            currentEpisode: Number(body.watchProgress.currentEpisode || 1),
            progressNotes: asString(body.watchProgress.progressNotes),
            lastWatchedAt: asString(body.watchProgress.lastWatchedAt),
          }
        : undefined,
      rewatch: Boolean(body.rewatch),
      dateAdded: asString(body.dateAdded),
      dateWatched: asString(body.dateWatched),
      sourceType: body.sourceType,
    } satisfies Partial<StreamingTitle>,
  };
}

export function validateStreamingDataInput(body: unknown) {
  if (!isRecord(body) || !Array.isArray(body.titles) || !isRecord(body.preferences)) {
    return { ok: false as const, error: "Streaming payload is invalid." };
  }

  if (!Array.isArray(body.preferences.favoriteGenres) || !Array.isArray(body.preferences.preferredProviders) || !Array.isArray(body.preferences.preferredTypes)) {
    return { ok: false as const, error: "Streaming preferences are invalid." };
  }

  if (!Number.isFinite(Number(body.preferences.minimumYear)) || !Number.isFinite(Number(body.preferences.minimumRating))) {
    return { ok: false as const, error: "Streaming preference thresholds are invalid." };
  }

  for (const preferredType of body.preferences.preferredTypes) {
    if (!isOneOf(preferredType, streamingTypes)) {
      return { ok: false as const, error: "Streaming preferred type is invalid." };
    }
  }

  for (const item of body.titles) {
    const result = validateStreamingTitleInput(item);
    if (!result.ok) {
      return result;
    }
  }

  return { ok: true as const, value: body as StreamingData };
}

export function validateCFODataInput(body: unknown) {
  if (
    !isRecord(body) ||
    !Array.isArray(body.accounts) ||
    !Array.isArray(body.scenarios) ||
    !Array.isArray(body.goals) ||
    !Array.isArray(body.accountMappings) ||
    !Array.isArray(body.contributionSourceMappings) ||
    !Array.isArray(body.syncConnections) ||
    !Array.isArray(body.transactions) ||
    !Array.isArray(body.transactionSummaries) ||
    !isRecord(body.cashflowSnapshot) ||
    !Array.isArray(body.contributionPlans) ||
    !Array.isArray(body.householdFinanceEvents) ||
    !Array.isArray(body.syncJobs) ||
    typeof body.activeScenarioId !== "string"
  ) {
    return { ok: false as const, error: "CFO payload is invalid." };
  }

  if (body.scenarios.length === 0) {
    return { ok: false as const, error: "At least one CFO scenario is required." };
  }

  for (const [index, account] of body.accounts.entries()) {
    if (!isRecord(account)) {
      return { ok: false as const, error: `Account ${index + 1} is invalid.` };
    }

    if (!asString(account.name).trim()) {
      return { ok: false as const, error: `Account ${index + 1} needs a name.` };
    }

    if (account.accountType !== undefined && !isOneOf(account.accountType, accountTypes)) {
      return { ok: false as const, error: `Account ${index + 1} has an invalid type.` };
    }

    if (account.source !== undefined && !isOneOf(account.source, cfoAccountSources)) {
      return { ok: false as const, error: `Account ${index + 1} has an invalid source.` };
    }

    if (account.syncState !== undefined && !isOneOf(account.syncState, cfoAccountSyncStates)) {
      return { ok: false as const, error: `Account ${index + 1} has an invalid sync state.` };
    }

    if (account.dataSource !== undefined) {
      if (!isRecord(account.dataSource)) {
        return { ok: false as const, error: `Account ${index + 1} has invalid source metadata.` };
      }

      if (account.dataSource.syncState !== undefined && !isOneOf(account.dataSource.syncState, dataSourceSyncStates)) {
        return { ok: false as const, error: `Account ${index + 1} has an invalid source sync state.` };
      }

      if (
        account.dataSource.reconciliationStatus !== undefined &&
        !isOneOf(account.dataSource.reconciliationStatus, reconciliationStatuses)
      ) {
        return { ok: false as const, error: `Account ${index + 1} has an invalid reconciliation status.` };
      }
    }

    if (account.category !== undefined && !isOneOf(account.category, accountCategories)) {
      return { ok: false as const, error: `Account ${index + 1} has an invalid category.` };
    }

    if (!isFiniteNumber(account.balance)) {
      return { ok: false as const, error: `Account ${index + 1} needs a valid balance.` };
    }

    if (account.interestRate !== undefined && !isFiniteNumber(account.interestRate)) {
      return { ok: false as const, error: `Account ${index + 1} needs a valid interest rate.` };
    }
  }

  for (const [index, mapping] of body.accountMappings.entries()) {
    if (!isRecord(mapping)) {
      return { ok: false as const, error: `Account mapping ${index + 1} is invalid.` };
    }

    if (mapping.provider !== undefined && !isOneOf(mapping.provider, cfoImportProviders)) {
      return { ok: false as const, error: `Account mapping ${index + 1} has an invalid provider.` };
    }

    if (
      mapping.reconciliationStatus !== undefined &&
      !isOneOf(mapping.reconciliationStatus, reconciliationStatuses)
    ) {
      return { ok: false as const, error: `Account mapping ${index + 1} has an invalid reconciliation status.` };
    }
  }

  for (const [index, mapping] of body.contributionSourceMappings.entries()) {
    if (!isRecord(mapping)) {
      return { ok: false as const, error: `Contribution mapping ${index + 1} is invalid.` };
    }

    if (mapping.sourceType !== undefined && !isOneOf(mapping.sourceType, cfoContributionSourceTypes)) {
      return { ok: false as const, error: `Contribution mapping ${index + 1} has an invalid source type.` };
    }

    if (!asString(mapping.accountId).trim()) {
      return { ok: false as const, error: `Contribution mapping ${index + 1} needs an account.` };
    }

    if (!isFiniteNumber(mapping.allocationPercent)) {
      return { ok: false as const, error: `Contribution mapping ${index + 1} needs a valid allocation percent.` };
    }
  }

  for (const [index, connection] of body.syncConnections.entries()) {
    if (!isRecord(connection)) {
      return { ok: false as const, error: `Sync connection ${index + 1} is invalid.` };
    }

    if (connection.provider !== undefined && !isOneOf(connection.provider, cfoImportProviders)) {
      return { ok: false as const, error: `Sync connection ${index + 1} has an invalid provider.` };
    }
  }

  for (const [index, transaction] of body.transactions.entries()) {
    if (!isRecord(transaction)) {
      return { ok: false as const, error: `Transaction ${index + 1} is invalid.` };
    }

    if (!asString(transaction.description).trim()) {
      return { ok: false as const, error: `Transaction ${index + 1} needs a description.` };
    }

    if (!isFiniteNumber(transaction.amount)) {
      return { ok: false as const, error: `Transaction ${index + 1} needs a valid amount.` };
    }

    if (!isOneOf(transaction.transactionType, transactionTypes)) {
      return { ok: false as const, error: `Transaction ${index + 1} has an invalid type.` };
    }

    if (!isOneOf(transaction.sourceType, transactionSourceTypes)) {
      return { ok: false as const, error: `Transaction ${index + 1} has an invalid source type.` };
    }
  }

  for (const [index, scenario] of body.scenarios.entries()) {
    if (!isRecord(scenario)) {
      return { ok: false as const, error: `Scenario ${index + 1} is invalid.` };
    }

    if (!asString(scenario.name).trim()) {
      return { ok: false as const, error: `Scenario ${index + 1} needs a name.` };
    }

    if (!isRecord(scenario.assumptions)) {
      return { ok: false as const, error: `Scenario ${index + 1} assumptions are invalid.` };
    }

    const assumptions = scenario.assumptions;
    const numericFields = [
      "annualGrossIncome",
      "annualNetSavingsContribution",
      "annualRetirementContribution",
      "employerRetirementContribution",
      "annualSpending",
      "inflationRate",
      "investmentReturnRate",
      "retirementReturnRate",
      "cashReturnRate",
      "cryptoReturnRate",
      "salaryGrowthRate",
      "savingsGrowthRate",
      "annualDebtPaydown",
      "debtInterestRateAssumption",
      "targetFINumber",
      "targetRetirementAge",
      "projectionStartYear",
      "projectionHorizonYears",
      "currentAge",
      "partnerAge",
      "householdRetirementTargetYear",
      "taxPlaceholderRate",
      "capitalGainsTaxRate",
      "retirementWithdrawalTaxRate",
    ] as const;

    for (const field of numericFields) {
      if (!isFiniteNumber(assumptions[field])) {
        return { ok: false as const, error: `Scenario ${index + 1} has an invalid ${field}.` };
      }
    }

    if (!Array.isArray(assumptions.planningEvents)) {
      return { ok: false as const, error: `Scenario ${index + 1} planning events are invalid.` };
    }

    if (!Array.isArray(assumptions.recurringCashflows)) {
      return { ok: false as const, error: `Scenario ${index + 1} recurring cashflow items are invalid.` };
    }

    for (const [cashflowIndex, item] of assumptions.recurringCashflows.entries()) {
      if (
        !isRecord(item) ||
        !asString(item.title).trim() ||
        !isOneOf(item.type, cfoRecurringCashflowTypes) ||
        !isFiniteNumber(item.amount) ||
        !isOneOf(item.cadence, cfoRecurringCashflowCadences) ||
        !isFiniteNumber(item.startYear) ||
        (item.endYear !== null && item.endYear !== undefined && !isFiniteNumber(item.endYear)) ||
        !isFiniteNumber(item.annualGrowthRate) ||
        !isOneOf(item.taxTreatment, cfoRecurringCashflowTaxTreatments) ||
        !isOneOf(item.source, cfoRecurringCashflowSources)
      ) {
        return {
          ok: false as const,
          error: `Scenario ${index + 1} has an invalid recurring cashflow item at row ${cashflowIndex + 1}.`,
        };
      }
    }

    for (const [eventIndex, event] of assumptions.planningEvents.entries()) {
      if (
        !isRecord(event) ||
        !asString(event.title).trim() ||
        !isFiniteNumber(event.year) ||
        !isFiniteNumber(event.amount) ||
        !isOneOf(event.type, planningEventTypes) ||
        !isOneOf(event.category, planningEventCategories) ||
        !isOneOf(event.impactTarget, planningEventTargets) ||
        !isOneOf(event.recurrenceType, planningEventRecurrence)
      ) {
        return {
          ok: false as const,
          error: `Scenario ${index + 1} has an invalid planning event at row ${eventIndex + 1}.`,
        };
      }
    }

    if (
      !isRecord(assumptions.contributionStopPlan) ||
      !isRecord(assumptions.savingsIncreasePlan) ||
      !isRecord(assumptions.cryptoScenarioPlan) ||
      !isRecord(assumptions.housePurchasePlan) ||
      !isRecord(assumptions.retirementWithdrawalPlan)
    ) {
      return { ok: false as const, error: `Scenario ${index + 1} scenario tools are invalid.` };
    }

    if (!isOneOf(assumptions.debtPayoffStrategy, cfoDebtStrategies)) {
      return { ok: false as const, error: `Scenario ${index + 1} has an invalid debt payoff strategy.` };
    }

    if (!isOneOf(assumptions.contributionStopPlan.scope, cfoContributionScopes) || !isFiniteNumber(assumptions.contributionStopPlan.stopYear) || !isFiniteNumber(assumptions.contributionStopPlan.reductionPercent)) {
      return { ok: false as const, error: `Scenario ${index + 1} contribution stop settings are invalid.` };
    }

    if (!isFiniteNumber(assumptions.savingsIncreasePlan.startYear) || !isFiniteNumber(assumptions.savingsIncreasePlan.annualIncreaseRate) || !isFiniteNumber(assumptions.savingsIncreasePlan.capAmount)) {
      return { ok: false as const, error: `Scenario ${index + 1} savings increase settings are invalid.` };
    }

    if (!isOneOf(assumptions.cryptoScenarioPlan.mode, cfoCryptoModes) || !isFiniteNumber(assumptions.cryptoScenarioPlan.targetYear) || !isFiniteNumber(assumptions.cryptoScenarioPlan.targetValue) || !isFiniteNumber(assumptions.cryptoScenarioPlan.growthRateAfter)) {
      return { ok: false as const, error: `Scenario ${index + 1} crypto scenario settings are invalid.` };
    }

    if (
      !isFiniteNumber(assumptions.housePurchasePlan.purchaseYear) ||
      !isFiniteNumber(assumptions.housePurchasePlan.homePrice) ||
      !isFiniteNumber(assumptions.housePurchasePlan.downPaymentAmount) ||
      !isFiniteNumber(assumptions.housePurchasePlan.downPaymentPercent) ||
      !isFiniteNumber(assumptions.housePurchasePlan.closingCosts) ||
      !isFiniteNumber(assumptions.housePurchasePlan.mortgageRate) ||
      !isFiniteNumber(assumptions.housePurchasePlan.mortgageTermYears) ||
      !isFiniteNumber(assumptions.housePurchasePlan.annualPropertyTax) ||
      !isFiniteNumber(assumptions.housePurchasePlan.annualInsurance) ||
      !isFiniteNumber(assumptions.housePurchasePlan.annualMaintenance) ||
      !isFiniteNumber(assumptions.housePurchasePlan.annualHoa) ||
      !isFiniteNumber(assumptions.housePurchasePlan.replaceAnnualRent) ||
      !isFiniteNumber(assumptions.housePurchasePlan.homeAppreciationRate)
    ) {
      return { ok: false as const, error: `Scenario ${index + 1} house plan settings are invalid.` };
    }

    if (
      !isFiniteNumber(assumptions.retirementWithdrawalPlan.startYear) ||
      !isFiniteNumber(assumptions.retirementWithdrawalPlan.annualWithdrawalAmount) ||
      !isFiniteNumber(assumptions.retirementWithdrawalPlan.annualGrowthRate) ||
      !isFiniteNumber(assumptions.retirementWithdrawalPlan.taxRate) ||
      !isOneOf(assumptions.retirementWithdrawalPlan.strategy, cfoRetirementWithdrawalStrategies)
    ) {
      return { ok: false as const, error: `Scenario ${index + 1} retirement withdrawal settings are invalid.` };
    }
  }

  if (!body.scenarios.some((scenario) => isRecord(scenario) && scenario.id === body.activeScenarioId)) {
    return { ok: false as const, error: "The active CFO scenario could not be found." };
  }

  for (const [index, goal] of body.goals.entries()) {
    if (!isRecord(goal)) {
      return { ok: false as const, error: `Goal ${index + 1} is invalid.` };
    }

    if (!asString(goal.name).trim()) {
      return { ok: false as const, error: `Goal ${index + 1} needs a name.` };
    }

    if (!isFiniteNumber(goal.targetAmount)) {
      return { ok: false as const, error: `Goal ${index + 1} needs a valid target amount.` };
    }

    if (!isFiniteNumber(goal.targetYear)) {
      return { ok: false as const, error: `Goal ${index + 1} needs a valid target year.` };
    }

    if (goal.fundingSource !== undefined && !isOneOf(goal.fundingSource, goalFundingSources)) {
      return { ok: false as const, error: `Goal ${index + 1} has an invalid funding source.` };
    }

    if (goal.goalType !== undefined && !isOneOf(goal.goalType, goalTypes)) {
      return { ok: false as const, error: `Goal ${index + 1} has an invalid goal type.` };
    }
  }

  for (const [index, summary] of body.transactionSummaries.entries()) {
    if (!isRecord(summary)) {
      return { ok: false as const, error: `Transaction summary ${index + 1} is invalid.` };
    }

    if (summary.provider !== undefined && summary.provider !== "manual" && !isOneOf(summary.provider, cfoImportProviders)) {
      return { ok: false as const, error: `Transaction summary ${index + 1} has an invalid provider.` };
    }

    if (!isFiniteNumber(summary.inflow) || !isFiniteNumber(summary.outflow) || !isFiniteNumber(summary.net) || !isFiniteNumber(summary.transactionCount)) {
      return { ok: false as const, error: `Transaction summary ${index + 1} has invalid totals.` };
    }
  }

  for (const [index, plan] of body.contributionPlans.entries()) {
    if (!isRecord(plan)) {
      return { ok: false as const, error: `Contribution plan ${index + 1} is invalid.` };
    }

    if (!asString(plan.name).trim()) {
      return { ok: false as const, error: `Contribution plan ${index + 1} needs a name.` };
    }

    if (!isFiniteNumber(plan.amount)) {
      return { ok: false as const, error: `Contribution plan ${index + 1} needs a valid amount.` };
    }

    if (!isOneOf(plan.frequency, contributionPlanFrequencies)) {
      return { ok: false as const, error: `Contribution plan ${index + 1} has an invalid frequency.` };
    }

    if (!isOneOf(plan.contributionCategory, contributionPlanCategories)) {
      return { ok: false as const, error: `Contribution plan ${index + 1} has an invalid category.` };
    }
  }

  for (const [index, event] of body.householdFinanceEvents.entries()) {
    if (!isRecord(event)) {
      return { ok: false as const, error: `Household event ${index + 1} is invalid.` };
    }

    if (!asString(event.title).trim()) {
      return { ok: false as const, error: `Household event ${index + 1} needs a title.` };
    }

    if (!isFiniteNumber(event.eventYear)) {
      return { ok: false as const, error: `Household event ${index + 1} needs a valid year.` };
    }

    if (!isOneOf(event.eventType, householdFinanceEventTypes)) {
      return { ok: false as const, error: `Household event ${index + 1} has an invalid type.` };
    }

    if (!isOneOf(event.projectionImpactType, planningEventTargets)) {
      return { ok: false as const, error: `Household event ${index + 1} has an invalid projection impact.` };
    }

    if (!isOneOf(event.sourceType, householdFinanceEventSourceTypes)) {
      return { ok: false as const, error: `Household event ${index + 1} has an invalid source type.` };
    }
  }

  for (const [index, job] of body.syncJobs.entries()) {
    if (!isRecord(job)) {
      return { ok: false as const, error: `Sync job ${index + 1} is invalid.` };
    }

    if (!isOneOf(job.jobType, dataSyncJobTypes)) {
      return { ok: false as const, error: `Sync job ${index + 1} has an invalid job type.` };
    }

    if (job.provider !== "manual" && !isOneOf(job.provider, cfoImportProviders)) {
      return { ok: false as const, error: `Sync job ${index + 1} has an invalid provider.` };
    }

    if (!isOneOf(job.status, dataSyncJobStatuses)) {
      return { ok: false as const, error: `Sync job ${index + 1} has an invalid status.` };
    }

    if (!isFiniteNumber(job.itemCount)) {
      return { ok: false as const, error: `Sync job ${index + 1} needs a valid item count.` };
    }
  }

  const cashflowSnapshot = body.cashflowSnapshot;
  if (
    !isFiniteNumber(cashflowSnapshot.averageMonthlyInflow) ||
    !isFiniteNumber(cashflowSnapshot.averageMonthlyOutflow) ||
    !isFiniteNumber(cashflowSnapshot.averageMonthlyNet) ||
    !isFiniteNumber(cashflowSnapshot.latestMonthlyNet) ||
    !isFiniteNumber(cashflowSnapshot.coverageMonths)
  ) {
    return { ok: false as const, error: "Cashflow snapshot is invalid." };
  }

  return { ok: true as const, value: body as CFOData };
}
