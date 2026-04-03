export type AppNavItem = {
  href: string;
  label: string;
  description: string;
  secondaryLabel?: string;
  section?: "module" | "tool" | "system";
  moduleKey?: JarbisModuleKey;
};

export type JarbisSharedEngine = "monte_carlo" | "eisenhower";

export type JarbisEngineDefinition = {
  key: JarbisSharedEngine;
  label: string;
  summary: string;
  capabilities: string[];
  primaryFunctions: string[];
};

export type JarbisModuleKey =
  | "dashboard"
  | "money"
  | "home"
  | "tasks"
  | "calendar"
  | "inbox"
  | "food"
  | "yard"
  | "entertainment"
  | "memory"
  | "approvals"
  | "builder_agents";

export type TaskStatus = "inbox" | "open" | "waiting" | "next" | "scheduled" | "done" | "canceled";
export type TaskPriority = "low" | "medium" | "high";
export type TaskSource = "manual" | "gmail" | "calendar" | "agent" | "recipe" | "money";
export type TaskType = "quick_task" | "project";
export type TaskRepeatReminder = "none" | "daily" | "weekly";

export type TaskChecklistItem = {
  id: string;
  title: string;
  completed: boolean;
};

export type Task = {
  id: string;
  taskType: TaskType;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueAt: string;
  dueDate: string;
  reminderAt: string;
  repeatReminder: TaskRepeatReminder;
  projectId: string;
  category: string;
  source: TaskSource;
  tags: string[];
  checklist: TaskChecklistItem[];
  urgent: boolean;
  important: boolean;
  rationale: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string;
  lastPushReminderAt: string;
  snoozeCount: number;
};

export type WebPushSubscriptionData = {
  endpoint: string;
  expirationTime: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
};

export type PushSubscriptionRecord = {
  id: string;
  subscription: WebPushSubscriptionData;
  userAgent: string;
  deviceLabel: string;
  createdAt: string;
  updatedAt: string;
  lastSuccessAt: string;
  lastFailureAt: string;
  failureReason: string;
  disabledAt: string;
};

export type NotificationPermissionState = "default" | "denied" | "granted" | "unsupported";

export type NotificationPreferences = {
  enabled: boolean;
  lastPermission: NotificationPermissionState;
  updatedAt: string;
  lastTestedAt: string;
};

export type Recipe = {
  id: string;
  name: string;
  description: string;
  ingredients: string[];
  steps: string[];
  tags: string[];
  source: string;
  sourceUrl?: string;
  sourceFile?: string;
  addedAt: string;
  updatedAt: string;
};

export type MealType = "breakfast" | "lunch" | "dinner" | "snack" | "prep" | "other";
export type MealPlanSourceType = "manual" | "assistant" | "calendar" | "recipe";

export type MealPlanEntry = {
  id: string;
  date: string;
  mealType: MealType;
  recipeId: string;
  recipeName: string;
  title: string;
  notes: string;
  servings: number;
  sourceType: MealPlanSourceType;
  createdAt: string;
  updatedAt: string;
};

export type MealPrepSession = {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  linkedMealPlanEntryIds: string[];
  notes: string;
  sourceType: MealPlanSourceType;
  createdAt: string;
  updatedAt: string;
};

export type CalendarSyncState = "local" | "synced" | "error";
export type CalendarProvider = "local" | "google";
export type CalendarModuleSource = "meal_plan" | "meal_prep" | "task" | "money" | "assistant" | "calendar";
export type CalendarAccessRole = "owner" | "writer" | "reader" | "freeBusyReader" | "none";
export type CalendarFilterSource = "personal" | "meal_plan" | "money" | "task" | "assistant" | "calendar";
export type CalendarRecurringFrequency = "daily" | "weekly" | "monthly" | "yearly";

export type CalendarSourceMetadata = {
  provider: CalendarProvider;
  externalCalendarId: string;
  description?: string;
  color?: string;
  isPrimary: boolean;
  isReadOnly: boolean;
  isWritable: boolean;
  accessRole: CalendarAccessRole;
  isVisibleByDefault: boolean;
  isConnected: boolean;
  lastSyncedAt?: string;
  moduleBadges: string[];
};

export type ConnectedCalendar = {
  id: string;
  name: string;
  metadata: CalendarSourceMetadata;
};

export type CalendarVisibilityPreference = {
  calendarId: string;
  isVisible: boolean;
  updatedAt: string;
};

export type CalendarSourcePreference = {
  source: CalendarFilterSource;
  isVisible: boolean;
  updatedAt: string;
};

export type CalendarFilterPreset = {
  id: string;
  name: string;
  visibleCalendarIds: string[];
  visibleSources: CalendarFilterSource[];
  updatedAt: string;
};

export type CalendarFilterState = {
  visibleCalendarIds: string[];
  visibleSources: CalendarFilterSource[];
  updatedAt: string;
  activePresetId: string;
};

export type CalendarItemLink = {
  id: string;
  sourceType: "meal_plan_entry" | "meal_prep_session" | "assistant_event";
  sourceId: string;
  calendarId: string;
  calendarEventId: string;
  provider: CalendarProvider;
  syncState: CalendarSyncState;
  lastSyncedAt: string;
};

export type MealPlan = {
  id: string;
  startDate: string;
  entries: MealPlanEntry[];
  prepSessions: MealPrepSession[];
  calendarLinks: CalendarItemLink[];
  updatedAt: string;
};

export type CalendarDefinition = {
  id: string;
  label: string;
  provider: CalendarProvider;
  providerCalendarId: string;
  writable: boolean;
  readOnly: boolean;
  sourceModule: CalendarModuleSource | "personal";
  color: string;
};

export type CalendarEvent = {
  id: string;
  calendarId: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  description: string;
  location: string;
  provider: CalendarProvider;
  providerEventId: string;
  sourceModule: CalendarModuleSource;
  linkedItemId: string;
  recurrenceRule?: CalendarRecurringRule;
  syncState: CalendarSyncState;
  errorMessage: string;
  createdAt: string;
  updatedAt: string;
};

export type CalendarRecurringRule = {
  frequency: CalendarRecurringFrequency;
  interval: number;
  count?: number;
  until?: string;
};

export type CalendarWriteRequest = {
  calendarId: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  description: string;
  location: string;
  sourceModule: CalendarModuleSource;
  linkedItemId?: string;
  recurrenceRule?: CalendarRecurringRule;
};

export type AssistantCalendarAction = {
  action: "create_event";
  calendarId: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  description: string;
  location: string;
  sourceModule: CalendarModuleSource;
  recurrenceRule?: CalendarRecurringRule;
};

export type CalendarDisplayItem = {
  id: string;
  calendarId: string;
  calendarLabel: string;
  calendarColor: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  itemType: "calendar_event" | "meal" | "prep";
  sourceModule: CalendarModuleSource;
  sourceCategory: CalendarFilterSource;
  notes: string;
  provider: CalendarProvider;
  linkedItemId: string;
  recurrenceRule?: CalendarRecurringRule;
  syncState: CalendarSyncState;
};

