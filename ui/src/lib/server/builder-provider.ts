/**
 * Shared Builder provider contract and resolver.
 *
 * Keep this layer intentionally small so future model providers can plug into
 * the Builder service without changing request routes, storage records, or UI
 * rendering contracts.
 */
import { getResolvedBuilderProviderConfig } from "@/lib/server/config";
import type {
  BuilderBuildPlan,
  BuilderBuildRequest,
  BuilderProviderConfig,
  BuilderProviderKey,
  BuilderProviderSelectionSource,
  RepoInspectorOutput,
  SettingsData,
} from "@/lib/types";

export type BuilderLogger = {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
};

export type BuilderPlanProviderInput = {
  request: BuilderBuildRequest;
  settings: SettingsData;
  repoInspection?: RepoInspectorOutput;
  systemPrompt: string;
  userPrompt: string;
  fallbackPlan: BuilderBuildPlan;
};

export type BuilderPlanProviderResult = {
  plan: unknown;
  provider: string;
  model: string;
  notes?: string[];
};

export type BuilderPlanProvider = {
  id: string;
  label: string;
  generatePlan(input: BuilderPlanProviderInput): Promise<BuilderPlanProviderResult>;
};

export type BuilderPlanProviderRegistry = Partial<Record<BuilderProviderKey, BuilderPlanProvider>>;

export type ResolvedBuilderPlanProvider = {
  requestedProvider: BuilderProviderKey;
  activeProvider: BuilderPlanProvider;
  fallbackProvider: BuilderProviderKey;
  source: BuilderProviderSelectionSource;
  config: BuilderProviderConfig;
  notes: string[];
};

function asBuilderProviderKey(value: string): BuilderProviderKey | null {
  return value === "deterministic" || value === "ollama" || value === "openai" ? value : null;
}

export function createDeterministicBuilderPlanProvider(): BuilderPlanProvider {
  return {
    id: "deterministic",
    label: "Deterministic template planner",
    async generatePlan(input) {
      return {
        plan: input.fallbackPlan,
        provider: "deterministic",
        model: "deterministic-repo-template",
        notes: [
          "Used the deterministic Builder provider.",
          "Future model-backed providers can plug into ui/src/lib/server/builder-provider.ts without changing the Builder route or storage contracts.",
        ],
      };
    },
  };
}

function createProviderRegistry(extraProviders?: BuilderPlanProviderRegistry): BuilderPlanProviderRegistry & {
  deterministic: BuilderPlanProvider;
} {
  return {
    deterministic: createDeterministicBuilderPlanProvider(),
    ...extraProviders,
  };
}

/**
 * Resolve the active Builder provider without leaking provider-selection rules
 * into route handlers or the Builder planning service.
 */
export async function resolveBuilderPlanProvider(options: {
  settings: SettingsData;
  explicitProvider?: BuilderPlanProvider | null;
  registry?: BuilderPlanProviderRegistry;
  logger: BuilderLogger;
}): Promise<ResolvedBuilderPlanProvider> {
  const { settings, explicitProvider, registry, logger } = options;

  if (explicitProvider) {
    logger.info("Using explicit builder plan provider.", { provider: explicitProvider.id });
    const config = await getResolvedBuilderProviderConfig(settings);
    const explicitKey = asBuilderProviderKey(explicitProvider.id) || config.preferredProvider;
    return {
      requestedProvider: explicitKey,
      activeProvider: explicitProvider,
      fallbackProvider: config.fallbackProvider,
      source: "explicit",
      config,
      notes: ["Builder provider was supplied explicitly to generateBuilderPlan()."],
    };
  }

  const config = await getResolvedBuilderProviderConfig(settings);
  const providers = createProviderRegistry(registry);
  const requestedProvider = config.preferredProvider;
  const fallbackProvider = providers[config.fallbackProvider] ? config.fallbackProvider : "deterministic";
  const requested = providers[requestedProvider];

  if (requested) {
    logger.info("Resolved builder plan provider.", {
      requestedProvider,
      activeProvider: requested.id,
      source: config.source,
      fallbackProvider,
    });

    return {
      requestedProvider,
      activeProvider: requested,
      fallbackProvider,
      source: config.source,
      config,
      notes: [],
    };
  }

  const notes = [
    `Configured Builder provider "${requestedProvider}" is not attached yet; using "${fallbackProvider}" for now.`,
    "TODO(builder-provider-routing): register a concrete provider implementation in ui/src/lib/server/builder-provider.ts.",
  ];

  logger.info("Builder provider is not implemented yet; using fallback provider.", {
    requestedProvider,
    fallbackProvider,
    source: config.source,
  });

  return {
    requestedProvider,
    activeProvider: providers[fallbackProvider] || createDeterministicBuilderPlanProvider(),
    fallbackProvider,
    source: config.source,
    config,
    notes,
  };
}
