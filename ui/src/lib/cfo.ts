import type {
  CFOAssumptions,
  CFOAccountMapping,
  CFOAccountSource,
  CFOCashflowSnapshot,
  CFOContributionSourceMapping,
  CFOData,
  CFOMonthlyPlanSummary,
  CFOProjectionRow,
  CFORecurringCashflowItem,
  CFOScenario,
  CFOSyncConnection,
  CFORetirementWithdrawalPlan,
  CFOTransactionCategorySummary,
  CFOTransactionSummary,
  ContributionStopPlan,
  CryptoScenarioPlan,
  FinancialAccount,
  FinancialAccountCategory,
  FinancialTransaction,
  FinancialTransactionSourceType,
  FinancialTransactionType,
  FinancialGoal,
  FinancialGoalFundingSource,
  FinancialPlanningEvent,
  FinancialPlanningEventCategory,
  FinancialPlanningEventImpactTarget,
  FinancialPlanningEventRecurrence,
  FinancialPlanningEventType,
  HousePurchasePlan,
  MortgagePlan,
  ContributionPlanEntry,
  ContributionPlanCategory,
  ContributionPlanFrequency,
  CategoryRollup,
  AllocationSnapshot,
  HouseholdFinanceEvent,
  HouseholdFinanceEventType,
  HouseholdFinanceEventSourceType,
  DataSourceMetadata,
  DataSourceSyncState,
  ReconciliationStatus,
  DataSyncJob,
  DataSyncJobStatus,
  DataSyncJobType,
  PlanningInsight,
  ScenarioDecisionComparison,
  SavingsGrowthPlan,
  CFOSnapshot,
  CFOImportProvider,
  ScenarioComparisonSummary,
  FinancialGoalType,
  TransactionSummary,
} from "@/lib/types";

function nowIso() {
  return new Date().toISOString();
}

function currentYear() {
  return new Date().getFullYear();
}