export type CalendarViewData = {
  calendars: CalendarDefinition[];
  connectedCalendars: ConnectedCalendar[];
  filterState: CalendarFilterState;
  filterPresets: CalendarFilterPreset[];
  items: CalendarDisplayItem[];
  sync: {
    providerStatus: IntegrationStatus;
    detail: string;
  };
};

export type GroceryCategory =
  | "Produce"
  | "Protein"
  | "Dairy"
  | "Frozen"
  | "Pantry"
  | "Bakery"
  | "Household"
  | "Other";

export type GroceryItem = {
  id: string;
  name: string;
  category: GroceryCategory;
  quantity: string;
  checked: boolean;
  source: string;
  notes: string;
  recipeIds: string[];
  updatedAt: string;
};

export type MoneyEventRecurrence = "once" | "weekly" | "monthly" | "yearly";
export type MoneyEventStatus = "complete" | "needs_review";

export type MoneyEvent = {
  id: string;
  title: string;
  amount: number;
  date: string;
  recurrence: MoneyEventRecurrence;
  account: string;
  category: string;
  notes: string;
  status: MoneyEventStatus;
  source: "manual" | "ynab" | "calendar_context" | "agent";
  ynabSync: "manual" | "disabled" | "explicit_opt_in";
  updatedAt: string;
};

export type YnabCalendarTitleFormat = "category_payee_amount" | "payee_amount" | "income_amount";
export type YnabCalendarLifecycle = "posted" | "scheduled";
export type YnabCalendarClearedState = "cleared" | "uncleared" | "reconciled" | "scheduled";
export type YnabCalendarDirection = "income" | "expense";
export type MoneyCalendarSyncState = "pending" | "calendar_synced" | "placeholder_created" | "placeholder_updated" | "finalized" | "cancelled";
export type MoneyCalendarOwnershipState = "planned_intent" | "ynab_authoritative";

export type YnabCalendarEvent = {
  id: string;
  syncKey: string;
  ynabTransactionId: string;
  ynabScheduledTransactionId: string;
  calendarEventId: string;
  calendarId: string;
  calendarName: string;
  title: string;
  date: string;
  amount: number;
  direction: YnabCalendarDirection;
  payee: string;
  category: string;
  account: string;
  lifecycle: YnabCalendarLifecycle;
  clearedState: YnabCalendarClearedState;
  pending: boolean;
  notes: string;
  sourceMetadata: {
    provider: "ynab";
    sourceOfTruth: "ynab";
    ownershipState: MoneyCalendarOwnershipState;
  };
  lastSyncedAt: string;
};

export type YnabTransactionSyncRecord = {
  id: string;
  plannedSpendingEventId: string;
  ynabScheduledTransactionId: string;
  ynabTransactionId: string;
  ynabCalendarEventId: string;
  syncKey: string;
  syncState: MoneyCalendarSyncState;
  ownershipState: MoneyCalendarOwnershipState;
  lastSyncedAt: string;
  plannedFingerprint: string;
  ynabPlaceholderFingerprint: string;
  ynabFinalFingerprint: string;
  ynabCalendarFingerprint: string;
  plannedEventDeleted: boolean;
};

export type CalendarSyncJobStatus = "success" | "warning" | "error" | "running";
export type CalendarSyncJobType = "ynab_output_sync" | "planned_spending_sync" | "full_money_sync";

export type CalendarSyncJob = {
  id: string;
  jobType: CalendarSyncJobType;
  provider: "ynab" | "google_calendar" | "jarbis";
  startedAt: string;
  completedAt: string;
  status: CalendarSyncJobStatus;
  itemCount: number;
  warnings: string[];
  errors: string[];
  notes: string;
};

export type YnabCalendarMapping = {
  calendarId: string;
  calendarName: string;
  titleFormat: YnabCalendarTitleFormat;
  sourceOfTruth: "ynab";
  writeBackEnabled: boolean;
  lastSyncedAt: string;
};

export type MoneyCalendarSettings = {
  ynabTransactionsCalendarName: string;
  ynabScheduledCalendarName: string;
  plannedSpendingCalendarName: string;
  titleFormat: YnabCalendarTitleFormat;
  writeBackEnabled: boolean;
  historicalMode: "all" | "since_date";
  historicalSinceDate: string;
};

export type MoneyCalendarDashboard = {
  settings: MoneyCalendarSettings;
  mapping: YnabCalendarMapping | null;
  mappings: YnabCalendarMapping[];
  items: YnabCalendarEvent[];
  records: YnabTransactionSyncRecord[];
  jobs: CalendarSyncJob[];
  lastSyncedAt: string;
  providerStatus: IntegrationStatus;
  providerDetail: string;
};

export type NetWorthAccountKind = "asset" | "liability";
export type NetWorthAccountCategory =
  | "cash"
  | "investment"
  | "retirement"
  | "real_estate"
  | "vehicle"
  | "credit_card"
  | "loan"
  | "mortgage"
  | "other";
export type NetWorthAccountSource = "manual";

export type NetWorthAccount = {
  id: string;
  name: string;
  category: NetWorthAccountCategory;
  kind: NetWorthAccountKind;
  balance: number;
  source: NetWorthAccountSource;
  note: string;
  lastUpdatedAt: string;
};

export type NetWorthSummary = {
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  assetCount: number;
  liabilityCount: number;
};

export type NetWorthSnapshot = {
  id: string;
  createdAt: string;
  summary: NetWorthSummary;
  accounts: NetWorthAccount[];
};

export type NetWorthData = {
  accounts: NetWorthAccount[];
  snapshots: NetWorthSnapshot[];
  updatedAt: string;
};

export type NetWorthDashboard = {
  accounts: NetWorthAccount[];
  snapshots: NetWorthSnapshot[];
  summary: NetWorthSummary;
  lastUpdatedAt: string;
};

export type FinancialAccountType = "asset" | "liability";
export type CFOImportProvider = "ynab" | "plaid" | "csv";
export type CFOAccountSource = "manual" | CFOImportProvider;
export type CFOAccountSyncState = "manual" | "mapped" | "synced" | "stale" | "error";
export type CFOAccountImportStrategy = "link_existing" | "create_managed" | "ignore";
export type CFOConnectionMode = "read_only_sync" | "manual_import";
export type DataSourceType = "manual" | "csv" | "ynab" | "plaid";
export type DataSourceSyncState = "never_synced" | "ready" | "connected" | "needs_attention" | "error" | "stale" | "mock";
export type ReconciliationStatus = "unmatched" | "suggested_match" | "matched" | "duplicate" | "conflict";
export type DataSourceMetadata = {
  sourceType: DataSourceType;
  sourceProvider: "manual" | CFOImportProvider;
  externalId: string;
  sourceOfTruth: "manual" | "imported_snapshot" | "synced_data";
  editableLocally: boolean;
  importedAt: string;
  lastSyncedAt: string;
  syncState: DataSourceSyncState;
  reconciliationStatus: ReconciliationStatus;
  matchedEntityId?: string;
};
export type FinancialAccountCategory =
  | "checking"
  | "savings"
  | "brokerage"
  | "retirement"
  | "credit_card"
  | "loan"
  | "mortgage"
  | "crypto"
  | "other";

