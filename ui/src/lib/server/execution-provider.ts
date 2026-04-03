/**
 * Shared execution-provider contract for turning a stored Builder plan into
 * repo edits without coupling the execution service to one model vendor.
 */
import { mkdir, mkdtemp, readFile, rm } from "fs/promises";
import { tmpdir } from "os";
import { delimiter, join, resolve } from "path";
import { spawn } from "child_process";
import { getResolvedExecutionProviderConfig } from "@/lib/server/config";
import { getRuntimeEnvironment } from "@/lib/server/persistence";
import type {
  BuilderStoredPlan,
  BuilderStoredRequest,
  ExecutionProviderConfig,
  ExecutionProviderKey,
  ExecutionProviderSelectionSource,
  SettingsData,
} from "@/lib/types";

export type ExecutionAgentLogger = {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
};

export type ExecutionAgentProviderInput = {
  buildRequest: BuilderStoredRequest;
  plan: BuilderStoredPlan;
  prompt: string;
  projectRoot: string;
  settings: SettingsData;
  modelOverride?: string;
};

export type ExecutionAgentProviderResult = {
  provider: string;
  model: string;
  output: string;
  summary: string;
  notes?: string[];
};

export type ExecutionAgentProvider = {
  id: string;
  label: string;
  execute(input: ExecutionAgentProviderInput): Promise<ExecutionAgentProviderResult>;
};

export type ExecutionAgentProviderRegistry = Partial<Record<ExecutionProviderKey, ExecutionAgentProvider>>;

export type ResolvedExecutionAgentProvider = {
  requestedProvider: ExecutionProviderKey;
  activeProvider: ExecutionAgentProvider;
  source: ExecutionProviderSelectionSource;
  config: ExecutionProviderConfig;
  notes: string[];
};

function safeStringify(metadata?: Record<string, unknown>) {
  if (!metadata) {
    return "";
  }

  try {
    return ` ${JSON.stringify(metadata)}`;
  } catch {
    return " [unserializable-metadata]";
  }
}

function logWithPrefix(
  logger: ExecutionAgentLogger,
  level: "info" | "warn" | "error",
  message: string,
  metadata?: Record<string, unknown>,
) {
  logger[level](`[execution-provider] ${message}`, metadata);
}

function asExecutionProviderKey(value: string): ExecutionProviderKey | null {
  return value === "codex_cli" || value === "ollama" || value === "openai" ? value : null;
}

function shortSummary(value: string) {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (!normalized) {
    return "Execution completed without a final summary message.";
  }

  return normalized.length > 220 ? `${normalized.slice(0, 217).trim()}...` : normalized;
}

function resolveCodexCliBinaryPath(config: ExecutionProviderConfig) {
  const trimmed = config.codexCliPath.trim();
  return trimmed || "codex";
}

function buildCodexEnvironment(projectRoot: string) {
  return {
    ...process.env,
    PATH: [process.env.PATH, resolve(projectRoot, "node_modules", ".bin")].filter(Boolean).join(delimiter),
  };
}

async function createTempWorkspace() {
  const runtime = getRuntimeEnvironment();
  const baseRoot = runtime.roots.temp || tmpdir();
  await mkdir(baseRoot, { recursive: true });
  return mkdtemp(join(baseRoot, "builder-execution-"));
}

async function runCodexCli(options: {
  binaryPath: string;
  model: string;
  prompt: string;
  projectRoot: string;
  logger: ExecutionAgentLogger;
}) {
  const tempDirectory = await createTempWorkspace();
  const outputPath = join(tempDirectory, "last-message.txt");

  try {
    const args = [
      "exec",
      "--full-auto",
      "--sandbox",
      "workspace-write",
      "-C",
      options.projectRoot,
      "--output-last-message",
      outputPath,
      "-",
    ];

    if (options.model.trim()) {
      args.splice(6, 0, "-m", options.model.trim());
    }

    const result = await new Promise<{ code: number | null; stdout: string; stderr: string }>((resolvePromise) => {
      const child = spawn(options.binaryPath, args, {
        cwd: options.projectRoot,
        env: buildCodexEnvironment(options.projectRoot),
        stdio: ["pipe", "pipe", "pipe"],
      });

      let stdout = "";
      let stderr = "";

      child.stdout.on("data", (data) => {
        stdout += data.toString();
      });

      child.stderr.on("data", (data) => {
        stderr += data.toString();
      });

      child.on("close", (code) => {
        resolvePromise({ code, stdout, stderr });
      });

      child.on("error", (error) => {
        resolvePromise({ code: 1, stdout: "", stderr: error.message });
      });

      child.stdin.write(options.prompt);
      child.stdin.end();
    });

    let lastMessage = "";

    try {
      lastMessage = (await readFile(outputPath, "utf8")).trim();
    } catch {
      lastMessage = "";
    }

    if (result.code !== 0) {
      const failure = result.stderr.trim() || result.stdout.trim() || "Execution provider failed.";
      throw new Error(failure);
    }

    const output = lastMessage || result.stdout.trim();
    logWithPrefix(options.logger, "info", "Codex CLI execution completed.", {
      binaryPath: options.binaryPath,
      model: options.model,
      hasLastMessage: Boolean(lastMessage),
    });

    return {
      output,
      summary: shortSummary(output),
      stdout: result.stdout.trim(),
      stderr: result.stderr.trim(),
    };
  } finally {
    await rm(tempDirectory, { recursive: true, force: true }).catch(() => undefined);
  }
}

