import { getIntegrationByKey, getResolvedSettings } from "@/lib/server/config";
import type {
  CFOData,
  CFOImportProvider,
  CFOTransactionSummary,
  CFOSyncConnection,
  CFOSyncFoundation,
  CFOSyncProviderStatus,
  IntegrationStatus,
  SettingsData,
} from "@/lib/types";

type CFOImportPreviewAccount = {
  externalAccountId: string;
  name: string;
  mask: string;
  institution: string;
  balance: number;
};

type CFOImportPreviewResult = {
  provider: CFOImportProvider;
  accounts: CFOImportPreviewAccount[];
  transactionSummaries: CFOTransactionSummary[];
  message: string;
};

type CFOImportRunResult = {
  provider: CFOImportProvider;
  importedAccounts: number;
  linkedAccounts: number;
  importedTransactionSummaries: number;
  message: string;
};

type CFOImportAdapterContext = {
  settings: SettingsData;
  data: CFOData;
  connection: CFOSyncConnection;
};

type CFOImportAdapter = {
  provider: CFOImportProvider;
  label: string;
  syncMode: CFOSyncConnection["syncMode"];
  describe(context: CFOImportAdapterContext): CFOSyncProviderStatus;
  previewAccounts(context: CFOImportAdapterContext): Promise<CFOImportPreviewResult>;
  importAccounts(context: CFOImportAdapterContext): Promise<CFOImportRunResult>;
  refreshCashflow(context: CFOImportAdapterContext): Promise<CFOTransactionSummary[]>;
};

function buildStatusDetail(status: IntegrationStatus, provider: CFOImportProvider) {
  if (provider === "csv") {
    return "Manual file import boundary is ready for a future parser and upload route.";
  }

  if (status === "connected") {
    return "Configuration is in place. The import layer can attach real provider calls without changing the CFO document shape.";
  }

  if (status === "coming_soon") {
    return "Settings and mapping boundaries are ready, but live sync is not wired yet.";
  }

  if (status === "mock") {
    return "The service boundary is scaffolded for later implementation.";
  }

  return "Connect this provider in Settings before enabling account or cashflow import.";
}

function buildNextStep(status: IntegrationStatus, provider: CFOImportProvider) {
  if (provider === "csv") {
    return "Wire a CSV upload route to this adapter when you are ready to import statements.";
  }

  if (status === "connected") {
    return "Implement provider-specific account preview and transaction pull logic behind this adapter.";
  }

  return `Finish ${provider.toUpperCase()} configuration in Settings, then attach the live import calls here.`;
}

function buildProviderStatus(
  connection: CFOSyncConnection,
  status: IntegrationStatus,
  data: CFOData,
  detail: string,
  nextStep: string,
): CFOSyncProviderStatus {
  return {
    provider: connection.provider,
    label: connection.label,
    status,
    syncMode: connection.syncMode,
    detail,
    nextStep,
    lastSyncAt: connection.lastSyncAt,
    syncedAccountCount: data.accounts.filter((account) => (account.dataSource?.sourceProvider || account.source) === connection.provider).length,
    mappedAccountCount: data.accountMappings.filter((mapping) => mapping.provider === connection.provider && mapping.status === "mapped").length,
    transactionSummaryCount: data.transactionSummaries.filter((summary) => summary.provider === connection.provider).length,
  };
}

function getProviderStatusFromSettings(settings: SettingsData, provider: CFOImportProvider) {
  if (provider === "csv") {
    return "mock" as const;
  }

  return getIntegrationByKey(settings, provider)?.status || "coming_soon";
}

function createAdapter(provider: CFOImportProvider, label: string, syncMode: CFOSyncConnection["syncMode"]): CFOImportAdapter {
  return {
    provider,
    label,
    syncMode,
    describe(context) {
      const status = getProviderStatusFromSettings(context.settings, provider);
      return buildProviderStatus(
        context.connection,
        status,
        context.data,
        buildStatusDetail(status, provider),
        buildNextStep(status, provider),
      );
    },
    async previewAccounts(context) {
      return {
        provider,
        accounts: [],
        transactionSummaries: context.data.transactionSummaries.filter((summary) => summary.provider === provider),
        message: buildNextStep(getProviderStatusFromSettings(context.settings, provider), provider),
      };
    },
    async importAccounts(context) {
      return {
        provider,
        importedAccounts: 0,
        linkedAccounts: context.data.accountMappings.filter((mapping) => mapping.provider === provider && mapping.status === "mapped").length,
        importedTransactionSummaries: context.data.transactionSummaries.filter((summary) => summary.provider === provider).length,
        message: buildNextStep(getProviderStatusFromSettings(context.settings, provider), provider),
      };
    },
    async refreshCashflow(context) {
      return context.data.transactionSummaries.filter((summary) => summary.provider === provider);
    },
  };
}

const adapterRegistry: Record<CFOImportProvider, CFOImportAdapter> = {
  ynab: createAdapter("ynab", "YNAB", "read_only_sync"),
  plaid: createAdapter("plaid", "Plaid", "read_only_sync"),
  csv: createAdapter("csv", "CSV import", "manual_import"),
};

export function getCFOImportAdapter(provider: CFOImportProvider) {
  return adapterRegistry[provider];
}

export function listCFOImportAdapters() {
  return Object.values(adapterRegistry);
}

export async function getCFOSyncFoundation(data: CFOData, settings?: SettingsData): Promise<CFOSyncFoundation> {
  const resolvedSettings = settings || (await getResolvedSettings());
  const providers = data.syncConnections.map((connection) =>
    adapterRegistry[connection.provider].describe({
      settings: resolvedSettings,
      data,
      connection,
    }),
  );

  return {
    providers,
    manualAccountCount: data.accounts.filter((account) => account.source === "manual").length,
    syncedAccountCount: data.accounts.filter((account) => account.source !== "manual").length,
    mappedAccountCount: data.accountMappings.filter((mapping) => mapping.status === "mapped").length,
    transactionSummaryCount: data.transactionSummaries.length,
    cashflowSnapshot: data.cashflowSnapshot,
  };
}