export type CFOExternalAccountRef = {
  provider: CFOImportProvider;
  connectionId: string;
  externalAccountId: string;
  externalAccountName: string;
  externalAccountMask: string;
};

export type FinancialAccount = {
  id: string;
  name: string;
  accountType: FinancialAccountType;
  owner: string;
  institution: string;
  balance: number;
  category: FinancialAccountCategory;
  interestRate: number;
  notes: string;
  includeInNetWorth: boolean;
  source: CFOAccountSource;
  syncState: CFOAccountSyncState;
  externalRef?: CFOExternalAccountRef;
  dataSource?: DataSourceMetadata;
  lastBalanceSyncAt: string;
  lastTransactionSyncAt: string;
  updatedAt: string;
};

export type CFOAccountMapping = {
  id: string;
  provider: CFOImportProvider;
  externalAccountId: string;
  externalAccountName: string;
  externalAccountMask: string;
  targetAccountId: string;
  strategy: CFOAccountImportStrategy;
  status: "mapped" | "unmapped" | "ignored";
  reconciliationStatus: ReconciliationStatus;
  matchedEntityId?: string;
  lastSeenAt: string;
  lastImportedAt: string;
  notes: string;
};

export type CFOSyncConnection = {
  id: string;
  provider: CFOImportProvider;
  label: string;
  status: IntegrationStatus;
  syncMode: CFOConnectionMode;
  lastSyncAt: string;
  lastSuccessAt: string;
  notes: string;
};

export type FinancialPlanningEventType =
  | "custom"
  | "windfall"
  | "bonus_income"
  | "inheritance"
  | "large_expense"
  | "house_purchase"
  | "down_payment"
  | "mortgage_start"
  | "planned_debt_payoff"
  | "contribution_stop"
  | "contribution_increase"
  | "crypto_override";

export type FinancialPlanningEventRecurrence = "once" | "yearly";

export type FinancialPlanningEventCategory =
  | "income"
  | "expense"
  | "housing"
  | "debt"
  | "investment"
  | "crypto"
  | "custom";

export type FinancialPlanningEventImpactTarget = "cash" | "invested" | "retirement" | "crypto" | "debt" | "home";

export type FinancialPlanningEvent = {
  id: string;
  title: string;
  type: FinancialPlanningEventType;
  year: number;
  amount: number;
  recurrenceType: FinancialPlanningEventRecurrence;
  category: FinancialPlanningEventCategory;
  impactTarget: FinancialPlanningEventImpactTarget;
  notes: string;
  enabled: boolean;
  targetAccountIds: string[];
  scenarioId?: string;
};

export type CFOOneTimeEvent = FinancialPlanningEvent;

export type CFOContributionStopScope = "all" | "taxable" | "retirement";
export type CFODebtPayoffStrategy = "minimum" | "planned" | "aggressive";
export type CFOCryptoScenarioMode = "step_up" | "higher_growth" | "account_override";

export type ContributionStopPlan = {
  enabled: boolean;
  stopYear: number;
  scope: CFOContributionStopScope;
  reductionPercent: number;
};

export type SavingsGrowthPlan = {
  enabled: boolean;
  startYear: number;
  annualIncreaseRate: number;
  capAmount: number;
};

export type CryptoScenarioPlan = {
  enabled: boolean;
  targetYear: number;
  mode: CFOCryptoScenarioMode;
  targetValue: number;
  growthRateAfter: number;
  accountIds: string[];
  notes: string;
};

export type HousePurchasePlan = {
  enabled: boolean;
  purchaseYear: number;
  homePrice: number;
  downPaymentAmount: number;
  downPaymentPercent: number;
  useDownPaymentPercent: boolean;
  closingCosts: number;
  mortgageRate: number;
  mortgageTermYears: number;
  annualPropertyTax: number;
  annualInsurance: number;
  annualMaintenance: number;
  annualHoa: number;
  replaceAnnualRent: number;
  homeAppreciationRate: number;
  notes: string;
};

export type MortgagePlan = {
  principal: number;
  annualRate: number;
  termYears: number;
  monthlyPayment: number;
  annualPayment: number;
  annualPrincipalPaid: number;
  annualInterestPaid: number;
  remainingBalance: number;
};

export type CFORecurringCashflowType = "income" | "expense";
export type CFORecurringCashflowCadence = "monthly" | "quarterly" | "yearly";
export type CFORecurringCashflowTaxTreatment = "pretax" | "aftertax";
export type CFORecurringCashflowSource = "manual" | CFOImportProvider | "ynab_rule" | "plaid_stream" | "csv_template";

export type CFORecurringCashflowItem = {
  id: string;
  title: string;
  type: CFORecurringCashflowType;
  amount: number;
  cadence: CFORecurringCashflowCadence;
  category: string;
  startYear: number;
  endYear: number | null;
  annualGrowthRate: number;
  taxTreatment: CFORecurringCashflowTaxTreatment;
  source: CFORecurringCashflowSource;
  enabled: boolean;
  notes: string;
};

export type CFOContributionSourceType =
  | "taxable_savings"
  | "retirement_employee"
  | "retirement_employer"
  | "retirement_withdrawal";

export type CFOContributionSourceMapping = {
  id: string;
  accountId: string;
  sourceType: CFOContributionSourceType;
  allocationPercent: number;
  enabled: boolean;
  notes: string;
};

export type CFORetirementWithdrawalStrategy = "retirement_first" | "pro_rata";

export type CFORetirementWithdrawalPlan = {
  enabled: boolean;
  startYear: number;
  annualWithdrawalAmount: number;
  annualGrowthRate: number;
  inflationAdjusted: boolean;
  taxRate: number;
  strategy: CFORetirementWithdrawalStrategy;
  notes: string;
};

export type CFOMonthlyPlanSummary = {
  plannedMonthlyIncome: number;
  plannedMonthlyExpenses: number;
  plannedMonthlyNet: number;
  recurringIncomeCount: number;
  recurringExpenseCount: number;
};

export type CFOAssumptions = {
  annualGrossIncome: number;
  annualNetSavingsContribution: number;
  annualRetirementContribution: number;
  employerRetirementContribution: number;
  annualSpending: number;
  inflationRate: number;
  salaryGrowthRate: number;
  savingsGrowthRate: number;
  investmentReturnRate: number;
  retirementReturnRate: number;
  cashReturnRate: number;
  cryptoReturnRate: number;
  debtInterestRateAssumption: number;
  debtPayoffStrategy: CFODebtPayoffStrategy;
  annualDebtPaydown: number;
  targetFINumber: number;
  targetRetirementAge: number;
  projectionStartYear: number;
  projectionHorizonYears: number;
  currentAge: number;
  partnerAge: number;
  householdRetirementTargetYear: number;
  taxPlaceholderRate: number;
  capitalGainsTaxRate: number;
  retirementWithdrawalTaxRate: number;
  recurringCashflows: CFORecurringCashflowItem[];
  retirementWithdrawalPlan: CFORetirementWithdrawalPlan;
  planningEvents: FinancialPlanningEvent[];
  contributionStopPlan: ContributionStopPlan;
  savingsIncreasePlan: SavingsGrowthPlan;
  cryptoScenarioPlan: CryptoScenarioPlan;
  housePurchasePlan: HousePurchasePlan;
};