export function createCodexCliExecutionProvider(
  config: ExecutionProviderConfig,
  logger: ExecutionAgentLogger,
): ExecutionAgentProvider {
  return {
    id: "codex_cli",
    label: "Codex CLI execution provider",
    async execute(input) {
      const binaryPath = resolveCodexCliBinaryPath(config);
      const model = input.modelOverride?.trim() || config.model.trim() || "gpt-5-codex";

      logWithPrefix(logger, "info", "Starting Codex CLI execution.", {
        buildRequestId: input.buildRequest.id,
        planId: input.plan.id,
        binaryPath,
        model,
      });

      const result = await runCodexCli({
        binaryPath,
        model,
        prompt: input.prompt,
        projectRoot: input.projectRoot,
        logger,
      });

      return {
        provider: "codex_cli",
        model,
        output: result.output,
        summary: result.summary,
        notes: [
          "Used the local Codex CLI execution provider.",
          "TODO(execution-provider-routing): attach Ollama or hosted API execution providers beside the Codex CLI provider.",
        ],
      };
    },
  };
}

function createProviderRegistry(
  config: ExecutionProviderConfig,
  logger: ExecutionAgentLogger,
  extraProviders?: ExecutionAgentProviderRegistry,
) {
  return {
    codex_cli: createCodexCliExecutionProvider(config, logger),
    ...extraProviders,
  };
}

/**
 * Resolve the active execution provider without leaking provider-selection
 * logic into route handlers or the execution-agent service.
 */
export async function resolveExecutionAgentProvider(options: {
  settings: SettingsData;
  explicitProvider?: ExecutionAgentProvider | null;
  registry?: ExecutionAgentProviderRegistry;
  logger: ExecutionAgentLogger;
}): Promise<ResolvedExecutionAgentProvider> {
  const { settings, explicitProvider, registry, logger } = options;

  if (explicitProvider) {
    const config = await getResolvedExecutionProviderConfig(settings);
    const explicitKey = asExecutionProviderKey(explicitProvider.id) || config.preferredProvider;

    logWithPrefix(logger, "info", "Using explicit execution provider.", {
      provider: explicitProvider.id,
    });

    return {
      requestedProvider: explicitKey,
      activeProvider: explicitProvider,
      source: "explicit",
      config,
      notes: ["Execution provider was supplied explicitly to executeStoredPlanForRequest()."],
    };
  }

  const config = await getResolvedExecutionProviderConfig(settings);
  const providers = createProviderRegistry(config, logger, registry);
  const requestedProvider = config.preferredProvider;
  const requested = providers[requestedProvider];

  if (requested) {
    logWithPrefix(logger, "info", "Resolved execution provider.", {
      requestedProvider,
      activeProvider: requested.id,
      source: config.source,
      model: config.model,
    });

    return {
      requestedProvider,
      activeProvider: requested,
      source: config.source,
      config,
      notes: [],
    };
  }

  const notes = [
    `Configured execution provider "${requestedProvider}" is not attached yet; using "codex_cli" for now.`,
    "TODO(execution-provider-routing): register a concrete execution provider in ui/src/lib/server/execution-provider.ts.",
  ];

  logWithPrefix(logger, "warn", "Execution provider is not implemented yet; using fallback provider.", {
    requestedProvider,
    fallbackProvider: "codex_cli",
    source: config.source,
  });

  return {
    requestedProvider,
    activeProvider: providers.codex_cli,
    source: config.source,
    config,
    notes,
  };
}

export function createExecutionAgentLogger(): ExecutionAgentLogger {
  return {
    info(message, metadata) {
      console.info(`${message}${safeStringify(metadata)}`);
    },
    warn(message, metadata) {
      console.warn(`${message}${safeStringify(metadata)}`);
    },
    error(message, metadata) {
      console.error(`${message}${safeStringify(metadata)}`);
    },
  };
}