function createId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function asNumber(value: unknown, fallback = 0) {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function asString(value: unknown, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function asStringArray(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : [];
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(Math.max(value, minimum), maximum);
}

function clampRate(value: unknown, fallback: number, minimum = -0.25, maximum = 0.25) {
  return clamp(asNumber(value, fallback), minimum, maximum);
}

function nonNegativeNumber(value: unknown, fallback = 0) {
  return Math.max(0, asNumber(value, fallback));
}

function ensureUniqueIds<T extends { id: string }>(items: T[], createFallbackId: (item: T) => string) {
  const seen = new Set<string>();

  return items.map((item) => {
    const nextId = item.id && !seen.has(item.id) ? item.id : createFallbackId(item);
    seen.add(nextId);
    return {
      ...item,
      id: nextId,
    };
  });
}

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

const fundingSources: FinancialGoalFundingSource[] = [
  "liquid_assets",
  "invested_assets",
  "retirement_assets",
  "net_worth",
];

const goalTypes: FinancialGoalType[] = ["custom", "emergency_fund", "down_payment", "retirement", "debt_free"];
const importProviders: CFOImportProvider[] = ["ynab", "plaid", "csv"];
const eventTypes: FinancialPlanningEventType[] = [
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
const eventCategories: FinancialPlanningEventCategory[] = ["income", "expense", "housing", "debt", "investment", "crypto", "custom"];
const impactTargets: FinancialPlanningEventImpactTarget[] = ["cash", "invested", "retirement", "crypto", "debt", "home"];
const recurrenceTypes: FinancialPlanningEventRecurrence[] = ["once", "yearly"];
const recurringCashflowTypes: CFORecurringCashflowItem["type"][] = ["income", "expense"];
const recurringCashflowCadences: CFORecurringCashflowItem["cadence"][] = ["monthly", "quarterly", "yearly"];
const recurringCashflowTaxTreatments: CFORecurringCashflowItem["taxTreatment"][] = ["pretax", "aftertax"];
const recurringCashflowSources: CFORecurringCashflowItem["source"][] = ["manual", "ynab", "plaid", "csv", "ynab_rule", "plaid_stream", "csv_template"];
const contributionSourceTypes: CFOContributionSourceMapping["sourceType"][] = [
  "taxable_savings",
  "retirement_employee",
  "retirement_employer",
  "retirement_withdrawal",
];
const transactionTypes: FinancialTransactionType[] = ["income", "expense", "transfer", "adjustment"];
const transactionSourceTypes: FinancialTransactionSourceType[] = ["manual", "imported", "synced", "derived"];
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

const liabilityCategories = new Set<FinancialAccountCategory>(["credit_card", "loan", "mortgage"]);

type ScenarioPresetDefinition = {
  key: string;
  name: string;
  description: string;
  assumptions: Partial<CFOAssumptions>;
};

function baseAssumptionDefaults(): CFOAssumptions {
  return {
    annualGrossIncome: 220000,
    annualNetSavingsContribution: 30000,
    annualRetirementContribution: 15000,
    employerRetirementContribution: 12000,
    annualSpending: 140000,
    inflationRate: 0.025,
    salaryGrowthRate: 0.03,
    savingsGrowthRate: 0.03,
    investmentReturnRate: 0.07,
    retirementReturnRate: 0.07,
    cashReturnRate: 0.02,
    cryptoReturnRate: 0.1,
    debtInterestRateAssumption: 0.045,
    debtPayoffStrategy: "planned",
    annualDebtPaydown: 12000,
    targetFINumber: 3500000,
    targetRetirementAge: 55,
    projectionStartYear: currentYear(),
    projectionHorizonYears: 20,
    currentAge: 0,
    partnerAge: 0,
    householdRetirementTargetYear: currentYear() + 15,
    taxPlaceholderRate: 0.22,
    capitalGainsTaxRate: 0.15,
    retirementWithdrawalTaxRate: 0.18,
    recurringCashflows: [],
    retirementWithdrawalPlan: createDefaultRetirementWithdrawalPlan(),
    planningEvents: [],
    contributionStopPlan: createDefaultContributionStopPlan(),
    savingsIncreasePlan: createDefaultSavingsGrowthPlan(),
    cryptoScenarioPlan: createDefaultCryptoScenarioPlan(),
    housePurchasePlan: createDefaultHousePurchasePlan(),
  };
}

function createScenarioTemplate(
  id: string,
  name: string,
  description: string,
  assumptions: Partial<CFOAssumptions>,
): CFOScenario {
  return {
    id,
    name,
    description,
    assumptions: createDefaultAssumptions(assumptions),
    updatedAt: nowIso(),
  };
}

const scenarioPresetDefinitions = (): ScenarioPresetDefinition[] => [
  {
    key: "base_case",
    name: "Base Case",
    description: "Your main planning assumptions.",
    assumptions: {},
  },
  {
    key: "stop_contributions_7_years",
    name: "Stop Contributions in 7 Years",
    description: "Stop adding new money after year seven and see what compound growth can do on its own.",
    assumptions: {
      contributionStopPlan: {
        enabled: true,
        stopYear: currentYear() + 7,
        scope: "all",
        reductionPercent: 1,
      },
    },
  },
  {
    key: "savings_increase_3_percent",
    name: "Savings Increase 3% Per Year",
    description: "Raise taxable savings by 3% each year to see how faster savings changes the long-term path.",
    assumptions: {
      savingsIncreasePlan: {
        enabled: true,
        startYear: currentYear() + 1,
        annualIncreaseRate: 0.03,
        capAmount: 0,
      },
    },
  },
  {
    key: "bitcoin_upside_case",
    name: "Bitcoin Upside Case",
    description: "Model a strong upside move in crypto without relying on live pricing.",
    assumptions: {
      cryptoScenarioPlan: {
        enabled: true,
        targetYear: currentYear() + 4,
        mode: "step_up",
        targetValue: 400000,
        growthRateAfter: 0.15,
        accountIds: [],
        notes: "Manual upside case for crypto holdings.",
      },
    },
  },
  {
    key: "buy_house_2030",
    name: "Buy House in 2030",
    description: "See the tradeoff between upfront cash, mortgage drag, and long-term home equity growth.",
    assumptions: {
      housePurchasePlan: {
        enabled: true,
        purchaseYear: 2030,
        homePrice: 750000,
        downPaymentAmount: 150000,
        downPaymentPercent: 0.2,
        useDownPaymentPercent: true,
        closingCosts: 15000,
        mortgageRate: 0.065,
        mortgageTermYears: 30,
        annualPropertyTax: 9000,
        annualInsurance: 2500,
        annualMaintenance: 7500,
        annualHoa: 0,
        replaceAnnualRent: 24000,
        homeAppreciationRate: 0.03,
        notes: "",
      },
    },
  },
  {
    key: "conservative_market_return",
    name: "Conservative Market Return",
    description: "Lower market returns, a little more inflation pressure, and a slower path to FI.",
    assumptions: {
      investmentReturnRate: 0.05,
      retirementReturnRate: 0.05,
      inflationRate: 0.03,
      annualSpending: 145000,
      targetRetirementAge: 57,
    },
  },
  {
    key: "aggressive_savings_case",
    name: "Aggressive Savings Case",
    description: "Push annual savings harder to see what faster accumulation can do for timeline and flexibility.",
    assumptions: {
      annualNetSavingsContribution: 65000,
      annualRetirementContribution: 22000,
      employerRetirementContribution: 12000,
      savingsGrowthRate: 0.04,
      annualSpending: 132000,
    },
  },
];

export function getCFOScenarioPresetDefinitions() {
  return scenarioPresetDefinitions().map((preset) => ({
    key: preset.key,
    name: preset.name,
    description: preset.description,
  }));
}

export function createScenarioFromPreset(presetKey: string) {
  const preset = scenarioPresetDefinitions().find((item) => item.key === presetKey);
  const fallback = scenarioPresetDefinitions()[0];
  const resolved = preset || fallback;
  return createDefaultScenario(resolved.name, resolved.description, resolved.assumptions);
}

function createDefaultScenarios() {
  return scenarioPresetDefinitions().map((preset, index) =>
    createScenarioTemplate(
      index === 0 ? "scenario_base_case" : `scenario_${preset.key}`,
      preset.name,
      preset.description,
      preset.assumptions,
    ),
  );
}

export function createDefaultAccount(): FinancialAccount {
  return {
    id: createId("account"),
    name: "",
    accountType: "asset",
    owner: "Household",
    institution: "",
    balance: 0,
    category: "checking",
    interestRate: 0,
    notes: "",
    includeInNetWorth: true,
    source: "manual",
    syncState: "manual",
    lastBalanceSyncAt: "",
    lastTransactionSyncAt: "",
    updatedAt: nowIso(),
  };
}

function createDefaultSyncConnections(): CFOSyncConnection[] {
  return [
    {
      id: "cfo_sync_ynab",
      provider: "ynab",
      label: "YNAB",
      status: "coming_soon",
      syncMode: "read_only_sync",
      lastSyncAt: "",
      lastSuccessAt: "",
      notes: "Budget and account import boundary for read-only sync.",
    },
    {
      id: "cfo_sync_plaid",
      provider: "plaid",
      label: "Plaid",
      status: "coming_soon",
      syncMode: "read_only_sync",
      lastSyncAt: "",
      lastSuccessAt: "",
      notes: "Future account and transaction connectivity boundary.",
    },
    {
      id: "cfo_sync_csv",
      provider: "csv",
      label: "CSV import",
      status: "mock",
      syncMode: "manual_import",
      lastSyncAt: "",
      lastSuccessAt: "",
      notes: "Manual file-import boundary for statements and account exports.",
    },
  ];
}

export function createDefaultCashflowSnapshot(): CFOCashflowSnapshot {
  return {
    averageMonthlyInflow: 0,
    averageMonthlyOutflow: 0,
    averageMonthlyNet: 0,
    latestMonthlyNet: 0,
    coverageMonths: 0,
    updatedAt: nowIso(),
  };
}

export function createDefaultTransaction(): FinancialTransaction {
  return {
    id: createId("transaction"),
    date: new Date().toISOString().slice(0, 10),
    description: "",
    amount: 0,
    category: "Uncategorized",
    accountId: "",
    transactionType: "expense",
    sourceType: "manual",
    notes: "",
    tags: [],
  };
}

export function createDefaultContributionPlanEntry(): ContributionPlanEntry {
  return {
    id: createId("contribution_plan"),
    name: "",
    destinationType: "Brokerage",
    destinationAccountId: "",
    amount: 0,
    frequency: "monthly",
    contributionCategory: "taxable_brokerage",
    taxTreatment: "aftertax",
    employerContribution: false,
    startDate: new Date().toISOString().slice(0, 10),
    endDate: "",
    notes: "",
  };
}

export function createDefaultHouseholdFinanceEvent(): HouseholdFinanceEvent {
  return {
    id: createId("household_event"),
    title: "",
    eventType: "custom",
    eventYear: currentYear() + 1,
    eventDate: "",
    amount: 0,
    category: "Household",
    projectionImpactType: "cash",
    notes: "",
    enabled: true,
    scenarioId: "",
    sourceType: "manual",
  };
}

export function createDefaultDataSyncJob(provider: DataSyncJob["provider"] = "manual"): DataSyncJob {
  return {
    id: createId("sync_job"),
    jobType: provider === "csv" ? "csv_import" : provider === "manual" ? "validation" : "sync",
    provider,
    startedAt: nowIso(),
    completedAt: nowIso(),
    status: provider === "manual" ? "mock" : "mock",
    itemCount: 0,
    warnings: [],
    errors: [],
    notes: "",
  };
}

export function createDefaultPlanningEvent(overrides?: Partial<FinancialPlanningEvent>): FinancialPlanningEvent {
  return {
    id: createId("plan_event"),
    title: "",
    type: "custom",
    year: currentYear() + 1,
    amount: 0,
    recurrenceType: "once",
    category: "custom",
    impactTarget: "cash",
    notes: "",
    enabled: true,
    targetAccountIds: [],
    ...overrides,
  };
}

export function createDefaultOneTimeEvent() {
  return createDefaultPlanningEvent();
}

export function createDefaultContributionStopPlan(): ContributionStopPlan {
  return {
    enabled: false,
    stopYear: currentYear() + 7,
    scope: "all",
    reductionPercent: 1,
  };
}

export function createDefaultSavingsGrowthPlan(): SavingsGrowthPlan {
  return {
    enabled: false,
    startYear: currentYear() + 1,
    annualIncreaseRate: 0.03,
    capAmount: 0,
  };
}

export function createDefaultCryptoScenarioPlan(): CryptoScenarioPlan {
  return {
    enabled: false,
    targetYear: currentYear() + 3,
    mode: "step_up",
    targetValue: 250000,
    growthRateAfter: 0.15,
    accountIds: [],
    notes: "",
  };
}

export function createDefaultHousePurchasePlan(): HousePurchasePlan {
  return {
    enabled: false,
    purchaseYear: currentYear() + 5,
    homePrice: 750000,
    downPaymentAmount: 150000,
    downPaymentPercent: 0.2,
    useDownPaymentPercent: true,
    closingCosts: 15000,
    mortgageRate: 0.065,
    mortgageTermYears: 30,
    annualPropertyTax: 9000,
    annualInsurance: 2500,
    annualMaintenance: 7500,
    annualHoa: 0,
    replaceAnnualRent: 24000,
    homeAppreciationRate: 0.03,
    notes: "",
  };
}

export function createDefaultRecurringCashflowItem(
  type: CFORecurringCashflowItem["type"] = "expense",
): CFORecurringCashflowItem {
  return {
    id: createId("recurring_cashflow"),
    title: "",
    type,
    amount: 0,
    cadence: "monthly",
    category: type === "income" ? "Income" : "Household",
    startYear: currentYear(),
    endYear: null,
    annualGrowthRate: 0,
    taxTreatment: type === "income" ? "aftertax" : "aftertax",
    source: "manual",
    enabled: true,
    notes: "",
  };
}

export function createDefaultContributionSourceMapping(
  sourceType: CFOContributionSourceMapping["sourceType"] = "taxable_savings",
): CFOContributionSourceMapping {
  return {
    id: createId("contribution_mapping"),
    accountId: "",
    sourceType,
    allocationPercent: 1,
    enabled: true,
    notes: "",
  };
}

export function createDefaultRetirementWithdrawalPlan(): CFORetirementWithdrawalPlan {
  return {
    enabled: false,
    startYear: currentYear() + 20,
    annualWithdrawalAmount: 60000,
    annualGrowthRate: 0.02,
    inflationAdjusted: true,
    taxRate: 0.18,
    strategy: "retirement_first",
    notes: "",
  };
}

export function createDefaultAssumptions(overrides?: Partial<CFOAssumptions>): CFOAssumptions {
  return normalizeAssumptions({
    ...baseAssumptionDefaults(),
    ...overrides,
  });
}

export function createDefaultScenario(name: string, description: string, assumptions: Partial<CFOAssumptions>): CFOScenario {
  return {
    id: createId("scenario"),
    name,
    description,
    assumptions: createDefaultAssumptions(assumptions),
    updatedAt: nowIso(),
  };
}

function inferGoalType(name: string): FinancialGoalType {
  const normalized = name.trim().toLowerCase();
  if (normalized.includes("emergency")) {
    return "emergency_fund";
  }
  if (normalized.includes("down payment") || normalized.includes("house")) {
    return "down_payment";
  }
  if (normalized.includes("retirement") || normalized.includes("fi")) {
    return "retirement";
  }
  if (normalized.includes("debt")) {
    return "debt_free";
  }
  return "custom";
}

export function createDefaultGoal(
  name = "Retirement",
  fundingSource: FinancialGoalFundingSource = "net_worth",
  targetAmount = 3500000,
  goalType: FinancialGoalType = "retirement",
): FinancialGoal {
  return {
    id: createId("goal"),
    name,
    targetAmount,
    targetYear: currentYear() + 10,
    fundingSource,
    goalType,
    notes: "",
  };
}

export function createDefaultCFOData(): CFOData {
  const scenarios = createDefaultScenarios();
  return {
    accounts: [],
    accountMappings: [],
    contributionSourceMappings: [],
    syncConnections: createDefaultSyncConnections(),
    transactions: [],
    transactionSummaries: [],
    cashflowSnapshot: createDefaultCashflowSnapshot(),
    contributionPlans: [],
    householdFinanceEvents: [],
    syncJobs: [],
    activeScenarioId: scenarios[0].id,
    scenarios,
    goals: [],
    updatedAt: nowIso(),
  };
}

export function normalizeFinancialAccount(input: Partial<FinancialAccount>): FinancialAccount {
  const category = accountCategories.includes(input.category as FinancialAccountCategory)
    ? (input.category as FinancialAccountCategory)
    : "checking";
  const accountType = input.accountType === "liability" || liabilityCategories.has(category) ? "liability" : "asset";
  const fallbackBalance = accountType === "liability" ? Math.abs(asNumber(input.balance, 0)) : asNumber(input.balance, 0);
  const source = importProviders.includes(input.source as CFOImportProvider)
    ? (input.source as CFOImportProvider)
    : input.source === "manual"
      ? "manual"
      : "manual";
  const syncState =
    input.syncState === "mapped" ||
    input.syncState === "synced" ||
    input.syncState === "stale" ||
    input.syncState === "error" ||
    input.syncState === "manual"
      ? input.syncState
      : source === "manual"
        ? "manual"
        : "mapped";
  const dataSource = normalizeDataSourceMetadata(input.dataSource, source, syncState, input.externalRef);

  return {
    id: input.id || createId("account"),
    name: asString(input.name, "Untitled account").trim() || "Untitled account",
    accountType,
    owner: asString(input.owner, "Household"),
    institution: asString(input.institution),
    balance: fallbackBalance,
    category,
    interestRate: clampRate(input.interestRate, 0, 0, 1),
    notes: asString(input.notes),
    includeInNetWorth: input.includeInNetWorth ?? true,
    source,
    syncState,
    externalRef:
      input.externalRef &&
      typeof input.externalRef === "object" &&
      importProviders.includes((input.externalRef as { provider?: CFOImportProvider }).provider as CFOImportProvider)
        ? {
            provider: (input.externalRef as { provider: CFOImportProvider }).provider,
            connectionId: asString((input.externalRef as { connectionId?: string }).connectionId),
            externalAccountId: asString((input.externalRef as { externalAccountId?: string }).externalAccountId),
            externalAccountName: asString((input.externalRef as { externalAccountName?: string }).externalAccountName),
            externalAccountMask: asString((input.externalRef as { externalAccountMask?: string }).externalAccountMask),
          }
        : undefined,
    dataSource,
    lastBalanceSyncAt: asString(input.lastBalanceSyncAt),
    lastTransactionSyncAt: asString(input.lastTransactionSyncAt),
    updatedAt: asString(input.updatedAt, nowIso()),
  };
}

function normalizeDataSourceMetadata(
  input: Partial<DataSourceMetadata> | undefined,
  source: CFOAccountSource,
  syncState: FinancialAccount["syncState"],
  externalRef: FinancialAccount["externalRef"] | undefined,
): DataSourceMetadata {
  const sourceType =
    input?.sourceType === "csv" || input?.sourceType === "ynab" || input?.sourceType === "plaid" || input?.sourceType === "manual"
      ? input.sourceType
      : source === "manual"
        ? "manual"
        : source;
  const normalizedSyncState: DataSourceSyncState =
    dataSourceSyncStates.includes(input?.syncState as DataSourceSyncState)
      ? (input?.syncState as DataSourceSyncState)
      : syncState === "synced"
        ? "connected"
        : syncState === "stale"
          ? "stale"
          : syncState === "error"
            ? "error"
            : source === "manual"
              ? "never_synced"
              : "ready";
  const reconciliationStatus: ReconciliationStatus =
    reconciliationStatuses.includes(input?.reconciliationStatus as ReconciliationStatus)
      ? (input?.reconciliationStatus as ReconciliationStatus)
      : externalRef?.externalAccountId
        ? "matched"
        : source === "manual"
          ? "unmatched"
          : "suggested_match";

  return {
    sourceType,
    sourceProvider: source === "manual" ? "manual" : source,
    externalId: asString(input?.externalId, externalRef?.externalAccountId || ""),
    sourceOfTruth:
      input?.sourceOfTruth === "imported_snapshot" || input?.sourceOfTruth === "synced_data" || input?.sourceOfTruth === "manual"
        ? input.sourceOfTruth
        : source === "manual"
          ? "manual"
          : normalizedSyncState === "connected"
            ? "synced_data"
            : "imported_snapshot",
    editableLocally: input?.editableLocally ?? source === "manual",
    importedAt: asString(input?.importedAt),
    lastSyncedAt: asString(input?.lastSyncedAt),
    syncState: normalizedSyncState,
    reconciliationStatus,
    matchedEntityId: asString(input?.matchedEntityId),
  };
}

function normalizeAccountMapping(input: Partial<CFOAccountMapping>): CFOAccountMapping {
  const provider = importProviders.includes(input.provider as CFOImportProvider)
    ? (input.provider as CFOImportProvider)
    : "csv";
  const strategy =
    input.strategy === "link_existing" || input.strategy === "create_managed" || input.strategy === "ignore"
      ? input.strategy
      : "link_existing";
  const status =
    input.status === "mapped" || input.status === "unmapped" || input.status === "ignored"
      ? input.status
      : strategy === "ignore"
        ? "ignored"
        : input.targetAccountId
          ? "mapped"
          : "unmapped";

  return {
    id: input.id || createId("mapping"),
    provider,
    externalAccountId: asString(input.externalAccountId),
    externalAccountName: asString(input.externalAccountName),
    externalAccountMask: asString(input.externalAccountMask),
    targetAccountId: asString(input.targetAccountId),
    strategy,
    status,
    reconciliationStatus:
      reconciliationStatuses.includes(input.reconciliationStatus as ReconciliationStatus)
        ? (input.reconciliationStatus as ReconciliationStatus)
        : status === "mapped"
          ? "matched"
          : "unmatched",
    matchedEntityId: asString(input.matchedEntityId),
    lastSeenAt: asString(input.lastSeenAt),
    lastImportedAt: asString(input.lastImportedAt),
    notes: asString(input.notes),
  };
}

function normalizeSyncConnection(input: Partial<CFOSyncConnection>, defaults: CFOSyncConnection): CFOSyncConnection {
  return {
    id: input.id || defaults.id,
    provider: defaults.provider,
    label: asString(input.label, defaults.label),
    status:
      input.status === "connected" ||
      input.status === "not_connected" ||
      input.status === "mock" ||
      input.status === "coming_soon"
        ? input.status
        : defaults.status,
    syncMode: input.syncMode === "manual_import" || input.syncMode === "read_only_sync" ? input.syncMode : defaults.syncMode,
    lastSyncAt: asString(input.lastSyncAt),
    lastSuccessAt: asString(input.lastSuccessAt),
    notes: asString(input.notes, defaults.notes),
  };
}

function normalizeTransactionCategory(input: Partial<CFOTransactionCategorySummary>): CFOTransactionCategorySummary {
  const inflow = nonNegativeNumber(input.inflow, 0);
  const outflow = nonNegativeNumber(input.outflow, 0);

  return {
    category: asString(input.category, "Uncategorized"),
    inflow,
    outflow,
    net: asNumber(input.net, inflow - outflow),
    transactionCount: Math.max(0, Math.round(asNumber(input.transactionCount, 0))),
  };
}

function normalizeTransactionSummary(input: Partial<CFOTransactionSummary>): CFOTransactionSummary {
  const inflow = nonNegativeNumber(input.inflow, 0);
  const outflow = nonNegativeNumber(input.outflow, 0);
  const provider: CFOTransactionSummary["provider"] =
    input.provider === "manual"
      ? "manual"
      : importProviders.includes(input.provider as CFOImportProvider)
        ? (input.provider as CFOImportProvider)
        : "manual";

  return {
    id: input.id || createId("cashflow"),
    provider,
    accountId: asString(input.accountId),
    periodKey: asString(input.periodKey),
    periodStart: asString(input.periodStart),
    periodEnd: asString(input.periodEnd),
    inflow,
    outflow,
    net: asNumber(input.net, inflow - outflow),
    transactionCount: Math.max(0, Math.round(asNumber(input.transactionCount, 0))),
    categories: Array.isArray(input.categories) ? input.categories.map(normalizeTransactionCategory) : [],
    updatedAt: asString(input.updatedAt, nowIso()),
  };
}

export function buildCashflowSnapshot(transactionSummaries: CFOTransactionSummary[]): CFOCashflowSnapshot {
  if (transactionSummaries.length === 0) {
    return createDefaultCashflowSnapshot();
  }

  const coverageMonths = transactionSummaries.length;
  const totals = transactionSummaries.reduce(
    (accumulator, summary) => {
      accumulator.inflow += summary.inflow;
      accumulator.outflow += summary.outflow;
      return accumulator;
    },
    { inflow: 0, outflow: 0 },
  );
  const sorted = [...transactionSummaries].sort((left, right) => left.periodKey.localeCompare(right.periodKey));
  const latest = sorted[sorted.length - 1];

  return {
    averageMonthlyInflow: totals.inflow / coverageMonths,
    averageMonthlyOutflow: totals.outflow / coverageMonths,
    averageMonthlyNet: (totals.inflow - totals.outflow) / coverageMonths,
    latestMonthlyNet: latest.net,
    coverageMonths,
    updatedAt: latest.updatedAt || nowIso(),
  };
}

function buildCashflowSnapshotFromTransactionRollups(transactionSummaries: TransactionSummary[]): CFOCashflowSnapshot {
  if (transactionSummaries.length === 0) {
    return createDefaultCashflowSnapshot();
  }

  const coverageMonths = transactionSummaries.length;
  const totals = transactionSummaries.reduce(
    (accumulator, summary) => {
      accumulator.inflow += summary.inflow;
      accumulator.outflow += summary.outflow;
      return accumulator;
    },
    { inflow: 0, outflow: 0 },
  );
  const latest = [...transactionSummaries].sort((left, right) => left.periodKey.localeCompare(right.periodKey))[transactionSummaries.length - 1];

  return {
    averageMonthlyInflow: totals.inflow / coverageMonths,
    averageMonthlyOutflow: totals.outflow / coverageMonths,
    averageMonthlyNet: (totals.inflow - totals.outflow) / coverageMonths,
    latestMonthlyNet: latest.net,
    coverageMonths,
    updatedAt: nowIso(),
  };
}

function normalizeCashflowSnapshot(
  input: Partial<CFOCashflowSnapshot> | undefined,
  transactionSummaries: CFOTransactionSummary[],
): CFOCashflowSnapshot {
  const fallback = buildCashflowSnapshot(transactionSummaries);

  return {
    averageMonthlyInflow: nonNegativeNumber(input?.averageMonthlyInflow, fallback.averageMonthlyInflow),
    averageMonthlyOutflow: nonNegativeNumber(input?.averageMonthlyOutflow, fallback.averageMonthlyOutflow),
    averageMonthlyNet: asNumber(input?.averageMonthlyNet, fallback.averageMonthlyNet),
    latestMonthlyNet: asNumber(input?.latestMonthlyNet, fallback.latestMonthlyNet),
    coverageMonths: Math.max(0, Math.round(asNumber(input?.coverageMonths, fallback.coverageMonths))),
    updatedAt: asString(input?.updatedAt, fallback.updatedAt),
  };
}

function normalizePlanningEvent(input: Partial<FinancialPlanningEvent>): FinancialPlanningEvent {
  return {
    id: input.id || createId("plan_event"),
    title: asString(input.title, "Planning event").trim() || "Planning event",
    type: eventTypes.includes(input.type as FinancialPlanningEventType) ? (input.type as FinancialPlanningEventType) : "custom",
    year: clamp(Math.round(asNumber(input.year, currentYear() + 1)), currentYear(), currentYear() + 80),
    amount: asNumber(input.amount, 0),
    recurrenceType: recurrenceTypes.includes(input.recurrenceType as FinancialPlanningEventRecurrence)
      ? (input.recurrenceType as FinancialPlanningEventRecurrence)
      : "once",
    category: eventCategories.includes(input.category as FinancialPlanningEventCategory)
      ? (input.category as FinancialPlanningEventCategory)
      : "custom",
    impactTarget: impactTargets.includes(input.impactTarget as FinancialPlanningEventImpactTarget)
      ? (input.impactTarget as FinancialPlanningEventImpactTarget)
      : "cash",
    notes: asString(input.notes),
    enabled: input.enabled ?? true,
    targetAccountIds: asStringArray(input.targetAccountIds),
    scenarioId: asString(input.scenarioId) || undefined,
  };
}

export function normalizeOneTimeEvent(input: Partial<FinancialPlanningEvent>) {
  return normalizePlanningEvent(input);
}

function normalizeContributionStopPlan(input?: Partial<ContributionStopPlan>): ContributionStopPlan {
  const defaults = createDefaultContributionStopPlan();
  return {
    enabled: input?.enabled ?? defaults.enabled,
    stopYear: clamp(Math.round(asNumber(input?.stopYear, defaults.stopYear)), currentYear(), currentYear() + 80),
    scope: input?.scope === "taxable" || input?.scope === "retirement" || input?.scope === "all" ? input.scope : defaults.scope,
    reductionPercent: clamp(asNumber(input?.reductionPercent, defaults.reductionPercent), 0, 1),
  };
}

function normalizeSavingsGrowthPlan(input?: Partial<SavingsGrowthPlan>): SavingsGrowthPlan {
  const defaults = createDefaultSavingsGrowthPlan();
  return {
    enabled: input?.enabled ?? defaults.enabled,
    startYear: clamp(Math.round(asNumber(input?.startYear, defaults.startYear)), currentYear(), currentYear() + 80),
    annualIncreaseRate: clampRate(input?.annualIncreaseRate, defaults.annualIncreaseRate, 0, 0.25),
    capAmount: nonNegativeNumber(input?.capAmount, defaults.capAmount),
  };
}

function normalizeCryptoScenarioPlan(input?: Partial<CryptoScenarioPlan>): CryptoScenarioPlan {
  const defaults = createDefaultCryptoScenarioPlan();
  return {
    enabled: input?.enabled ?? defaults.enabled,
    targetYear: clamp(Math.round(asNumber(input?.targetYear, defaults.targetYear)), currentYear(), currentYear() + 80),
    mode:
      input?.mode === "account_override" || input?.mode === "higher_growth" || input?.mode === "step_up"
        ? input.mode
        : defaults.mode,
    targetValue: nonNegativeNumber(input?.targetValue, defaults.targetValue),
    growthRateAfter: clampRate(input?.growthRateAfter, defaults.growthRateAfter, -0.75, 1.5),
    accountIds: asStringArray(input?.accountIds),
    notes: asString(input?.notes),
  };
}

function normalizeHousePurchasePlan(input?: Partial<HousePurchasePlan>): HousePurchasePlan {
  const defaults = createDefaultHousePurchasePlan();
  return {
    enabled: input?.enabled ?? defaults.enabled,
    purchaseYear: clamp(Math.round(asNumber(input?.purchaseYear, defaults.purchaseYear)), currentYear(), currentYear() + 80),
    homePrice: nonNegativeNumber(input?.homePrice, defaults.homePrice),
    downPaymentAmount: nonNegativeNumber(input?.downPaymentAmount, defaults.downPaymentAmount),
    downPaymentPercent: clamp(asNumber(input?.downPaymentPercent, defaults.downPaymentPercent), 0, 1),
    useDownPaymentPercent: input?.useDownPaymentPercent ?? defaults.useDownPaymentPercent,
    closingCosts: nonNegativeNumber(input?.closingCosts, defaults.closingCosts),
    mortgageRate: clampRate(input?.mortgageRate, defaults.mortgageRate, 0, 0.25),
    mortgageTermYears: clamp(Math.round(asNumber(input?.mortgageTermYears, defaults.mortgageTermYears)), 5, 40),
    annualPropertyTax: nonNegativeNumber(input?.annualPropertyTax, defaults.annualPropertyTax),
    annualInsurance: nonNegativeNumber(input?.annualInsurance, defaults.annualInsurance),
    annualMaintenance: nonNegativeNumber(input?.annualMaintenance, defaults.annualMaintenance),
    annualHoa: nonNegativeNumber(input?.annualHoa, defaults.annualHoa),
    replaceAnnualRent: nonNegativeNumber(input?.replaceAnnualRent, defaults.replaceAnnualRent),
    homeAppreciationRate: clampRate(input?.homeAppreciationRate, defaults.homeAppreciationRate, -0.1, 0.15),
    notes: asString(input?.notes),
  };
}

function normalizeRecurringCashflowItem(input?: Partial<CFORecurringCashflowItem>): CFORecurringCashflowItem {
  const defaults = createDefaultRecurringCashflowItem(input?.type === "income" ? "income" : "expense");
  return {
    id: input?.id || createId("recurring_cashflow"),
    title: asString(input?.title, defaults.title).trim() || (input?.type === "income" ? "Income item" : "Expense item"),
    type: recurringCashflowTypes.includes(input?.type as CFORecurringCashflowItem["type"])
      ? (input?.type as CFORecurringCashflowItem["type"])
      : defaults.type,
    amount: nonNegativeNumber(input?.amount, defaults.amount),
    cadence: recurringCashflowCadences.includes(input?.cadence as CFORecurringCashflowItem["cadence"])
      ? (input?.cadence as CFORecurringCashflowItem["cadence"])
      : defaults.cadence,
    category: asString(input?.category, defaults.category),
    startYear: clamp(Math.round(asNumber(input?.startYear, defaults.startYear)), currentYear(), currentYear() + 80),
    endYear:
      input?.endYear === null || input?.endYear === undefined
        ? null
        : clamp(Math.round(asNumber(input.endYear, defaults.startYear + 10)), currentYear(), currentYear() + 80),
    annualGrowthRate: clampRate(input?.annualGrowthRate, defaults.annualGrowthRate, -0.25, 0.25),
    taxTreatment: recurringCashflowTaxTreatments.includes(input?.taxTreatment as CFORecurringCashflowItem["taxTreatment"])
      ? (input?.taxTreatment as CFORecurringCashflowItem["taxTreatment"])
      : defaults.taxTreatment,
    source: recurringCashflowSources.includes(input?.source as CFORecurringCashflowItem["source"])
      ? (input?.source as CFORecurringCashflowItem["source"])
      : defaults.source,
    enabled: input?.enabled ?? defaults.enabled,
    notes: asString(input?.notes),
  };
}

function normalizeRetirementWithdrawalPlan(input?: Partial<CFORetirementWithdrawalPlan>): CFORetirementWithdrawalPlan {
  const defaults = createDefaultRetirementWithdrawalPlan();
  return {
    enabled: input?.enabled ?? defaults.enabled,
    startYear: clamp(Math.round(asNumber(input?.startYear, defaults.startYear)), currentYear(), currentYear() + 80),
    annualWithdrawalAmount: nonNegativeNumber(input?.annualWithdrawalAmount, defaults.annualWithdrawalAmount),
    annualGrowthRate: clampRate(input?.annualGrowthRate, defaults.annualGrowthRate, -0.1, 0.2),
    inflationAdjusted: input?.inflationAdjusted ?? defaults.inflationAdjusted,
    taxRate: clampRate(input?.taxRate, defaults.taxRate, 0, 0.6),
    strategy:
      input?.strategy === "pro_rata" || input?.strategy === "retirement_first" ? input.strategy : defaults.strategy,
    notes: asString(input?.notes),
  };
}

function normalizeContributionSourceMapping(input?: Partial<CFOContributionSourceMapping>): CFOContributionSourceMapping {
  return {
    id: input?.id || createId("contribution_mapping"),
    accountId: asString(input?.accountId),
    sourceType: contributionSourceTypes.includes(input?.sourceType as CFOContributionSourceMapping["sourceType"])
      ? (input?.sourceType as CFOContributionSourceMapping["sourceType"])
      : "taxable_savings",
    allocationPercent: clamp(asNumber(input?.allocationPercent, 1), 0, 1),
    enabled: input?.enabled ?? true,
    notes: asString(input?.notes),
  };
}

function normalizeTransaction(input?: Partial<FinancialTransaction>): FinancialTransaction {
  return {
    id: input?.id || createId("transaction"),
    date: asString(input?.date, new Date().toISOString().slice(0, 10)),
    description: asString(input?.description, "Transaction").trim() || "Transaction",
    amount: Math.abs(asNumber(input?.amount, 0)),
    category: asString(input?.category, "Uncategorized").trim() || "Uncategorized",
    accountId: asString(input?.accountId) || undefined,
    transactionType: transactionTypes.includes(input?.transactionType as FinancialTransactionType)
      ? (input?.transactionType as FinancialTransactionType)
      : "expense",
    sourceType: transactionSourceTypes.includes(input?.sourceType as FinancialTransactionSourceType)
      ? (input?.sourceType as FinancialTransactionSourceType)
      : "manual",
    notes: asString(input?.notes),
    tags: asStringArray(input?.tags),
  };
}

function normalizeContributionPlanEntry(input?: Partial<ContributionPlanEntry>): ContributionPlanEntry {
  const defaults = createDefaultContributionPlanEntry();
  return {
    id: input?.id || createId("contribution_plan"),
    name: asString(input?.name, defaults.name).trim() || "Contribution plan",
    destinationType: asString(input?.destinationType, defaults.destinationType).trim() || defaults.destinationType,
    destinationAccountId: asString(input?.destinationAccountId) || undefined,
    amount: nonNegativeNumber(input?.amount, defaults.amount),
    frequency: contributionPlanFrequencies.includes(input?.frequency as ContributionPlanFrequency)
      ? (input?.frequency as ContributionPlanFrequency)
      : defaults.frequency,
    contributionCategory: contributionPlanCategories.includes(input?.contributionCategory as ContributionPlanCategory)
      ? (input?.contributionCategory as ContributionPlanCategory)
      : defaults.contributionCategory,
    taxTreatment: input?.taxTreatment === "pretax" || input?.taxTreatment === "aftertax" ? input.taxTreatment : defaults.taxTreatment,
    employerContribution: input?.employerContribution ?? defaults.employerContribution,
    startDate: asString(input?.startDate, defaults.startDate),
    endDate: asString(input?.endDate),
    notes: asString(input?.notes),
  };
}

function normalizeHouseholdFinanceEvent(input?: Partial<HouseholdFinanceEvent>): HouseholdFinanceEvent {
  const defaults = createDefaultHouseholdFinanceEvent();
  return {
    id: input?.id || createId("household_event"),
    title: asString(input?.title, defaults.title).trim() || "Household event",
    eventType: householdFinanceEventTypes.includes(input?.eventType as HouseholdFinanceEventType)
      ? (input?.eventType as HouseholdFinanceEventType)
      : defaults.eventType,
    eventYear: clamp(Math.round(asNumber(input?.eventYear, defaults.eventYear)), currentYear(), currentYear() + 80),
    eventDate: asString(input?.eventDate),
    amount: input?.amount === undefined ? undefined : asNumber(input.amount, 0),
    category: asString(input?.category, defaults.category).trim() || defaults.category,
    projectionImpactType: impactTargets.includes(input?.projectionImpactType as FinancialPlanningEventImpactTarget)
      ? (input?.projectionImpactType as FinancialPlanningEventImpactTarget)
      : defaults.projectionImpactType,
    notes: asString(input?.notes),
    enabled: input?.enabled ?? defaults.enabled,
    scenarioId: asString(input?.scenarioId) || undefined,
    sourceType: householdFinanceEventSourceTypes.includes(input?.sourceType as HouseholdFinanceEventSourceType)
      ? (input?.sourceType as HouseholdFinanceEventSourceType)
      : defaults.sourceType,
  };
}

function normalizeDataSyncJob(input?: Partial<DataSyncJob>): DataSyncJob {
  const defaults = createDefaultDataSyncJob(input?.provider === "ynab" || input?.provider === "plaid" || input?.provider === "csv" ? input.provider : "manual");
  return {
    id: input?.id || createId("sync_job"),
    jobType: dataSyncJobTypes.includes(input?.jobType as DataSyncJobType)
      ? (input?.jobType as DataSyncJobType)
      : defaults.jobType,
    provider:
      input?.provider === "manual" || importProviders.includes(input?.provider as CFOImportProvider)
        ? (input?.provider as DataSyncJob["provider"])
        : defaults.provider,
    startedAt: asString(input?.startedAt, defaults.startedAt),
    completedAt: asString(input?.completedAt, defaults.completedAt),
    status: dataSyncJobStatuses.includes(input?.status as DataSyncJobStatus)
      ? (input?.status as DataSyncJobStatus)
      : defaults.status,
    itemCount: Math.max(0, Math.round(asNumber(input?.itemCount, defaults.itemCount))),
    warnings: asStringArray(input?.warnings),
    errors: asStringArray(input?.errors),
    notes: asString(input?.notes),
  };
}

function resolveLegacyNumber(
  input: Partial<CFOAssumptions> | undefined,
  legacyKey: string,
  fallback: number,
) {
  if (!input) {
    return fallback;
  }

  const legacy = input as Record<string, unknown>;
  return asNumber(legacy[legacyKey], fallback);
}

export function normalizeAssumptions(input?: Partial<CFOAssumptions>): CFOAssumptions {
  const defaults = baseAssumptionDefaults();
  const legacy = (input || {}) as Record<string, unknown>;
  const legacyEvents = Array.isArray(legacy.oneTimeEvents)
    ? legacy.oneTimeEvents.map((event) =>
        normalizePlanningEvent({
          ...(typeof event === "object" && event !== null ? event : {}),
          title: asString((event as { label?: string })?.label, "Planning event"),
          type: "custom",
          category: "custom",
          impactTarget: "cash",
          recurrenceType: "once",
          enabled: true,
        }),
      )
    : [];

  return {
    annualGrossIncome: nonNegativeNumber(input?.annualGrossIncome, resolveLegacyNumber(input, "annualIncome", defaults.annualGrossIncome)),
    annualNetSavingsContribution: nonNegativeNumber(
      input?.annualNetSavingsContribution,
      resolveLegacyNumber(input, "annualSavingsContribution", defaults.annualNetSavingsContribution),
    ),
    annualRetirementContribution: nonNegativeNumber(input?.annualRetirementContribution, defaults.annualRetirementContribution),
    employerRetirementContribution: nonNegativeNumber(
      input?.employerRetirementContribution,
      defaults.employerRetirementContribution,
    ),
    annualSpending: nonNegativeNumber(input?.annualSpending, defaults.annualSpending),
    inflationRate: clampRate(input?.inflationRate, defaults.inflationRate, -0.05, 0.15),
    salaryGrowthRate: clampRate(input?.salaryGrowthRate, defaults.salaryGrowthRate, -0.1, 0.2),
    savingsGrowthRate: clampRate(input?.savingsGrowthRate, defaults.savingsGrowthRate, -0.1, 0.2),
    investmentReturnRate: clampRate(input?.investmentReturnRate, defaults.investmentReturnRate, -0.25, 0.25),
    retirementReturnRate: clampRate(input?.retirementReturnRate, defaults.retirementReturnRate, -0.25, 0.25),
    cashReturnRate: clampRate(input?.cashReturnRate, defaults.cashReturnRate, -0.05, 0.12),
    cryptoReturnRate: clampRate(input?.cryptoReturnRate, defaults.cryptoReturnRate, -0.8, 1.5),
    debtInterestRateAssumption: clampRate(
      input?.debtInterestRateAssumption,
      resolveLegacyNumber(input, "debtInterestRateOverride", defaults.debtInterestRateAssumption),
      0,
      1,
    ),
    debtPayoffStrategy:
      input?.debtPayoffStrategy === "minimum" || input?.debtPayoffStrategy === "aggressive" || input?.debtPayoffStrategy === "planned"
        ? input.debtPayoffStrategy
        : defaults.debtPayoffStrategy,
    annualDebtPaydown: nonNegativeNumber(input?.annualDebtPaydown, defaults.annualDebtPaydown),
    targetFINumber: nonNegativeNumber(input?.targetFINumber, resolveLegacyNumber(input, "retirementTargetNumber", defaults.targetFINumber)),
    targetRetirementAge: clamp(
      Math.round(asNumber(input?.targetRetirementAge, defaults.targetRetirementAge)),
      18,
      90,
    ),
    projectionStartYear: clamp(
      Math.round(asNumber(input?.projectionStartYear, currentYear())),
      currentYear(),
      currentYear() + 5,
    ),
    projectionHorizonYears: clamp(
      Math.round(asNumber(input?.projectionHorizonYears, resolveLegacyNumber(input, "projectionYears", defaults.projectionHorizonYears))),
      10,
      30,
    ),
    currentAge: clamp(Math.round(asNumber(input?.currentAge, defaults.currentAge)), 0, 100),
    partnerAge: clamp(Math.round(asNumber(input?.partnerAge, defaults.partnerAge)), 0, 100),
    householdRetirementTargetYear: clamp(
      Math.round(asNumber(input?.householdRetirementTargetYear, resolveLegacyNumber(input, "targetRetirementYear", defaults.householdRetirementTargetYear))),
      currentYear(),
      currentYear() + 80,
    ),
    taxPlaceholderRate: clampRate(input?.taxPlaceholderRate, defaults.taxPlaceholderRate, 0, 0.6),
    capitalGainsTaxRate: clampRate(input?.capitalGainsTaxRate, defaults.capitalGainsTaxRate, 0, 0.45),
    retirementWithdrawalTaxRate: clampRate(
      input?.retirementWithdrawalTaxRate,
      defaults.retirementWithdrawalTaxRate,
      0,
      0.45,
    ),
    recurringCashflows: ensureUniqueIds(
      Array.isArray(input?.recurringCashflows)
        ? input.recurringCashflows.map(normalizeRecurringCashflowItem).sort((left, right) => left.startYear - right.startYear)
        : defaults.recurringCashflows,
      () => createId("recurring_cashflow"),
    ),
    retirementWithdrawalPlan: normalizeRetirementWithdrawalPlan(input?.retirementWithdrawalPlan),
    planningEvents: ensureUniqueIds(
      (Array.isArray(input?.planningEvents) ? input.planningEvents.map(normalizePlanningEvent) : legacyEvents).sort(
        (left, right) => left.year - right.year,
      ),
      () => createId("plan_event"),
    ),
    contributionStopPlan: normalizeContributionStopPlan(input?.contributionStopPlan),
    savingsIncreasePlan: normalizeSavingsGrowthPlan(input?.savingsIncreasePlan),
    cryptoScenarioPlan: normalizeCryptoScenarioPlan(input?.cryptoScenarioPlan),
    housePurchasePlan: normalizeHousePurchasePlan(input?.housePurchasePlan),
  };
}

export function normalizeScenario(input: Partial<CFOScenario>): CFOScenario {
  return {
    id: input.id || createId("scenario"),
    name: asString(input.name, "Scenario").trim() || "Scenario",
    description: asString(input.description),
    assumptions: normalizeAssumptions(input.assumptions),
    updatedAt: asString(input.updatedAt, nowIso()),
  };
}

export function normalizeGoal(input: Partial<FinancialGoal>): FinancialGoal {
  const fundingSource = fundingSources.includes(input.fundingSource as FinancialGoalFundingSource)
    ? (input.fundingSource as FinancialGoalFundingSource)
    : "net_worth";
  const inferredGoalType = goalTypes.includes(input.goalType as FinancialGoalType)
    ? (input.goalType as FinancialGoalType)
    : inferGoalType(asString(input.name, ""));

  return {
    id: input.id || createId("goal"),
    name: asString(input.name, "Financial goal").trim() || "Financial goal",
    targetAmount: asNumber(input.targetAmount, 0),
    targetYear: Math.round(asNumber(input.targetYear, currentYear() + 5)),
    fundingSource,
    goalType: inferredGoalType,
    notes: asString(input.notes),
  };
}

export function normalizeCFOData(input?: Partial<CFOData>): CFOData {
  const defaults = createDefaultCFOData();
  const transactions = Array.isArray(input?.transactions)
    ? ensureUniqueIds(input.transactions.map(normalizeTransaction), () => createId("transaction"))
    : defaults.transactions;
  const transactionSummaries = Array.isArray(input?.transactionSummaries)
    ? ensureUniqueIds(input.transactionSummaries.map(normalizeTransactionSummary), () => createId("cashflow"))
    : defaults.transactionSummaries;
  const syncConnectionDefaults = createDefaultSyncConnections();
  const syncConnections = syncConnectionDefaults.map((connection) => {
    const existing = Array.isArray(input?.syncConnections)
      ? input.syncConnections.find((item) => item.provider === connection.provider)
      : undefined;
    return normalizeSyncConnection(existing || {}, connection);
  });
  const scenarios =
    Array.isArray(input?.scenarios) && input.scenarios.length > 0
      ? ensureUniqueIds(input.scenarios.map(normalizeScenario), () => createId("scenario"))
      : defaults.scenarios;
  const activeScenarioId = scenarios.find((scenario) => scenario.id === input?.activeScenarioId)?.id || scenarios[0].id;

  return {
    accounts: Array.isArray(input?.accounts)
      ? ensureUniqueIds(input.accounts.map(normalizeFinancialAccount), () => createId("account"))
      : defaults.accounts,
    accountMappings: Array.isArray(input?.accountMappings)
      ? ensureUniqueIds(input.accountMappings.map(normalizeAccountMapping), () => createId("mapping"))
      : defaults.accountMappings,
    contributionSourceMappings: Array.isArray(input?.contributionSourceMappings)
      ? ensureUniqueIds(input.contributionSourceMappings.map(normalizeContributionSourceMapping), () =>
          createId("contribution_mapping"),
        )
      : defaults.contributionSourceMappings,
    syncConnections,
    transactions,
    transactionSummaries,
    cashflowSnapshot: normalizeCashflowSnapshot(input?.cashflowSnapshot, transactionSummaries),
    contributionPlans: Array.isArray(input?.contributionPlans)
      ? ensureUniqueIds(input.contributionPlans.map(normalizeContributionPlanEntry), () => createId("contribution_plan"))
      : defaults.contributionPlans,
    householdFinanceEvents: Array.isArray(input?.householdFinanceEvents)
      ? ensureUniqueIds(input.householdFinanceEvents.map(normalizeHouseholdFinanceEvent), () => createId("household_event"))
      : defaults.householdFinanceEvents,
    syncJobs: Array.isArray(input?.syncJobs)
      ? ensureUniqueIds(input.syncJobs.map(normalizeDataSyncJob), () => createId("sync_job"))
      : defaults.syncJobs,
    activeScenarioId,
    scenarios,
    goals: Array.isArray(input?.goals)
      ? ensureUniqueIds(input.goals.map(normalizeGoal), () => createId("goal"))
      : defaults.goals,
    updatedAt: asString(input?.updatedAt, nowIso()),
  };
}

function getIncludedAccounts(accounts: FinancialAccount[]) {
  return accounts.filter((account) => account.includeInNetWorth);
}

function isHomeLikeAccount(account: FinancialAccount) {
  const name = account.name.toLowerCase();
  return name.includes("home") || name.includes("house") || name.includes("property") || name.includes("real estate");
}

function bucketIncludedAccounts(accounts: FinancialAccount[]) {
  let cashSafeAssets = 0;
  let investedAssets = 0;
  let retirementAssets = 0;
  let cryptoAssets = 0;
  let otherAssets = 0;
  let debtBalance = 0;

  for (const account of accounts) {
    if (account.accountType === "liability") {
      debtBalance += Math.abs(account.balance);
      continue;
    }

    if (account.category === "checking" || account.category === "savings") {
      cashSafeAssets += account.balance;
      continue;
    }

    if (account.category === "brokerage") {
      investedAssets += account.balance;
      continue;
    }

    if (account.category === "retirement") {
      retirementAssets += account.balance;
      continue;
    }

    if (account.category === "crypto") {
      cryptoAssets += account.balance;
      continue;
    }

    if (account.category === "other" && isHomeLikeAccount(account)) {
      otherAssets += account.balance;
      continue;
    }

    otherAssets += account.balance;
  }

  return {
    cashSafeAssets,
    investedAssets,
    retirementAssets,
    cryptoAssets,
    otherAssets,
    debtBalance,
  };
}

function getWeightedDebtRate(accounts: FinancialAccount[], fallbackRate: number) {
  const liabilities = accounts.filter((account) => account.accountType === "liability");
  const totalBalance = liabilities.reduce((sum, account) => sum + Math.abs(account.balance), 0);

  if (totalBalance <= 0) {
    return fallbackRate;
  }

  return liabilities.reduce((sum, account) => sum + Math.abs(account.balance) * (account.interestRate || fallbackRate), 0) / totalBalance;
}

function getAfterTaxIncome(grossIncome: number, taxRate: number) {
  return grossIncome * (1 - clamp(taxRate, 0, 0.6));
}

function getDebtPaydownMultiplier(strategy: CFOAssumptions["debtPayoffStrategy"]) {
  if (strategy === "minimum") {
    return 0.5;
  }

  if (strategy === "aggressive") {
    return 1.4;
  }

  return 1;
}

function getContributionReductionFactor(plan: ContributionStopPlan, year: number, scope: "taxable" | "retirement") {
  if (!plan.enabled || year < plan.stopYear) {
    return 1;
  }

  if (plan.scope !== "all" && plan.scope !== scope) {
    return 1;
  }

  return 1 - plan.reductionPercent;
}

function getTaxableContributionForYear(assumptions: CFOAssumptions, year: number) {
  const baseGrowthYears = year - assumptions.projectionStartYear;
  let contribution = assumptions.annualNetSavingsContribution * Math.pow(1 + assumptions.savingsGrowthRate, Math.max(0, baseGrowthYears));

  if (assumptions.savingsIncreasePlan.enabled && year >= assumptions.savingsIncreasePlan.startYear) {
    const planYears = year - assumptions.savingsIncreasePlan.startYear + 1;
    contribution *= Math.pow(1 + assumptions.savingsIncreasePlan.annualIncreaseRate, Math.max(0, planYears));
    if (assumptions.savingsIncreasePlan.capAmount > 0) {
      contribution = Math.min(contribution, assumptions.savingsIncreasePlan.capAmount);
    }
  }

  contribution *= getContributionReductionFactor(assumptions.contributionStopPlan, year, "taxable");
  return Math.max(0, contribution);
}

function getRetirementContributionForYear(assumptions: CFOAssumptions, year: number) {
  const baseGrowthYears = year - assumptions.projectionStartYear;
  const contribution = assumptions.annualRetirementContribution * Math.pow(1 + assumptions.salaryGrowthRate, Math.max(0, baseGrowthYears));
  return Math.max(0, contribution * getContributionReductionFactor(assumptions.contributionStopPlan, year, "retirement"));
}

function getEmployerContributionForYear(assumptions: CFOAssumptions, year: number) {
  const baseGrowthYears = year - assumptions.projectionStartYear;
  const contribution = assumptions.employerRetirementContribution * Math.pow(1 + assumptions.salaryGrowthRate, Math.max(0, baseGrowthYears));
  return Math.max(0, contribution * getContributionReductionFactor(assumptions.contributionStopPlan, year, "retirement"));
}

function getCadenceMultiplier(cadence: CFORecurringCashflowItem["cadence"]) {
  if (cadence === "quarterly") {
    return 4;
  }

  if (cadence === "yearly") {
    return 1;
  }

  return 12;
}

function getRecurringCashflowAmountForYear(item: CFORecurringCashflowItem, year: number) {
  if (!item.enabled || year < item.startYear || (item.endYear !== null && year > item.endYear)) {
    return 0;
  }

  const growthYears = Math.max(0, year - item.startYear);
  return item.amount * getCadenceMultiplier(item.cadence) * Math.pow(1 + item.annualGrowthRate, growthYears);
}

function getRecurringCashflowTotals(assumptions: CFOAssumptions, year: number) {
  return assumptions.recurringCashflows.reduce(
    (totals, item) => {
      const amount = getRecurringCashflowAmountForYear(item, year);
      if (amount <= 0) {
        return totals;
      }

      if (item.type === "income") {
        totals.income += amount;
        totals.incomeCount += 1;
        if (item.taxTreatment === "pretax") {
          totals.pretaxIncome += amount;
        } else {
          totals.afterTaxIncome += amount;
        }
        return totals;
      }

      totals.expenses += amount;
      totals.expenseCount += 1;
      if (item.taxTreatment === "pretax") {
        totals.pretaxExpenses += amount;
      } else {
        totals.afterTaxExpenses += amount;
      }
      return totals;
    },
    {
      income: 0,
      expenses: 0,
      pretaxIncome: 0,
      afterTaxIncome: 0,
      pretaxExpenses: 0,
      afterTaxExpenses: 0,
      incomeCount: 0,
      expenseCount: 0,
    },
  );
}

function getWithdrawalAmountForYear(assumptions: CFOAssumptions, year: number) {
  const plan = assumptions.retirementWithdrawalPlan;
  if (!plan.enabled || year < plan.startYear) {
    return 0;
  }

  const growthBase = plan.inflationAdjusted ? assumptions.inflationRate : plan.annualGrowthRate;
  const growthYears = Math.max(0, year - plan.startYear);
  return Math.max(0, plan.annualWithdrawalAmount * Math.pow(1 + growthBase, growthYears));
}

function allocateAmountByMappings(
  amount: number,
  sourceType: CFOContributionSourceMapping["sourceType"],
  contributionSourceMappings: CFOContributionSourceMapping[],
  accounts: FinancialAccount[],
) {
  const getDefaultAllocation = (fallbackAmount: number) => {
    if (sourceType === "retirement_employee" || sourceType === "retirement_employer") {
      return { cash: 0, invested: 0, retirement: fallbackAmount, crypto: 0, other: 0 };
    }

    if (sourceType === "retirement_withdrawal") {
      return { cash: fallbackAmount, invested: 0, retirement: 0, crypto: 0, other: 0 };
    }

    return { cash: 0, invested: fallbackAmount, retirement: 0, crypto: 0, other: 0 };
  };

  if (amount <= 0) {
    return { cash: 0, invested: 0, retirement: 0, crypto: 0, other: 0 };
  }

  const enabledMappings = contributionSourceMappings.filter(
    (mapping) => mapping.enabled && mapping.sourceType === sourceType && mapping.accountId,
  );

  if (enabledMappings.length === 0) {
    return getDefaultAllocation(amount);
  }

  const totalAllocation = enabledMappings.reduce((sum, mapping) => sum + mapping.allocationPercent, 0);
  const normalizedTotal = totalAllocation > 0 ? totalAllocation : enabledMappings.length;
  const allocations = { cash: 0, invested: 0, retirement: 0, crypto: 0, other: 0 };
  let unmappedAmount = 0;

  for (const mapping of enabledMappings) {
    const allocationShare =
      totalAllocation > 0 ? mapping.allocationPercent / normalizedTotal : 1 / enabledMappings.length;
    const account = accounts.find((item) => item.id === mapping.accountId);
    const allocated = amount * allocationShare;
    if (!account) {
      unmappedAmount += allocated;
      continue;
    }

    if (account.category === "checking" || account.category === "savings") {
      allocations.cash += allocated;
    } else if (account.category === "brokerage") {
      allocations.invested += allocated;
    } else if (account.category === "retirement") {
      allocations.retirement += allocated;
    } else if (account.category === "crypto") {
      allocations.crypto += allocated;
    } else {
      allocations.other += allocated;
    }
  }

  if (unmappedAmount > 0) {
    const fallback = getDefaultAllocation(unmappedAmount);
    allocations.cash += fallback.cash;
    allocations.invested += fallback.invested;
    allocations.retirement += fallback.retirement;
    allocations.crypto += fallback.crypto;
    allocations.other += fallback.other;
  }

  return allocations;
}

function buildMonthlyPlanSummary(assumptions: CFOAssumptions): CFOMonthlyPlanSummary {
  const year = assumptions.projectionStartYear;
  const recurring = getRecurringCashflowTotals(assumptions, year);
  const earnedIncomeTaxBase = Math.max(
    0,
    assumptions.annualGrossIncome + recurring.pretaxIncome - recurring.pretaxExpenses,
  );
  const plannedMonthlyIncome =
    (getAfterTaxIncome(earnedIncomeTaxBase, assumptions.taxPlaceholderRate) + recurring.afterTaxIncome) / 12;
  const plannedMonthlyExpenses =
    (assumptions.annualSpending + recurring.afterTaxExpenses) / 12;

  return {
    plannedMonthlyIncome,
    plannedMonthlyExpenses,
    plannedMonthlyNet:
      plannedMonthlyIncome -
      plannedMonthlyExpenses -
      assumptions.annualNetSavingsContribution / 12 -
      assumptions.annualRetirementContribution / 12 -
      assumptions.annualDebtPaydown / 12,
    recurringIncomeCount: recurring.incomeCount,
    recurringExpenseCount: recurring.expenseCount,
  };
}

export function getContributionPlanPreview(assumptions: CFOAssumptions, year = assumptions.projectionStartYear + 5) {
  return {
    taxableContribution: getTaxableContributionForYear(assumptions, year),
    retirementContribution: getRetirementContributionForYear(assumptions, year),
    employerContribution: getEmployerContributionForYear(assumptions, year),
  };
}

function getEventsForYear(events: FinancialPlanningEvent[], year: number) {
  return events.filter((event) => {
    if (!event.enabled) {
      return false;
    }

    if (event.recurrenceType === "yearly") {
      return year >= event.year;
    }

    return year === event.year;
  });
}

function getSignedEventAmount(event: FinancialPlanningEvent) {
  if (event.impactTarget === "debt") {
    return event.amount;
  }

  if (event.category === "expense" || event.category === "housing" || event.type === "large_expense" || event.type === "down_payment") {
    return -Math.abs(event.amount);
  }

  return event.amount;
}

function getHouseDownPayment(plan: HousePurchasePlan) {
  return plan.useDownPaymentPercent ? plan.homePrice * plan.downPaymentPercent : plan.downPaymentAmount;
}

export function getHousePurchasePreview(plan: HousePurchasePlan) {
  const downPayment = getHouseDownPayment(plan);
  const mortgagePrincipal = Math.max(0, plan.homePrice - downPayment);
  const monthlyPayment = calculateMortgagePayment(mortgagePrincipal, plan.mortgageRate, plan.mortgageTermYears);
  const annualPayment = monthlyPayment * 12;

  return {
    downPayment,
    upfrontCashRequired: downPayment + plan.closingCosts,
    mortgagePrincipal,
    monthlyPayment,
    annualPayment,
    netAnnualHousingChange:
      annualPayment +
      plan.annualPropertyTax +
      plan.annualInsurance +
      plan.annualMaintenance +
      plan.annualHoa -
      plan.replaceAnnualRent,
  };
}

function calculateMortgagePayment(principal: number, annualRate: number, termYears: number) {
  if (principal <= 0 || termYears <= 0) {
    return 0;
  }

  const monthlyRate = annualRate / 12;
  const numPayments = termYears * 12;

  if (monthlyRate === 0) {
    return principal / numPayments;
  }

  return principal * ((monthlyRate * Math.pow(1 + monthlyRate, numPayments)) / (Math.pow(1 + monthlyRate, numPayments) - 1));
}

function amortizeMortgageOneYear(principal: number, annualRate: number, remainingMonths: number): MortgagePlan {
  if (principal <= 0 || remainingMonths <= 0) {
    return {
      principal,
      annualRate,
      termYears: Math.ceil(remainingMonths / 12),
      monthlyPayment: 0,
      annualPayment: 0,
      annualPrincipalPaid: 0,
      annualInterestPaid: 0,
      remainingBalance: 0,
    };
  }

  const monthlyRate = annualRate / 12;
  const monthlyPayment = calculateMortgagePayment(principal, annualRate, Math.max(1, remainingMonths / 12));
  let balance = principal;
  let annualPrincipalPaid = 0;
  let annualInterestPaid = 0;
  let annualPayment = 0;

  for (let month = 0; month < 12 && month < remainingMonths && balance > 0; month += 1) {
    const interest = monthlyRate === 0 ? 0 : balance * monthlyRate;
    const principalPaid = Math.min(balance, monthlyPayment - interest);
    balance = Math.max(0, balance - principalPaid);
    annualInterestPaid += interest;
    annualPrincipalPaid += principalPaid;
    annualPayment += principalPaid + interest;
  }

  return {
    principal,
    annualRate,
    termYears: Math.ceil(remainingMonths / 12),
    monthlyPayment,
    annualPayment,
    annualPrincipalPaid,
    annualInterestPaid,
    remainingBalance: balance,
  };
}

function getActiveScenario(data: CFOData) {
  return data.scenarios.find((scenario) => scenario.id === data.activeScenarioId) || data.scenarios[0];
}

export { getActiveScenario };

function getGoalBaseValue(goal: FinancialGoal, row: CFOProjectionRow) {
  if (goal.fundingSource === "liquid_assets") {
    return row.cashSafeAssets;
  }

  if (goal.fundingSource === "invested_assets") {
    return row.investedAssets;
  }

  if (goal.fundingSource === "retirement_assets") {
    return row.retirementAssets;
  }

  return row.netWorth;
}

function estimateCoastFiYear(rows: CFOProjectionRow[], assumptions: CFOAssumptions) {
  for (const row of rows) {
    const yearsRemaining = Math.max(0, assumptions.householdRetirementTargetYear - row.year);
    const futureTarget = row.fiTarget;
    const coastTarget =
      futureTarget / Math.pow(1 + assumptions.retirementReturnRate, Math.max(1, yearsRemaining || assumptions.projectionHorizonYears));
    if (row.investedAssets + row.retirementAssets >= coastTarget) {
      return row.year;
    }
  }

  return null;
}

function getDifferingAssumptionLabels(current: CFOAssumptions, baseline: CFOAssumptions) {
  const labels: string[] = [];
  const checks: Array<[string, boolean]> = [
    ["Income", current.annualGrossIncome !== baseline.annualGrossIncome],
    ["Spending", current.annualSpending !== baseline.annualSpending],
    ["Taxable savings", current.annualNetSavingsContribution !== baseline.annualNetSavingsContribution],
    ["Retirement savings", current.annualRetirementContribution !== baseline.annualRetirementContribution],
    ["Employer match", current.employerRetirementContribution !== baseline.employerRetirementContribution],
    ["Investment return", current.investmentReturnRate !== baseline.investmentReturnRate],
    ["Retirement return", current.retirementReturnRate !== baseline.retirementReturnRate],
    ["Cash return", current.cashReturnRate !== baseline.cashReturnRate],
    ["Crypto return", current.cryptoReturnRate !== baseline.cryptoReturnRate],
    ["Salary growth", current.salaryGrowthRate !== baseline.salaryGrowthRate],
    ["Savings growth", current.savingsGrowthRate !== baseline.savingsGrowthRate],
    ["Inflation", current.inflationRate !== baseline.inflationRate],
    ["Recurring cashflow", JSON.stringify(current.recurringCashflows) !== JSON.stringify(baseline.recurringCashflows)],
    [
      "Retirement withdrawals",
      JSON.stringify(current.retirementWithdrawalPlan) !== JSON.stringify(baseline.retirementWithdrawalPlan),
    ],
    ["Debt paydown", current.annualDebtPaydown !== baseline.annualDebtPaydown || current.debtPayoffStrategy !== baseline.debtPayoffStrategy],
    ["FI target", current.targetFINumber !== baseline.targetFINumber],
    ["Contribution stop", JSON.stringify(current.contributionStopPlan) !== JSON.stringify(baseline.contributionStopPlan)],
    ["Savings increase", JSON.stringify(current.savingsIncreasePlan) !== JSON.stringify(baseline.savingsIncreasePlan)],
    ["Crypto scenario", JSON.stringify(current.cryptoScenarioPlan) !== JSON.stringify(baseline.cryptoScenarioPlan)],
    ["House plan", JSON.stringify(current.housePurchasePlan) !== JSON.stringify(baseline.housePurchasePlan)],
    ["Planning events", JSON.stringify(current.planningEvents) !== JSON.stringify(baseline.planningEvents)],
  ];

  for (const [label, changed] of checks) {
    if (changed) {
      labels.push(label);
    }
  }

  return labels;
}

export function buildCFOProjection(
  accounts: FinancialAccount[],
  assumptions: CFOAssumptions,
  goals: FinancialGoal[] = [],
  contributionSourceMappings: CFOContributionSourceMapping[] = [],
): CFOProjectionRow[] {
  const includedAccounts = getIncludedAccounts(accounts);
  const startingBuckets = bucketIncludedAccounts(includedAccounts);
  const weightedDebtRate = getWeightedDebtRate(includedAccounts, assumptions.debtInterestRateAssumption);
  const rows: CFOProjectionRow[] = [];
  const reachedGoals = new Set<string>();
  let fiReached = false;
  let debtFreeReached = false;
  let retirementYearReached = false;
  let cashSafeAssets = startingBuckets.cashSafeAssets;
  let investedAssets = startingBuckets.investedAssets;
  let retirementAssets = startingBuckets.retirementAssets;
  let cryptoAssets = startingBuckets.cryptoAssets;
  let otherAssets = startingBuckets.otherAssets;
  let homeAssetValue = 0;
  let debtBalance = startingBuckets.debtBalance;
  let mortgageBalance = 0;
  let mortgageRemainingMonths = 0;
  let activeCryptoGrowthRate = assumptions.cryptoReturnRate;

  for (let yearIndex = 0; yearIndex <= assumptions.projectionHorizonYears; yearIndex += 1) {
    const year = assumptions.projectionStartYear + yearIndex;
    const milestoneFlags: string[] = [];
    const grossIncome = assumptions.annualGrossIncome * Math.pow(1 + assumptions.salaryGrowthRate, yearIndex);
    const recurring = getRecurringCashflowTotals(assumptions, year);
    const taxableContribution = getTaxableContributionForYear(assumptions, year);
    const retirementContribution = getRetirementContributionForYear(assumptions, year);
    const employerContribution = getEmployerContributionForYear(assumptions, year);
    const taxableAllocation = allocateAmountByMappings(
      taxableContribution,
      "taxable_savings",
      contributionSourceMappings,
      includedAccounts,
    );
    const retirementAllocation = allocateAmountByMappings(
      retirementContribution,
      "retirement_employee",
      contributionSourceMappings,
      includedAccounts,
    );
    const employerAllocation = allocateAmountByMappings(
      employerContribution,
      "retirement_employer",
      contributionSourceMappings,
      includedAccounts,
    );
    const debtPaydown = assumptions.annualDebtPaydown * getDebtPaydownMultiplier(assumptions.debtPayoffStrategy);
    const taxableEarnedIncomeBase = Math.max(
      0,
      grossIncome + recurring.pretaxIncome - recurring.pretaxExpenses - retirementContribution,
    );
    const earnedIncomeTaxes = taxableEarnedIncomeBase * assumptions.taxPlaceholderRate;
    const afterTaxEarnedIncome = taxableEarnedIncomeBase - earnedIncomeTaxes;

    if (assumptions.contributionStopPlan.enabled && year === assumptions.contributionStopPlan.stopYear) {
      milestoneFlags.push("Contribution change starts");
    }

    if (assumptions.retirementWithdrawalPlan.enabled && year === assumptions.retirementWithdrawalPlan.startYear) {
      milestoneFlags.push("Retirement withdrawals start");
    }

    if (assumptions.housePurchasePlan.enabled && year === assumptions.housePurchasePlan.purchaseYear) {
      const downPayment = getHouseDownPayment(assumptions.housePurchasePlan);
      const upfrontCash = downPayment + assumptions.housePurchasePlan.closingCosts;
      const mortgagePrincipal = Math.max(0, assumptions.housePurchasePlan.homePrice - downPayment);
      cashSafeAssets -= upfrontCash;
      homeAssetValue += assumptions.housePurchasePlan.homePrice;
      mortgageBalance += mortgagePrincipal;
      mortgageRemainingMonths = assumptions.housePurchasePlan.mortgageTermYears * 12;
      milestoneFlags.push("Home purchase");
    }

    let annualMortgagePayment = 0;
    if (mortgageBalance > 0 && mortgageRemainingMonths > 0) {
      const mortgagePlan = amortizeMortgageOneYear(mortgageBalance, assumptions.housePurchasePlan.mortgageRate, mortgageRemainingMonths);
      annualMortgagePayment = mortgagePlan.annualPayment;
      mortgageBalance = mortgagePlan.remainingBalance;
      mortgageRemainingMonths = Math.max(0, mortgageRemainingMonths - 12);
    }

    const houseActive = assumptions.housePurchasePlan.enabled && year >= assumptions.housePurchasePlan.purchaseYear;
    if (houseActive && year > assumptions.housePurchasePlan.purchaseYear) {
      homeAssetValue *= 1 + assumptions.housePurchasePlan.homeAppreciationRate;
    }

    const annualHousingCost = houseActive
      ? annualMortgagePayment +
        assumptions.housePurchasePlan.annualPropertyTax +
        assumptions.housePurchasePlan.annualInsurance +
        assumptions.housePurchasePlan.annualMaintenance +
        assumptions.housePurchasePlan.annualHoa -
        assumptions.housePurchasePlan.replaceAnnualRent
      : 0;

    const annualSpendingTarget =
      assumptions.annualSpending * Math.pow(1 + assumptions.inflationRate, yearIndex) + annualHousingCost;

    cashSafeAssets = cashSafeAssets * (1 + assumptions.cashReturnRate);
    investedAssets = investedAssets * (1 + assumptions.investmentReturnRate);
    retirementAssets = retirementAssets * (1 + assumptions.retirementReturnRate);
    cryptoAssets = cryptoAssets * (1 + activeCryptoGrowthRate);
    otherAssets = otherAssets * (1 + assumptions.cashReturnRate);
    debtBalance = Math.max(0, debtBalance * (1 + weightedDebtRate) - debtPaydown);

    cashSafeAssets += taxableAllocation.cash + retirementAllocation.cash + employerAllocation.cash;
    investedAssets += taxableAllocation.invested + retirementAllocation.invested + employerAllocation.invested;
    retirementAssets +=
      taxableAllocation.retirement +
      retirementAllocation.retirement +
      employerAllocation.retirement;
    cryptoAssets += taxableAllocation.crypto + retirementAllocation.crypto + employerAllocation.crypto;
    otherAssets += taxableAllocation.other + retirementAllocation.other + employerAllocation.other;

    if (year === assumptions.cryptoScenarioPlan.targetYear && assumptions.cryptoScenarioPlan.enabled) {
      if (assumptions.cryptoScenarioPlan.mode === "step_up" || assumptions.cryptoScenarioPlan.mode === "account_override") {
        cryptoAssets = assumptions.cryptoScenarioPlan.targetValue;
      }

      if (assumptions.cryptoScenarioPlan.mode === "higher_growth") {
        if (assumptions.cryptoScenarioPlan.targetValue > 0) {
          cryptoAssets = Math.max(cryptoAssets, assumptions.cryptoScenarioPlan.targetValue);
        }
        activeCryptoGrowthRate = assumptions.cryptoScenarioPlan.growthRateAfter;
      }

      milestoneFlags.push("Crypto scenario starts");
    }

    const requestedWithdrawal = getWithdrawalAmountForYear(assumptions, year);
    let retirementWithdrawalGross = 0;
    let investedWithdrawalGross = 0;
    if (requestedWithdrawal > 0) {
      const availableRetirement = Math.max(0, retirementAssets);
      const availableInvested = Math.max(0, investedAssets);

      if (assumptions.retirementWithdrawalPlan.strategy === "pro_rata") {
        const totalAvailable = availableRetirement + availableInvested;
        if (totalAvailable > 0) {
          retirementWithdrawalGross = Math.min(
            availableRetirement,
            requestedWithdrawal * (availableRetirement / totalAvailable),
          );
          investedWithdrawalGross = Math.min(availableInvested, requestedWithdrawal - retirementWithdrawalGross);
          const remaining = requestedWithdrawal - retirementWithdrawalGross - investedWithdrawalGross;
          if (remaining > 0) {
            const extraRetirement = Math.min(availableRetirement - retirementWithdrawalGross, remaining);
            retirementWithdrawalGross += Math.max(0, extraRetirement);
            investedWithdrawalGross += Math.max(0, remaining - extraRetirement);
          }
        }
      } else {
        retirementWithdrawalGross = Math.min(availableRetirement, requestedWithdrawal);
        investedWithdrawalGross = Math.min(
          availableInvested,
          Math.max(0, requestedWithdrawal - retirementWithdrawalGross),
        );
      }
    }

    retirementAssets = Math.max(0, retirementAssets - retirementWithdrawalGross);
    investedAssets = Math.max(0, investedAssets - investedWithdrawalGross);

    const withdrawalTaxRate =
      assumptions.retirementWithdrawalPlan.taxRate || assumptions.retirementWithdrawalTaxRate;
    const retirementWithdrawalTaxes = retirementWithdrawalGross * withdrawalTaxRate;
    const investedWithdrawalTaxes = investedWithdrawalGross * assumptions.capitalGainsTaxRate;
    const annualTaxesEstimate = earnedIncomeTaxes + retirementWithdrawalTaxes + investedWithdrawalTaxes;
    const annualRetirementWithdrawalGross = retirementWithdrawalGross + investedWithdrawalGross;
    const annualRetirementWithdrawalNet = Math.max(
      0,
      annualRetirementWithdrawalGross - retirementWithdrawalTaxes - investedWithdrawalTaxes,
    );
    const withdrawalAllocation = allocateAmountByMappings(
      annualRetirementWithdrawalNet,
      "retirement_withdrawal",
      contributionSourceMappings,
      includedAccounts,
    );

    cashSafeAssets +=
      afterTaxEarnedIncome +
      recurring.afterTaxIncome +
      withdrawalAllocation.cash -
      annualSpendingTarget -
      recurring.afterTaxExpenses -
      taxableContribution -
      debtPaydown;
    investedAssets += withdrawalAllocation.invested;
    retirementAssets += withdrawalAllocation.retirement;
    cryptoAssets += withdrawalAllocation.crypto;
    otherAssets += withdrawalAllocation.other;

    for (const event of getEventsForYear(assumptions.planningEvents, year)) {
      const signedAmount = getSignedEventAmount(event);

      if (event.impactTarget === "cash") {
        cashSafeAssets += signedAmount;
      } else if (event.impactTarget === "invested") {
        investedAssets += signedAmount;
      } else if (event.impactTarget === "retirement") {
        retirementAssets += signedAmount;
      } else if (event.impactTarget === "crypto") {
        cryptoAssets += signedAmount;
      } else if (event.impactTarget === "home") {
        homeAssetValue += signedAmount;
      } else if (event.impactTarget === "debt") {
        if (signedAmount >= 0) {
          debtBalance = Math.max(0, debtBalance - signedAmount);
        } else {
          debtBalance += Math.abs(signedAmount);
        }
      }

      milestoneFlags.push(event.title);
    }

    const fiTarget = assumptions.targetFINumber * Math.pow(1 + assumptions.inflationRate, yearIndex);
    const totalAssets = cashSafeAssets + investedAssets + retirementAssets + cryptoAssets + otherAssets + homeAssetValue;
    const totalLiabilities = debtBalance + mortgageBalance;
    const netWorth = totalAssets - totalLiabilities;
    const annualSurplus =
      afterTaxEarnedIncome +
      recurring.afterTaxIncome +
      annualRetirementWithdrawalNet -
      annualSpendingTarget -
      recurring.afterTaxExpenses -
      taxableContribution -
      debtPaydown;

    if (!fiReached && netWorth >= fiTarget) {
      fiReached = true;
      milestoneFlags.push("FI target reached");
    }

    if (!debtFreeReached && totalLiabilities <= 0) {
      debtFreeReached = true;
      milestoneFlags.push("Debt free");
    }

    if (!retirementYearReached && year >= assumptions.householdRetirementTargetYear) {
      retirementYearReached = true;
      milestoneFlags.push("Retirement target year");
    }

    const row: CFOProjectionRow = {
      year,
      age: assumptions.currentAge > 0 ? assumptions.currentAge + yearIndex : null,
      partnerAge: assumptions.partnerAge > 0 ? assumptions.partnerAge + yearIndex : null,
      totalAssets,
      totalLiabilities,
      netWorth,
      cashSafeAssets,
      investedAssets,
      retirementAssets,
      cryptoAssets,
      homeAssetValue,
      otherAssets,
      debtBalance,
      mortgageBalance,
      annualGrossIncome: grossIncome,
      annualSpendingTarget,
      yearlyTaxableContribution: taxableContribution,
      yearlyRetirementContribution: retirementContribution,
      yearlyEmployerContribution: employerContribution,
      yearlyContributions: taxableContribution + retirementContribution + employerContribution,
      annualRecurringIncome: recurring.income,
      annualRecurringExpenses: recurring.expenses,
      annualTaxesEstimate,
      annualRetirementWithdrawalGross,
      annualRetirementWithdrawalNet,
      annualSurplus,
      annualHousingCost,
      annualMortgagePayment,
      monthlyNetPlan: annualSurplus / 12,
      fiTarget,
      fiProgress: fiTarget > 0 ? Math.max(0, netWorth / fiTarget) : 0,
      debtFree: totalLiabilities <= 0,
      milestoneFlags,
    };

    for (const goal of goals) {
      if (!reachedGoals.has(goal.id) && getGoalBaseValue(goal, row) >= goal.targetAmount) {
        reachedGoals.add(goal.id);
        row.milestoneFlags.push(`${goal.name} reached`);
      }
    }

    rows.push(row);
  }

  const coastFiYear = estimateCoastFiYear(rows, assumptions);
  if (coastFiYear !== null) {
    const coastRow = rows.find((row) => row.year === coastFiYear);
    if (coastRow && !coastRow.milestoneFlags.includes("Coast FIRE reached")) {
      coastRow.milestoneFlags.push("Coast FIRE reached");
    }
  }

  return rows;
}

function buildScenarioComparisonSummary(
  accounts: FinancialAccount[],
  goals: FinancialGoal[],
  scenario: CFOScenario,
  baseline: CFOScenario,
  contributionSourceMappings: CFOContributionSourceMapping[],
): ScenarioComparisonSummary {
  const rows = buildCFOProjection(accounts, scenario.assumptions, goals, contributionSourceMappings);
  const last = rows[rows.length - 1];
  const fiYear = rows.find((row) => row.netWorth >= row.fiTarget)?.year || null;
  const coastFiYear = estimateCoastFiYear(rows, scenario.assumptions);
  const debtFreeYear = rows.find((row) => row.totalLiabilities <= 0)?.year || null;
  const targetReachedYear = fiYear;

  return {
    scenarioId: scenario.id,
    name: scenario.name,
    projectedNetWorth: last?.netWorth || 0,
    projectedInvestedAssets: last?.investedAssets || 0,
    projectedRetirementAssets: last?.retirementAssets || 0,
    projectedCashAssets: last?.cashSafeAssets || 0,
    projectedCryptoAssets: last?.cryptoAssets || 0,
    projectedDebtBalance: last?.totalLiabilities || 0,
    fiYear,
    coastFiYear,
    debtFreeYear,
    targetReachedYear,
    differingAssumptions: getDifferingAssumptionLabels(scenario.assumptions, baseline.assumptions),
    milestoneCount: last?.milestoneFlags.length || 0,
  };
}

function getPeriodKeyFromDate(date: string, periodType: "monthly" | "yearly") {
  const trimmed = date.slice(0, 10);
  if (!trimmed) {
    return "";
  }

  return periodType === "yearly" ? trimmed.slice(0, 4) : trimmed.slice(0, 7);
}

function getTransactionSignedAmounts(transaction: FinancialTransaction) {
  if (transaction.transactionType === "income") {
    return { inflow: transaction.amount, outflow: 0 };
  }

  if (transaction.transactionType === "expense") {
    return { inflow: 0, outflow: transaction.amount };
  }

  return { inflow: 0, outflow: 0 };
}

function buildTransactionRollupMap(transactions: FinancialTransaction[], periodType: "monthly" | "yearly") {
  const map = new Map<string, TransactionSummary>();

  for (const transaction of transactions) {
    const periodKey = getPeriodKeyFromDate(transaction.date, periodType);
    if (!periodKey) {
      continue;
    }
    const key = `${periodType}:${periodKey}`;
    const existing = map.get(key) || {
      periodKey,
      periodType,
      inflow: 0,
      outflow: 0,
      net: 0,
      transactionCount: 0,
    };
    const signed = getTransactionSignedAmounts(transaction);
    existing.inflow += signed.inflow;
    existing.outflow += signed.outflow;
    existing.net = existing.inflow - existing.outflow;
    existing.transactionCount += 1;
    map.set(key, existing);
  }

  return [...map.values()].sort((left, right) => left.periodKey.localeCompare(right.periodKey));
}

function mergeMonthlyTransactionSummaries(
  transactionSummaries: CFOTransactionSummary[],
  transactions: FinancialTransaction[],
): TransactionSummary[] {
  const map = new Map<string, TransactionSummary>();

  for (const summary of transactionSummaries) {
    const existing = map.get(summary.periodKey) || {
      periodKey: summary.periodKey,
      periodType: "monthly" as const,
      inflow: 0,
      outflow: 0,
      net: 0,
      transactionCount: 0,
    };
    existing.inflow += summary.inflow;
    existing.outflow += summary.outflow;
    existing.net = existing.inflow - existing.outflow;
    existing.transactionCount += summary.transactionCount;
    map.set(summary.periodKey, existing);
  }

  for (const summary of buildTransactionRollupMap(transactions, "monthly")) {
    const existing = map.get(summary.periodKey) || { ...summary };
    if (map.has(summary.periodKey)) {
      existing.inflow += summary.inflow;
      existing.outflow += summary.outflow;
      existing.net = existing.inflow - existing.outflow;
      existing.transactionCount += summary.transactionCount;
    }
    map.set(summary.periodKey, existing);
  }

  return [...map.values()].sort((left, right) => left.periodKey.localeCompare(right.periodKey));
}

function buildYearlySummaries(monthlySummaries: TransactionSummary[]): TransactionSummary[] {
  const map = new Map<string, TransactionSummary>();
  for (const summary of monthlySummaries) {
    const periodKey = summary.periodKey.slice(0, 4);
    const existing = map.get(periodKey) || {
      periodKey,
      periodType: "yearly" as const,
      inflow: 0,
      outflow: 0,
      net: 0,
      transactionCount: 0,
    };
    existing.inflow += summary.inflow;
    existing.outflow += summary.outflow;
    existing.net = existing.inflow - existing.outflow;
    existing.transactionCount += summary.transactionCount;
    map.set(periodKey, existing);
  }
  return [...map.values()].sort((left, right) => left.periodKey.localeCompare(right.periodKey));
}

function buildCategoryRollups(
  transactionSummaries: CFOTransactionSummary[],
  transactions: FinancialTransaction[],
  direction: "income" | "expense",
  periodType: "monthly" | "yearly",
) {
  const map = new Map<string, CategoryRollup>();

  for (const summary of transactionSummaries) {
    const periodKey = periodType === "yearly" ? summary.periodKey.slice(0, 4) : summary.periodKey;
    for (const category of summary.categories) {
      const value = direction === "income" ? category.inflow : category.outflow;
      if (value <= 0) {
        continue;
      }
      const key = `${periodType}:${periodKey}:${direction}:${category.category}`;
      const existing = map.get(key) || {
        periodKey,
        periodType,
        category: category.category,
        direction,
        total: 0,
        transactionCount: 0,
        sourceLabel: "summary",
      };
      existing.total += value;
      existing.transactionCount += category.transactionCount;
      map.set(key, existing);
    }
  }

  for (const transaction of transactions) {
    const transactionDirection =
      transaction.transactionType === "income"
        ? "income"
        : transaction.transactionType === "expense"
          ? "expense"
          : null;
    if (!transactionDirection || transactionDirection !== direction) {
      continue;
    }
    const periodKey = getPeriodKeyFromDate(transaction.date, periodType);
    if (!periodKey) {
      continue;
    }
    const key = `${periodType}:${periodKey}:${direction}:${transaction.category || "Uncategorized"}`;
    const existing = map.get(key) || {
      periodKey,
      periodType,
      category: transaction.category || "Uncategorized",
      direction,
      total: 0,
      transactionCount: 0,
      sourceLabel: transaction.sourceType,
    };
    existing.total += transaction.amount;
    existing.transactionCount += 1;
    map.set(key, existing);
  }

  return [...map.values()].sort((left, right) => right.total - left.total);
}

function buildAccountTransactionSummaries(accounts: FinancialAccount[], transactions: FinancialTransaction[]) {
  const map = new Map<string, { accountId: string; label: string; inflow: number; outflow: number; net: number }>();
  for (const transaction of transactions) {
    const accountId = transaction.accountId || "unassigned";
    const account = accounts.find((item) => item.id === accountId);
    const label = account?.name || "Unassigned";
    const existing = map.get(accountId) || { accountId, label, inflow: 0, outflow: 0, net: 0 };
    const signed = getTransactionSignedAmounts(transaction);
    existing.inflow += signed.inflow;
    existing.outflow += signed.outflow;
    existing.net = existing.inflow - existing.outflow;
    map.set(accountId, existing);
  }
  return [...map.values()].sort((left, right) => Math.abs(right.net) - Math.abs(left.net));
}

function buildAllocationItems(entries: Array<{ label: string; value: number }>) {
  const total = entries.reduce((sum, entry) => sum + entry.value, 0);
  return entries
    .filter((entry) => entry.value !== 0)
    .map((entry) => ({
      label: entry.label,
      value: entry.value,
      share: total > 0 ? entry.value / total : 0,
    }))
    .sort((left, right) => right.value - left.value);
}

function buildAllocationSnapshot(accounts: FinancialAccount[]): AllocationSnapshot {
  const includedAccounts = getIncludedAccounts(accounts);
  const allAccounts = accounts;
  const includedBuckets = bucketIncludedAccounts(includedAccounts);
  const investableTotal =
    includedBuckets.investedAssets + includedBuckets.retirementAssets + includedBuckets.cryptoAssets;
  const totalIncludedAbsolute = includedAccounts.reduce(
    (sum, account) => sum + Math.abs(account.balance),
    0,
  );

  const byAssetGroup = buildAllocationItems([
    { label: "Cash", value: includedBuckets.cashSafeAssets },
    { label: "Investments", value: includedBuckets.investedAssets },
    { label: "Retirement", value: includedBuckets.retirementAssets },
    { label: "Crypto", value: includedBuckets.cryptoAssets },
    { label: "Real estate", value: includedBuckets.otherAssets },
    { label: "Debt", value: includedBuckets.debtBalance },
  ]);

  const byCategory = buildAllocationItems(
    accountCategories.map((category) => ({
      label: category,
      value: includedAccounts
        .filter((account) => account.category === category)
        .reduce((sum, account) => sum + Math.abs(account.balance), 0),
    })),
  );

  const byOwner = buildAllocationItems(
    [...new Set(allAccounts.map((account) => account.owner || "Household"))].map((owner) => ({
      label: owner,
      value: allAccounts.filter((account) => (account.owner || "Household") === owner).reduce((sum, account) => sum + Math.abs(account.balance), 0),
    })),
  );

  const byInstitution = buildAllocationItems(
    [...new Set(allAccounts.map((account) => account.institution || "Unassigned"))].map((institution) => ({
      label: institution,
      value: allAccounts
        .filter((account) => (account.institution || "Unassigned") === institution)
        .reduce((sum, account) => sum + Math.abs(account.balance), 0),
    })),
  );

  const includedVsExcluded = buildAllocationItems([
    {
      label: "Included",
      value: allAccounts.filter((account) => account.includeInNetWorth).reduce((sum, account) => sum + Math.abs(account.balance), 0),
    },
    {
      label: "Excluded",
      value: allAccounts.filter((account) => !account.includeInNetWorth).reduce((sum, account) => sum + Math.abs(account.balance), 0),
    },
  ]);

  const investableAllocation = buildAllocationItems([
    { label: "Taxable", value: includedBuckets.investedAssets },
    { label: "Retirement", value: includedBuckets.retirementAssets },
    { label: "Crypto", value: includedBuckets.cryptoAssets },
    { label: "Cash", value: includedBuckets.cashSafeAssets },
  ]).map((entry) => ({
    ...entry,
    share: investableTotal > 0 ? entry.value / investableTotal : 0,
  }));

  return {
    byAssetGroup,
    byCategory,
    byOwner,
    byInstitution,
    includedVsExcluded,
    investableAllocation,
    liabilitiesShare: totalIncludedAbsolute > 0 ? includedBuckets.debtBalance / totalIncludedAbsolute : 0,
  };
}

function getContributionPlanAnnualAmount(entry: ContributionPlanEntry) {
  if (entry.frequency === "quarterly") {
    return entry.amount * 4;
  }

  if (entry.frequency === "yearly") {
    return entry.amount;
  }

  return entry.amount * 12;
}

function buildContributionPlanSummary(contributionPlans: ContributionPlanEntry[], assumptions: CFOAssumptions) {
  const annualTotal = contributionPlans.reduce((sum, entry) => sum + getContributionPlanAnnualAmount(entry), 0);
  const byCategoryMap = new Map<string, number>();
  for (const entry of contributionPlans) {
    const label = entry.contributionCategory;
    byCategoryMap.set(label, (byCategoryMap.get(label) || 0) + getContributionPlanAnnualAmount(entry));
  }

  return {
    annualTotal,
    byCategory: buildAllocationItems(
      [...byCategoryMap.entries()].map(([label, value]) => ({ label, value })),
    ),
    plannedVsAssumptions: [
      {
        label: "Taxable savings",
        planned: contributionPlans
          .filter((entry) => entry.contributionCategory === "taxable_brokerage")
          .reduce((sum, entry) => sum + getContributionPlanAnnualAmount(entry), 0),
        assumed: assumptions.annualNetSavingsContribution,
        delta:
          contributionPlans
            .filter((entry) => entry.contributionCategory === "taxable_brokerage")
            .reduce((sum, entry) => sum + getContributionPlanAnnualAmount(entry), 0) -
          assumptions.annualNetSavingsContribution,
      },
      {
        label: "Retirement savings",
        planned: contributionPlans
          .filter((entry) =>
            entry.contributionCategory === "401k_employee" ||
            entry.contributionCategory === "ira" ||
            entry.contributionCategory === "hsa",
          )
          .reduce((sum, entry) => sum + getContributionPlanAnnualAmount(entry), 0),
        assumed: assumptions.annualRetirementContribution,
        delta:
          contributionPlans
            .filter((entry) =>
              entry.contributionCategory === "401k_employee" ||
              entry.contributionCategory === "ira" ||
              entry.contributionCategory === "hsa",
            )
            .reduce((sum, entry) => sum + getContributionPlanAnnualAmount(entry), 0) -
          assumptions.annualRetirementContribution,
      },
      {
        label: "Employer contribution",
        planned: contributionPlans
          .filter((entry) => entry.contributionCategory === "employer_match")
          .reduce((sum, entry) => sum + getContributionPlanAnnualAmount(entry), 0),
        assumed: assumptions.employerRetirementContribution,
        delta:
          contributionPlans
            .filter((entry) => entry.contributionCategory === "employer_match")
            .reduce((sum, entry) => sum + getContributionPlanAnnualAmount(entry), 0) -
          assumptions.employerRetirementContribution,
      },
      {
        label: "Debt paydown",
        planned: contributionPlans
          .filter((entry) => entry.contributionCategory === "debt_paydown")
          .reduce((sum, entry) => sum + getContributionPlanAnnualAmount(entry), 0),
        assumed: assumptions.annualDebtPaydown,
        delta:
          contributionPlans
            .filter((entry) => entry.contributionCategory === "debt_paydown")
            .reduce((sum, entry) => sum + getContributionPlanAnnualAmount(entry), 0) -
          assumptions.annualDebtPaydown,
      },
    ],
  };
}

function buildReconciliationSummary(accounts: FinancialAccount[]) {
  const duplicateCandidates: CFOSnapshot["reconciliationSummary"]["duplicateCandidates"] = [];
  const normalizedNames = new Map<string, FinancialAccount[]>();

  for (const account of accounts) {
    const key = account.name.trim().toLowerCase();
    if (!normalizedNames.has(key)) {
      normalizedNames.set(key, []);
    }
    normalizedNames.get(key)?.push(account);
  }

  for (const [name, grouped] of normalizedNames.entries()) {
    if (grouped.length > 1) {
      for (const account of grouped) {
        duplicateCandidates.push({
          accountId: account.id,
          name: account.name,
          matchLabel: name,
          reason: "Matching account name appears more than once.",
        });
      }
    }
  }

  return {
    accounts: accounts.map((account) => ({
      accountId: account.id,
      name: account.name,
      sourceType: account.dataSource?.sourceType || (account.source === "manual" ? "manual" : account.source),
      sourceOfTruth: account.dataSource?.sourceOfTruth || (account.source === "manual" ? "manual" : "imported_snapshot"),
      editableLocally: account.dataSource?.editableLocally ?? account.source === "manual",
      syncState: account.dataSource?.syncState || (account.source === "manual" ? "never_synced" : "ready"),
      reconciliationStatus: account.dataSource?.reconciliationStatus || (account.externalRef ? "matched" : "unmatched"),
      importedAt: account.dataSource?.importedAt || "",
      lastSyncedAt: account.dataSource?.lastSyncedAt || account.lastBalanceSyncAt || "",
      matchedEntityId: account.dataSource?.matchedEntityId,
    })),
    duplicateCandidates,
  };
}

function buildPlanningInsights(data: CFOData, snapshot: Pick<CFOSnapshot, "monthlySavingsEstimate" | "allocationSnapshot" | "householdTimeline" | "scenarioSummaries">, activeScenario: CFOScenario) {
  const insights: PlanningInsight[] = [];
  const activeSummary = snapshot.scenarioSummaries.find((summary) => summary.scenarioId === data.activeScenarioId);
  const conservativeSummary = snapshot.scenarioSummaries.find((summary) => summary.name.toLowerCase().includes("conservative"));
  const topInvestable = snapshot.allocationSnapshot.investableAllocation[0];
  const nextEvent = snapshot.householdTimeline.upcoming[0];

  insights.push({
    id: "monthly_savings",
    title: "Current savings pace",
    detail: `You are currently saving about ${formatCurrencyShort(snapshot.monthlySavingsEstimate)} per month under the active plan.`,
    tone: snapshot.monthlySavingsEstimate >= 0 ? "positive" : "watch",
    sourceLabel: "cashflow",
  });

  if (activeSummary?.fiYear) {
    insights.push({
      id: "fi_timing",
      title: "Target timing",
      detail: `At the current plan, the projection reaches the target in ${activeSummary.fiYear}.`,
      tone: "neutral",
      sourceLabel: "projection",
    });
  }

  if (topInvestable) {
    insights.push({
      id: "asset_mix",
      title: "Asset mix",
      detail: `Most investable assets are currently concentrated in ${topInvestable.label.toLowerCase()} at ${Math.round(topInvestable.share * 100)}% of the investable mix.`,
      tone: topInvestable.share > 0.65 ? "watch" : "neutral",
      sourceLabel: "allocation",
    });
  }

  if (nextEvent) {
    insights.push({
      id: "next_event",
      title: "Biggest upcoming event",
      detail: `The biggest modeled upcoming event is ${nextEvent.title} in ${nextEvent.eventYear}.`,
      tone: "neutral",
      sourceLabel: "timeline",
    });
  }

  if (conservativeSummary && !conservativeSummary.fiYear) {
    insights.push({
      id: "conservative_gap",
      title: "Conservative scenario watchpoint",
      detail: "The conservative scenario does not currently reach the FI target within the modeled horizon.",
      tone: "watch",
      sourceLabel: "scenario",
    });
  }

  if (activeScenario.assumptions.retirementWithdrawalPlan.enabled) {
    insights.push({
      id: "drawdown",
      title: "Retirement drawdown",
      detail: `Retirement drawdown is set to begin in ${activeScenario.assumptions.retirementWithdrawalPlan.startYear} using a ${Math.round(activeScenario.assumptions.retirementWithdrawalPlan.taxRate * 100)}% effective tax placeholder.`,
      tone: "neutral",
      sourceLabel: "drawdown",
    });
  }

  return insights.slice(0, 6);
}

function buildDecisionComparisons(summaries: ScenarioComparisonSummary[]) {
  const comparisons: ScenarioDecisionComparison[] = [];
  const scenarioIdsByName = (patterns: string[]) =>
    summaries
      .filter((summary) => patterns.some((pattern) => summary.name.toLowerCase().includes(pattern)))
      .map((summary) => summary.scenarioId);

  const baseVsStop = scenarioIdsByName(["base case", "stop contributions"]);
  if (baseVsStop.length >= 2) {
    comparisons.push({
      id: "contribution_tradeoff",
      title: "Stop contributions vs continue",
      description: "Compare the default saving path against the stop-contributions preset.",
      scenarioIds: baseVsStop,
    });
  }

  const housing = scenarioIdsByName(["buy house", "base case"]);
  if (housing.length >= 2) {
    comparisons.push({
      id: "housing_tradeoff",
      title: "House purchase tradeoff",
      description: "Compare the housing scenario against the baseline plan.",
      scenarioIds: housing,
    });
  }

  const market = scenarioIdsByName(["base case", "conservative", "aggressive"]);
  if (market.length >= 2) {
    comparisons.push({
      id: "market_tradeoff",
      title: "Market and savings outlook",
      description: "See how conservative, baseline, and aggressive paths change milestone timing.",
      scenarioIds: market,
    });
  }

  return comparisons;
}

function formatCurrencyShort(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

export function buildCFOSnapshot(data: CFOData): CFOSnapshot {
  const includedAccounts = getIncludedAccounts(data.accounts);
  const activeScenario = getActiveScenario(data);
  const baseScenario = data.scenarios.find((scenario) => scenario.name.toLowerCase() === "base case") || data.scenarios[0];
  const currentBuckets = bucketIncludedAccounts(includedAccounts);
  const totalAssets =
    currentBuckets.cashSafeAssets +
    currentBuckets.investedAssets +
    currentBuckets.retirementAssets +
    currentBuckets.cryptoAssets +
    currentBuckets.otherAssets;
  const totalLiabilities = currentBuckets.debtBalance;
  const totalNetWorth = totalAssets - totalLiabilities;
  const activeProjection = buildCFOProjection(
    data.accounts,
    activeScenario.assumptions,
    data.goals,
    data.contributionSourceMappings,
  );
  const currentProjection = activeProjection[0];
  const monthlyPlan = buildMonthlyPlanSummary(activeScenario.assumptions);
  const monthlyTransactionSummary = mergeMonthlyTransactionSummaries(data.transactionSummaries, data.transactions);
  const yearlyTransactionSummary = buildYearlySummaries(monthlyTransactionSummary);
  const monthlyExpenseCategories = buildCategoryRollups(data.transactionSummaries, data.transactions, "expense", "monthly");
  const annualExpenseCategories = buildCategoryRollups(data.transactionSummaries, data.transactions, "expense", "yearly");
  const monthlyIncomeCategories = buildCategoryRollups(data.transactionSummaries, data.transactions, "income", "monthly");
  const annualIncomeCategories = buildCategoryRollups(data.transactionSummaries, data.transactions, "income", "yearly");
  const allocationSnapshot = buildAllocationSnapshot(data.accounts);
  const contributionPlanSummary = buildContributionPlanSummary(data.contributionPlans, activeScenario.assumptions);
  const mergedCashflowSnapshot = buildCashflowSnapshotFromTransactionRollups(monthlyTransactionSummary);
  const reconciliationSummary = buildReconciliationSummary(data.accounts);
  const scenarioSummaries = data.scenarios.map((scenario) =>
    buildScenarioComparisonSummary(data.accounts, data.goals, scenario, baseScenario, data.contributionSourceMappings),
  );
  const householdTimeline = {
    upcoming: [...data.householdFinanceEvents]
      .filter((event) => event.enabled)
      .sort((left, right) => left.eventYear - right.eventYear)
      .slice(0, 8),
    activeCount: data.householdFinanceEvents.filter((event) => event.enabled).length,
  };
  const monthlySavingsEstimate =
    monthlyPlan.plannedMonthlyNet;
  const fiProgress = currentProjection?.fiProgress || 0;
  const planningInsights = buildPlanningInsights(
    data,
    {
      monthlySavingsEstimate,
      allocationSnapshot,
      householdTimeline,
      scenarioSummaries,
    },
    activeScenario,
  );
  const decisionComparisons = buildDecisionComparisons(scenarioSummaries);

  return {
    totalNetWorth,
    totalAssets,
    totalLiabilities,
    monthlySavingsEstimate,
    fiProgress,
    manualAccountCount: data.accounts.filter((account) => account.source === "manual").length,
    syncedAccountCount: data.accounts.filter((account) => account.source !== "manual").length,
    mappedAccountCount: data.accountMappings.filter((mapping) => mapping.status === "mapped").length,
    cashSafeAssets: currentBuckets.cashSafeAssets,
    investedAssets: currentBuckets.investedAssets,
    retirementAssets: currentBuckets.retirementAssets,
    cryptoAssets: currentBuckets.cryptoAssets,
    cashflowAverageNet: mergedCashflowSnapshot.averageMonthlyNet,
    cashflowCoverageMonths: mergedCashflowSnapshot.coverageMonths,
    monthlyPlan,
    contributionMappingCount: data.contributionSourceMappings.filter((mapping) => mapping.enabled).length,
    transactionSummary: {
      monthly: monthlyTransactionSummary,
      yearly: yearlyTransactionSummary,
      topExpenseCategories: annualExpenseCategories.slice(0, 6),
      topIncomeCategories: annualIncomeCategories.slice(0, 6),
      monthlyExpenseCategories: monthlyExpenseCategories.slice(0, 12),
      annualExpenseCategories: annualExpenseCategories.slice(0, 12),
      monthlyIncomeCategories: monthlyIncomeCategories.slice(0, 12),
      recentTransactions: [...data.transactions]
        .sort((left, right) => right.date.localeCompare(left.date))
        .slice(0, 8),
      accountSummaries: buildAccountTransactionSummaries(data.accounts, data.transactions).slice(0, 8),
    },
    allocationSnapshot,
    contributionPlanSummary,
    householdTimeline,
    reconciliationSummary,
    syncJobSummary: {
      recentJobs: [...data.syncJobs]
        .sort((left, right) => right.startedAt.localeCompare(left.startedAt))
        .slice(0, 8),
      lastCompletedAt:
        [...data.syncJobs]
          .filter((job) => job.completedAt)
          .sort((left, right) => right.completedAt.localeCompare(left.completedAt))[0]?.completedAt || "",
    },
    planningInsights,
    decisionComparisons,
    totalsByCategory: accountCategories.map((category) => ({
      category,
      value: includedAccounts
        .filter((account) => account.category === category)
        .reduce((sum, account) => sum + (account.accountType === "liability" ? -Math.abs(account.balance) : account.balance), 0),
    })),
    goals: data.goals.map((goal) => {
      const currentValue = currentProjection ? getGoalBaseValue(goal, currentProjection) : totalNetWorth;
      const projection = activeProjection.find((row) => getGoalBaseValue(goal, row) >= goal.targetAmount);
      const progress = goal.targetAmount > 0 ? Math.max(0, currentValue / goal.targetAmount) : 0;
      return {
        goal,
        currentValue,
        progress,
        targetReachedYear: projection?.year || null,
        status: progress >= 1 ? "reached" : progress >= 0.75 ? "on_track" : "needs_attention",
      };
    }),
    scenarioSummaries,
  };
}