export type CFOScenario = {
  id: string;
  name: string;
  description: string;
  assumptions: CFOAssumptions;
  updatedAt: string;
};

export type CFOProjectionRow = {
  year: number;
  age: number | null;
  partnerAge: number | null;
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  cashSafeAssets: number;
  investedAssets: number;
  retirementAssets: number;
  cryptoAssets: number;
  homeAssetValue: number;
  otherAssets: number;
  debtBalance: number;
  mortgageBalance: number;
  annualGrossIncome: number;
  annualSpendingTarget: number;
  yearlyTaxableContribution: number;
  yearlyRetirementContribution: number;
  yearlyEmployerContribution: number;
  yearlyContributions: number;
  annualRecurringIncome: number;
  annualRecurringExpenses: number;
  annualTaxesEstimate: number;
  annualRetirementWithdrawalGross: number;
  annualRetirementWithdrawalNet: number;
  annualSurplus: number;
  annualHousingCost: number;
  annualMortgagePayment: number;
  monthlyNetPlan: number;
  fiTarget: number;
  fiProgress: number;
  debtFree: boolean;
  milestoneFlags: string[];
};

export type CFOTransactionCategorySummary = {
  category: string;
  inflow: number;
  outflow: number;
  net: number;
  transactionCount: number;
};

export type CFOTransactionSummary = {
  id: string;
  provider: "manual" | CFOImportProvider;
  accountId: string;
  periodKey: string;
  periodStart: string;
  periodEnd: string;
  inflow: number;
  outflow: number;
  net: number;
  transactionCount: number;
  categories: CFOTransactionCategorySummary[];
  updatedAt: string;
};

export type CFOCashflowSnapshot = {
  averageMonthlyInflow: number;
  averageMonthlyOutflow: number;
  averageMonthlyNet: number;
  latestMonthlyNet: number;
  coverageMonths: number;
  updatedAt: string;
};

export type FinancialTransactionType = "income" | "expense" | "transfer" | "adjustment";
export type FinancialTransactionSourceType = "manual" | "imported" | "synced" | "derived";

export type FinancialTransaction = {
  id: string;
  date: string;
  description: string;
  amount: number;
  category: string;
  accountId?: string;
  transactionType: FinancialTransactionType;
  sourceType: FinancialTransactionSourceType;
  notes: string;
  tags: string[];
};

export type TransactionSummary = {
  periodKey: string;
  periodType: "monthly" | "yearly";
  inflow: number;
  outflow: number;
  net: number;
  transactionCount: number;
};

export type CategoryRollup = {
  periodKey: string;
  periodType: "monthly" | "yearly";
  category: string;
  direction: "income" | "expense";
  total: number;
  transactionCount: number;
  sourceLabel: string;
};

export type AllocationBreakdownItem = {
  label: string;
  value: number;
  share: number;
};

export type AllocationSnapshot = {
  byAssetGroup: AllocationBreakdownItem[];
  byCategory: AllocationBreakdownItem[];
  byOwner: AllocationBreakdownItem[];
  byInstitution: AllocationBreakdownItem[];
  includedVsExcluded: AllocationBreakdownItem[];
  investableAllocation: AllocationBreakdownItem[];
  liabilitiesShare: number;
};

export type ContributionPlanFrequency = "monthly" | "quarterly" | "yearly";
export type ContributionPlanCategory =
  | "taxable_brokerage"
  | "401k_employee"
  | "employer_match"
  | "ira"
  | "hsa"
  | "cash_reserve"
  | "debt_paydown"
  | "crypto"
  | "other";

export type ContributionPlanEntry = {
  id: string;
  name: string;
  destinationType: string;
  destinationAccountId?: string;
  amount: number;
  frequency: ContributionPlanFrequency;
  contributionCategory: ContributionPlanCategory;
  taxTreatment?: "pretax" | "aftertax";
  employerContribution?: boolean;
  startDate: string;
  endDate?: string;
  notes: string;
};

export type HouseholdFinanceEventSourceType = "manual" | "imported" | "synced" | "derived";
export type HouseholdFinanceEventType =
  | "house_purchase"
  | "child_expense"
  | "tuition"
  | "car_purchase"
  | "debt_payoff"
  | "salary_increase"
  | "bonus"
  | "inheritance"
  | "renovation"
  | "relocation"
  | "retirement"
  | "custom";

export type HouseholdFinanceEvent = {
  id: string;
  title: string;
  eventType: HouseholdFinanceEventType;
  eventYear: number;
  eventDate?: string;
  amount?: number;
  category: string;
  projectionImpactType: FinancialPlanningEventImpactTarget;
  notes: string;
  enabled: boolean;
  scenarioId?: string;
  sourceType: HouseholdFinanceEventSourceType;
};

export type DataSyncJobStatus = "success" | "warning" | "error" | "running" | "mock";
export type DataSyncJobType = "csv_import" | "sync" | "manual_refresh" | "validation";

export type DataSyncJob = {
  id: string;
  jobType: DataSyncJobType;
  provider: "manual" | CFOImportProvider;
  startedAt: string;
  completedAt: string;
  status: DataSyncJobStatus;
  itemCount: number;
  warnings: string[];
  errors: string[];
  notes: string;
};

export type ProviderAccountMapping = CFOAccountMapping;

export type ProviderTransactionMapping = {
  id: string;
  provider: CFOImportProvider;
  externalTransactionId: string;
  targetTransactionId?: string;
  reconciliationStatus: ReconciliationStatus;
  matchedEntityId?: string;
  notes: string;
};

export type PlanningInsight = {
  id: string;
  title: string;
  detail: string;
  tone: "neutral" | "positive" | "watch";
  sourceLabel: string;
};

export type ScenarioDecisionComparison = {
  id: string;
  title: string;
  description: string;
  scenarioIds: string[];
};

export type FinancialGoalFundingSource =
  | "liquid_assets"
  | "invested_assets"
  | "retirement_assets"
  | "net_worth";

export type FinancialGoalType = "custom" | "emergency_fund" | "down_payment" | "retirement" | "debt_free";

export type FinancialGoal = {
  id: string;
  name: string;
  targetAmount: number;
  targetYear: number;
  fundingSource: FinancialGoalFundingSource;
  goalType: FinancialGoalType;
  notes: string;
};

export type ScenarioComparisonSummary = {
  scenarioId: string;
  name: string;
  projectedNetWorth: number;
  projectedInvestedAssets: number;
  projectedRetirementAssets: number;
  projectedCashAssets: number;
  projectedCryptoAssets: number;
  projectedDebtBalance: number;
  fiYear: number | null;
  coastFiYear: number | null;
  debtFreeYear: number | null;
  targetReachedYear: number | null;
  differingAssumptions: string[];
  milestoneCount: number;
};

export type CFOData = {
  accounts: FinancialAccount[];
  accountMappings: CFOAccountMapping[];
  contributionSourceMappings: CFOContributionSourceMapping[];
  syncConnections: CFOSyncConnection[];
  transactions: FinancialTransaction[];
  transactionSummaries: CFOTransactionSummary[];
  cashflowSnapshot: CFOCashflowSnapshot;
  contributionPlans: ContributionPlanEntry[];
  householdFinanceEvents: HouseholdFinanceEvent[];
  syncJobs: DataSyncJob[];
  activeScenarioId: string;
  scenarios: CFOScenario[];
  goals: FinancialGoal[];
  updatedAt: string;
};

export type CFOSnapshot = {
  totalNetWorth: number;
  totalAssets: number;
  totalLiabilities: number;
  monthlySavingsEstimate: number;
  fiProgress: number;
  manualAccountCount: number;
  syncedAccountCount: number;
  mappedAccountCount: number;
  cashSafeAssets: number;
  investedAssets: number;
  retirementAssets: number;
  cryptoAssets: number;
  cashflowAverageNet: number;
  cashflowCoverageMonths: number;
  monthlyPlan: CFOMonthlyPlanSummary;
  contributionMappingCount: number;
  transactionSummary: {
    monthly: TransactionSummary[];
    yearly: TransactionSummary[];
    topExpenseCategories: CategoryRollup[];
    topIncomeCategories: CategoryRollup[];
    monthlyExpenseCategories: CategoryRollup[];
    annualExpenseCategories: CategoryRollup[];
    monthlyIncomeCategories: CategoryRollup[];
    recentTransactions: FinancialTransaction[];
    accountSummaries: Array<{
      accountId: string;
      label: string;
      inflow: number;
      outflow: number;
      net: number;
    }>;
  };
  allocationSnapshot: AllocationSnapshot;
  contributionPlanSummary: {
    annualTotal: number;
    byCategory: AllocationBreakdownItem[];
    plannedVsAssumptions: Array<{
      label: string;
      planned: number;
      assumed: number;
      delta: number;
    }>;
  };
  householdTimeline: {
    upcoming: HouseholdFinanceEvent[];
    activeCount: number;
  };
  reconciliationSummary: {
    accounts: Array<{
      accountId: string;
      name: string;
      sourceType: DataSourceType;
      sourceOfTruth: DataSourceMetadata["sourceOfTruth"];
      editableLocally: boolean;
      syncState: DataSourceSyncState;
      reconciliationStatus: ReconciliationStatus;
      importedAt: string;
      lastSyncedAt: string;
      matchedEntityId?: string;
    }>;
    duplicateCandidates: Array<{
      accountId: string;
      name: string;
      matchLabel: string;
      reason: string;
    }>;
  };
  syncJobSummary: {
    recentJobs: DataSyncJob[];
    lastCompletedAt: string;
  };
  planningInsights: PlanningInsight[];
  decisionComparisons: ScenarioDecisionComparison[];
  totalsByCategory: Array<{
    category: FinancialAccountCategory;
    value: number;
  }>;
  goals: Array<{
    goal: FinancialGoal;
    currentValue: number;
    progress: number;
    targetReachedYear: number | null;
    status: "on_track" | "needs_attention" | "reached";
  }>;
  scenarioSummaries: ScenarioComparisonSummary[];
};

export type CFOSyncProviderStatus = {
  provider: CFOImportProvider;
  label: string;
  status: IntegrationStatus;
  syncMode: CFOConnectionMode;
  detail: string;
  nextStep: string;
  lastSyncAt: string;
  syncedAccountCount: number;
  mappedAccountCount: number;
  transactionSummaryCount: number;
};

export type CFOSyncFoundation = {
  providers: CFOSyncProviderStatus[];
  manualAccountCount: number;
  syncedAccountCount: number;
  mappedAccountCount: number;
  transactionSummaryCount: number;
  cashflowSnapshot: CFOCashflowSnapshot;
};

export type StreamingTitleType = "movie" | "show";
export type StreamingTitleStatus = "watchlist" | "in_progress" | "watched" | "dropped";
export type StreamingTitlePriority = "low" | "medium" | "high";
export type StreamingSourceType = "manual" | "mock" | "synced";

export type StreamingWatchProgress = {
  seasonsWatched: number;
  currentSeason: number;
  currentEpisode: number;
  progressNotes: string;
  lastWatchedAt: string;
};

export type StreamingTitle = {
  id: string;
  title: string;
  type: StreamingTitleType;
  year: number;
  genres: string[];
  provider: string;
  status: StreamingTitleStatus;
  externalRating: string;
  userRating: number;
  liked: boolean | null;
  priority: StreamingTitlePriority;
  notes: string;
  watchProgress: StreamingWatchProgress;
  rewatch: boolean;
  dateAdded: string;
  dateWatched: string;
  sourceType: StreamingSourceType;
};

export type StreamingPreference = {
  favoriteGenres: string[];
  preferredProviders: string[];
  preferredTypes: StreamingTitleType[];
  minimumYear: number;
  minimumRating: number;
};

export type StreamingRecommendation = {
  id: string;
  title: string;
  type: StreamingTitleType;
  year: number;
  genres: string[];
  provider: string;
  reason: string;
  matchScore: number;
  sourceType: StreamingSourceType;
};

export type StreamingProvider = {
  key: "tmdb" | "watchmode" | "omdb";
  label: string;
  status: IntegrationStatus;
  detail: string;
  capabilities: string[];
};

export type StreamingReleaseItem = {
  id: string;
  title: string;
  type: StreamingTitleType;
  year: number;
  genres: string[];
  provider: string;
  releaseDate: string;
  notes: string;
  sourceType: StreamingSourceType;
};

export type StreamingDiscoverItem = {
  id: string;
  title: string;
  type: StreamingTitleType;
  year: number;
  genres: string[];
  provider: string;
  externalRating: string;
  notes: string;
  sourceType: StreamingSourceType;
};

export type StreamingData = {
  titles: StreamingTitle[];
  preferences: StreamingPreference;
  updatedAt: string;
};

export type StreamingDashboard = {
  data: StreamingData;
  providers: StreamingProvider[];
  recommendations: StreamingRecommendation[];
  discover: StreamingDiscoverItem[];
  releases: StreamingReleaseItem[];
};

export type IntegrationStatus = "connected" | "not_connected" | "mock" | "coming_soon";

export type IntegrationField = {
  key: string;
  label: string;
  value: string;
  type: "text" | "password" | "url" | "checkbox";
  placeholder?: string;
};

export type IntegrationConfig = {
  id: string;
  key: string;
  label: string;
  status: IntegrationStatus;
  description: string;
  fields: IntegrationField[];
  lastTestedAt: string;
};

export type SettingsData = {
  general: {
    assistantName: string;
    timezone: string;
    weekStartsOn: string;
  };
  agents: {
    home: boolean;
    cooking: boolean;
    finance: boolean;
    grocery: boolean;
    entertainment: boolean;
    planner: boolean;
  };
  storage: {
    mode: string;
    dataRoot: string;
  };
  notifications: NotificationPreferences;
  integrations: IntegrationConfig[];
};

export type FeatureFlagSource = "default" | "stored" | "env";

export type FeatureFlagDefinition = {
  key: string;
  description: string;
  scope: string;
  defaultEnabled: boolean;
};

export type FeatureFlagRecord = {
  key: string;
  description: string;
  enabled: boolean;
  scope: string;
  updatedAt: string;
};

export type FeatureFlagUpdateInput = {
  key: string;
  enabled: boolean;
};

export type ResolvedFeatureFlag = FeatureFlagRecord & {
  defaultEnabled: boolean;
  source: FeatureFlagSource;
  envVarName: string;
};

export type ObsidianConfigSource = "default" | "settings" | "env";

export type ObsidianFolderKey =
  | "system"
  | "builds"
  | "knowledge"
  | "finance"
  | "home"
  | "groceries"
  | "travel"
  | "health"
  | "ideas";

export type ResolvedObsidianConfig = {
  enabled: boolean;
  vaultPath: string;
  jarbisRoot: string;
  source: ObsidianConfigSource;
  configured: boolean;
};

export type ObsidianExportResult = {
  status: "written" | "skipped";
  folderKey: ObsidianFolderKey;
  absolutePath: string;
  relativePath: string;
  filename: string;
  reason?: string;
};

export type ObsidianNoteMetadataValue = string | boolean;

export type ObsidianNoteMetadata = Record<string, ObsidianNoteMetadataValue>;

export type ObsidianStoredNoteReference = {
  folderKey: ObsidianFolderKey;
  relativePath: string;
  filename: string;
  exportedAt: string;
};

export type ObsidianNoteSummary = {
  title: string;
  relativePath: string;
  folder: string;
  metadata: ObsidianNoteMetadata;
  snippet: string;
  updatedAt: string;
};

export type ObsidianNoteDetail = ObsidianNoteSummary & {
  absolutePath: string;
  content: string;
  body: string;
};

export type ObsidianNoteSearchResult = {
  title: string;
  relativePath: string;
  folder: string;
  matchedSnippet: string;
  metadata: ObsidianNoteMetadata;
  updatedAt: string;
};

export type JarbisDomainAgentMode =
  | "finance"
  | "groceries_receipts"
  | "housing_home"
  | "yard_garden"
  | "entertainment_streaming"
  | "calendar_tasks"
  | "email_comms"
  | "travel"
  | "meal_planning";

export type JarbisAgentMode = "builder" | JarbisDomainAgentMode;

export type JarbisAgentSystemName =
  | "jarbis_core"
  | "comms_agent"
  | "calendar_agent"
  | "task_agent"
  | "finance_agent"
  | "homeops_agent"
  | "provisioning_agent"
  | "groundskeeper_agent"
  | "leisure_agent"
  | "memory_agent"
  | "guardian_agent";

export type JarbisAgentRegistryEntry = {
  systemName: JarbisAgentSystemName;
  displayName: string;
  domain: string;
  responsibilities: string[];
  allowedTools: string[];
  handoffTargets: JarbisAgentSystemName[];
  orchestratorModes?: JarbisAgentMode[];
  sharedEngines?: JarbisSharedEngine[];
};

export type JarbisModuleDefinition = {
  key: JarbisModuleKey;
  label: string;
  href: string;
  description: string;
  leadAgentSystemName: JarbisAgentSystemName;
  supportingAgentSystemNames: JarbisAgentSystemName[];
  sharedEngines: JarbisSharedEngine[];
  routePrefixes: string[];
  navBadge?: string;
};

export type JarbisAgentModeDefinition = {
  mode: JarbisDomainAgentMode;
  name: string;
  purpose: string;
  coreResponsibilities: string[];
  keyIntegrations: string[];
  majorEntities: string[];
  exampleUserRequests: string[];
  sourceOfTruthRules: string[];
  privacyConsiderations: string[];
};

export type JarbisAgentModeContract = {
  mode: JarbisAgentMode;
  label: string;
  description: string;
  routeEntryPoints: string[];
  serviceEntryPoints: string[];
  modelEntryPoints: string[];
  uiEntryPoints: string[];
  implemented: boolean;
  definition?: JarbisAgentModeDefinition;
  ownerAgentSystemName?: JarbisAgentSystemName;
  ownerAgentDisplayName?: string;
};

export type OrchestratorMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type OrchestratorRequest = {
  message: string;
  history?: OrchestratorMessage[];
};

export type OrchestratorModeMatch = {
  mode: JarbisAgentMode;
  score: number;
  matchedTerms: string[];
  reasons: string[];
};

export type OrchestratorAgentAssignment = {
  systemName: JarbisAgentSystemName;
  displayName: string;
  reason: string;
};

export type OrchestratorRouteDecision = {
  request: string;
  primaryMode: JarbisAgentMode;
  secondaryModes: JarbisAgentMode[];
  matches: OrchestratorModeMatch[];
  usedFallback: boolean;
  multiAgentSuggested: boolean;
  summary: string;
  contracts: JarbisAgentModeContract[];
  primaryAgent: OrchestratorAgentAssignment;
  supportingAgents: OrchestratorAgentAssignment[];
};

export type RepoInspectorTopLevelFolder = {
  name: string;
  path: string;
  description: string;
};

export type RepoInspectorModule = {
  name: string;
  category: "frontend" | "backend" | "storage" | "integrations" | "automation" | "legacy";
  summary: string;
  paths: string[];
};

export type RepoInspectorLocations = {
  frontend: string[];
  backend: string[];
  storage: string[];
  integrations: string[];
  routes: string[];
  services: string[];
  dataModels: string[];
  scheduledJobs: string[];
  uiPages: string[];
  uiComponents: string[];
};

export type RepoInspectorArchitectureSummary = {
  frontend: string;
  backend: string;
  storage: string;
  integrations: string;
  likelyInsertionPoints: {
    routes: string[];
    services: string[];
    dataModels: string[];
    scheduledJobs: string[];
    uiPages: string[];
    uiComponents: string[];
  };
};

export type RepoInspectorOutput = {
  generatedAt: string;
  projectRoot: string;
  topLevelFolders: RepoInspectorTopLevelFolder[];
  majorModules: RepoInspectorModule[];
  locations: RepoInspectorLocations;
  configFiles: string[];
  architectureSummary: RepoInspectorArchitectureSummary;
  compactSummary: string;
};

export type ProjectSummary = {
  id: string;
  title: string;
};

export type DashboardMetric = {
  label: string;
  value: string;
  detail: string;
};

export type QuickAction = {
  title: string;
  detail: string;
  href: string;
};

export type AssistantSuggestion = {
  title: string;
  detail: string;
  href: string;
};

export type ActivePlanSummary = {
  title: string;
  detail: string;
};

export type HomeSnapshot = {
  metrics: DashboardMetric[];
  quickActions: QuickAction[];
  assistantSuggestions: AssistantSuggestion[];
  pendingApprovals: string[];
  activePlans: ActivePlanSummary[];
  assistantBrief: {
    summary: string;
    source: "ollama" | "fallback";
    model: string;
    focusItems: Array<{
      title: string;
      detail: string;
      level: "high" | "medium";
    }>;
  };
  assistantStatus: {
    provider: string;
    status: IntegrationStatus;
    detail: string;
  };
};

export type EmailPipelineActionType = "reply" | "follow_up" | "schedule" | "pay" | "review" | "information";
export type EmailPipelineApprovalStatus = "not_required" | "required" | "blocked";
export type EmailReminderDraftKind = "reminder" | "calendar_event";
export type EmailReminderDraftStatus = "draft" | "review_required" | "blocked";

export type InboundEmailPayload = {
  id?: string;
  provider?: string;
  messageId?: string;
  sender: string;
  subject: string;
  receivedAt: string;
  htmlBody: string;
  textBody: string;
};

export type ParsedInboundEmail = {
  sender: string;
  subject: string;
  receivedAt: string;
  plainSummary: string;
  actionRequired: boolean;
  actionType: EmailPipelineActionType;
  proposedTaskTitle: string;
  proposedDueDate: string;
  proposedDueTime: string;
  reminderNeeded: boolean;
  calendarEventNeeded: boolean;
  amount: string;
  confidenceScore: number;
  needsReview: boolean;
  parsedBody: string;
  sourceFormat: "html" | "text";
  eisenhower: EisenhowerClassificationResult;
};

export type EmailPipelineAgentDecision = {
  agentSystemName: JarbisAgentSystemName;
  agentDisplayName: string;
  step: string;
  decision: string;
  createdAt: string;
};

export type EmailTaskArtifact = {
  id: string;
  taskId: string;
  title: string;
  status: TaskStatus;
  dueAt: string;
  dueDate: string;
  reminderAt: string;
  needsReview: boolean;
  eisenhower: EisenhowerClassificationResult;
};

export type EmailReminderArtifact = {
  id: string;
  emailId: string;
  linkedTaskId: string;
  title: string;
  draftKind: EmailReminderDraftKind;
  status: EmailReminderDraftStatus;
  scheduledFor: string;
  dateOnly: boolean;
  confidenceScore: number;
  blockedReason: string;
  eisenhower: EisenhowerClassificationResult;
};

export type EisenhowerQuadrant = "do" | "schedule" | "delegate" | "eliminate";

export type EisenhowerClassificationInput = {
  id?: string;
  title: string;
  notes?: string;
  project?: string;
  dueDate?: string;
  reminderAt?: string;
  sourceContext?: string;
  senderImportance?: number;
  actionRequiredConfidence?: number;
  financialRisk?: boolean;
  projectRisk?: boolean;
  priorityOverride?: "urgent" | "important" | "defer";
};

export type EisenhowerClassificationResult = {
  urgent: boolean;
  important: boolean;
  quadrant: EisenhowerQuadrant;
  label: "Urgent + Important" | "Not Urgent + Important" | "Urgent + Not Important" | "Not Urgent + Not Important";
  rationale: string;
  score: number;
  source: "ollama" | "heuristic";
  model?: string;
};

export type PrioritizedTaskRecommendation = {
  id: string;
  title: string;
  quadrant: EisenhowerQuadrant;
  rationale: string;
  score: number;
};

export type EmailPipelineApproval = {
  status: EmailPipelineApprovalStatus;
  requestedBy: JarbisAgentSystemName;
  blockerReasons: string[];
};

export type EmailProcessingRecord = {
  id: string;
  rawEmail: InboundEmailPayload;
  parsedEmail: ParsedInboundEmail;
  tasks: EmailTaskArtifact[];
  reminderDrafts: EmailReminderArtifact[];
  agentDecisions: EmailPipelineAgentDecision[];
  approval: EmailPipelineApproval;
  createdAt: string;
  updatedAt: string;
  processingStartedAt: string;
  processingCompletedAt: string;
};

export type DecisionActionSource = "simulation_plan" | "home_affordability" | "retirement_guide";
export type DecisionActionMode = "apply_plan" | "create_task" | "schedule_reminder" | "dismiss" | "remind_me_later" | "ignore";
export type DecisionActionState = "accepted" | "dismissed" | "ignored" | "scheduled_later";

export type DecisionRecommendation = {
  id: string;
  label: string;
  detail: string;
};

export type DecisionGeneratedAction = {
  id: string;
  recommendationId: string;
  kind: "task" | "reminder" | "calendar_draft";
  title: string;
  detail: string;
  scheduledFor: string;
  followUpSummary: string;
  requiresApproval: boolean;
  approvalReason: string;
};

export type DecisionTaskArtifact = {
  id: string;
  recommendationId: string;
  taskId: string;
  title: string;
  status: TaskStatus;
  dueAt: string;
  dueDate: string;
  reminderAt: string;
  eisenhower?: EisenhowerClassificationResult;
};

export type DecisionReminderArtifact = {
  id: string;
  recommendationId: string;
  linkedTaskId: string;
  title: string;
  draftKind: EmailReminderDraftKind;
  status: EmailReminderDraftStatus;
  scheduledFor: string;
  dateOnly: boolean;
  blockedReason: string;
};

export type DecisionActionRecord = {
  id: string;
  source: DecisionActionSource;
  sourceLabel: string;
  agentSystemName: JarbisAgentSystemName;
  agentDisplayName: string;
  engine: JarbisSharedEngine;
  mode: DecisionActionMode;
  state: DecisionActionState;
  decisionSummary: string;
  recommendations: DecisionRecommendation[];
  generatedActions: DecisionGeneratedAction[];
  tasks: DecisionTaskArtifact[];
  reminderDrafts: DecisionReminderArtifact[];
  agentDecisions: EmailPipelineAgentDecision[];
  approval: EmailPipelineApproval;
  linkedTaskIds: string[];
  linkedReminderIds: string[];
  createdAt: string;
  updatedAt: string;
};

export type EmailMemoryStore = {
  records: EmailProcessingRecord[];
  engineDecisions: AgentEngineDecisionRecord[];
  decisionActions: DecisionActionRecord[];
  updatedAt: string;
};

export type AgentEngineDecisionRecord = {
  id: string;
  agentSystemName: JarbisAgentSystemName;
  agentDisplayName: string;
  engine: JarbisSharedEngine;
  moduleKey: JarbisModuleKey;
  action: string;
  summary: string;
  inputSummary: string;
  outputSummary: string;
  createdAt: string;
  relatedRecordId?: string;
  relatedTaskId?: string;
  relatedRoute?: string;
};

export type ProcessInboundEmailRequest = {
  email: InboundEmailPayload;
  approvals?: {
    allowOutbound?: boolean;
    allowCalendarWrites?: boolean;
    allowDestructive?: boolean;
  };
};

export type ProcessInboundEmailResult = {
  record: EmailProcessingRecord;
  orchestrator: {
    systemName: JarbisAgentSystemName;
    displayName: string;
  };
  agents: Array<{
    systemName: JarbisAgentSystemName;
    displayName: string;
  }>;
};

export type BuilderBuildRequest = {
  title: string;
  featureRequest: string;
  context: string;
  goals: string[];
  constraints: string[];
  requestedBy: string;
};

export type BuilderProviderKey = "deterministic" | "ollama" | "openai";
export type BuilderProviderSelectionSource = "explicit" | "env" | "settings" | "default";
export type BuilderProviderConfig = {
  preferredProvider: BuilderProviderKey;
  fallbackProvider: BuilderProviderKey;
  source: BuilderProviderSelectionSource;
  ollamaConfigured: boolean;
  openaiConfigured: boolean;
};

export type ExecutionProviderKey = "codex_cli" | "ollama" | "openai";
export type ExecutionProviderSelectionSource = "explicit" | "env" | "settings" | "default";
export type ExecutionProviderConfig = {
  preferredProvider: ExecutionProviderKey;
  source: ExecutionProviderSelectionSource;
  model: string;
  codexCliPath: string;
  ollamaConfigured: boolean;
  openaiConfigured: boolean;
};

export type BuilderPlanPriority = "low" | "medium" | "high";
export type BuilderRequestStatus = "new" | "planning" | "planned" | "archived";
export type BuilderCodexPromptVariant = "implementation" | "backend" | "frontend" | "migration" | "bugfix";

export type BuilderCreateRequestInput = {
  title: string;
  description: string;
  status: BuilderRequestStatus;
  priority: BuilderPlanPriority;
  requestedBy: string;
  domain: string;
  notes: string;
  context: string;
  goals: string[];
  constraints: string[];
};

export type BuilderImpactedSystem = {
  key: string;
  label: string;
  reason: string;
  existingModules: string[];
};

export type BuilderArchitectureComponent = {
  name: string;
  responsibility: string;
  insertionPoints: string[];
};

export type BuilderReuseOpportunity = {
  title: string;
  summary: string;
  sourceFiles: string[];
  rationale: string;
};

export type BuilderPlanChange = {
  title: string;
  summary: string;
  details: string[];
  touchedAreas: string[];
  priority: BuilderPlanPriority;
};

export type BuilderImplementationStep = {
  order: number;
  title: string;
  summary: string;
  touchedAreas: string[];
  dependsOn: string[];
};

export type BuilderFileTaskAction = "create" | "update" | "review";

export type BuilderFileTask = {
  path: string;
  action: BuilderFileTaskAction;
  summary: string;
};

export type BuilderPlanIssue = {
  type: "risk" | "edge_case";
  title: string;
  description: string;
  mitigation?: string;
};

export type BuilderPlanTestCase = {
  layer: "unit" | "integration" | "manual";
  area: string;
  scenario: string;
};

export type BuilderQaChecklistSectionKey =
  | "happy_path_tests"
  | "error_path_tests"
  | "edge_cases"
  | "data_validation_checks"
  | "ui_checks"
  | "integration_checks"
  | "logging_checks"
  | "rollback_fallback_checks";

export type BuilderQaChecklistSection = {
  key: BuilderQaChecklistSectionKey;
  title: string;
  items: string[];
};

export type BuilderQaChecklist = {
  summary: string;
  sections: BuilderQaChecklistSection[];
};

export type BuilderDocumentationNotes = {
  summary: string;
  whatFeatureWasAdded: string;
  newEnvVars: string[];
  setupMigrationSteps: string[];
  newRoutesEndpoints: string[];
  newPagesViews: string[];
  newCollectionsModels: string[];
  localTestingSteps: string[];
  knownLimitations: string[];
};

export type BuilderArtifactKind = "codex_prompt" | "qa_checklist" | "documentation_notes";

export type BuilderGeneratedArtifacts = {
  codexPrompt: string;
  qaChecklist?: BuilderQaChecklist;
  documentationNotes?: BuilderDocumentationNotes;
  obsidianNote?: ObsidianStoredNoteReference;
};

export type BuilderBuildPlan = {
  featureRequest: BuilderBuildRequest & {
    title: string;
  };
  goal: string;
  systemsImpacted: BuilderImpactedSystem[];
  reuseOpportunities: BuilderReuseOpportunity[];
  proposedArchitecture: {
    summary: string;
    components: BuilderArchitectureComponent[];
    decisionNotes: string[];
  };
  dataModelChanges: BuilderPlanChange[];
  apiServiceChanges: BuilderPlanChange[];
  uiChanges: BuilderPlanChange[];
  automationJobs: BuilderPlanChange[];
  implementationPlan: BuilderImplementationStep[];
  fileLevelTaskList: BuilderFileTask[];
  risksEdgeCases: BuilderPlanIssue[];
  testPlan: BuilderPlanTestCase[];
  qaChecklist?: BuilderQaChecklist;
  documentationNotes?: BuilderDocumentationNotes;
  acceptanceCriteria: string[];
  codexPrompt: string;
  metadata: {
    generatedAt: string;
    provider: string;
    model: string;
    promptVersion: string;
    usedFallback: boolean;
    notes: string[];
  };
  extensions?: Record<string, unknown>;
};

export type BuilderStoredRequest = {
  id: string;
  title: string;
  description: string;
  status: BuilderRequestStatus;
  priority: BuilderPlanPriority;
  requestedBy: string;
  domain: string;
  notes: string;
  requestPayload: BuilderBuildRequest;
  createdAt: string;
  updatedAt: string;
};

export type BuilderStoredPlan = {
  id: string;
  buildRequestId: string;
  requestTitle: string;
  domain: string;
  summary: string;
  architecture: BuilderBuildPlan["proposedArchitecture"];
  phasedPlan: BuilderImplementationStep[];
  codexPrompt: string;
  artifacts: BuilderGeneratedArtifacts;
  risks: BuilderPlanIssue[];
  acceptanceCriteria: string[];
  planPayload: BuilderBuildPlan;
  latestRunSummary?: BuilderAgentRunSummary;
  createdAt: string;
  updatedAt: string;
};

export type BuilderAgentRunSummary = {
  id: string;
  buildRequestId: string;
  buildPlanId: string;
  requestTitle: string;
  domain: string;
  summary: string;
  provider: string;
  model: string;
  artifactKinds: BuilderArtifactKind[];
  changedAreas: string[];
  outstandingWork: string[];
  generatedAt: string;
  updatedAt: string;
};

export type ExecutionAgentChangedFile = {
  path: string;
  beforeStatus: string;
  afterStatus: string;
};

export type ExecutionAgentResult = {
  buildRequestId: string;
  planId: string;
  prompt: string;
  provider: string;
  model: string;
  workspaceBackupPath?: string;
  changedFiles: ExecutionAgentChangedFile[];
  summary: string;
  commitPending: boolean;
  autoCommitted: false;
  completedAt: string;
  output: string;
};

export type ExecutionAgentRequestInput = {
  model?: string;
};

export type BackupActor =
  | "builder"
  | "obsidian_export"
  | "execution_agent"
  | "manual_update"
  | "persistence"
  | "feature_flags"
  | "restore";

export type BackupContentType =
  | "file"
  | "json_document"
  | "json_record"
  | "markdown"
  | "git_patch"
  | "untracked_file"
  | "workspace_snapshot";

export type BackupEntry = {
  id: string;
  backupPath: string;
  contentPath: string;
  createdAt: string;
  actor: BackupActor | string;
  reason: string;
  contentType: BackupContentType | string;
  originalPath?: string;
  recordScope?: string;
  recordId?: string;
  checksum?: string;
  sizeBytes?: number;
  metadata?: Record<string, unknown>;
};

export type BackupRestoreResult = {
  restored: boolean;
  backupPath: string;
  restoredTo: string;
  restoredAt: string;
  createdSafetyBackup?: string;
};

export type BuilderKnowledgeSnapshot = {
  recentPlans: BuilderStoredPlan[];
  pendingRequests: BuilderStoredRequest[];
  recentRunSummaries: BuilderAgentRunSummary[];
};
