/**
 * Execution-agent service for applying a stored Builder plan through a coding
 * model while keeping the route/API layer thin and preserving manual commit
 * control.
 */
import { spawn } from "child_process";
import { createExecutionWorkspaceBackup } from "@/lib/server/backup";
import { getResolvedSettings } from "@/lib/server/config";
import { getStoredBuildPlan, getStoredBuildRequest } from "@/lib/server/builder-store";
import {
  createExecutionAgentLogger,
  resolveExecutionAgentProvider,
  type ExecutionAgentProvider,
  type ExecutionAgentProviderRegistry,
} from "@/lib/server/execution-provider";
import { assertFeatureEnabled, FeatureFlagServiceError } from "@/lib/server/feature-flags";
import { getRuntimeEnvironment } from "@/lib/server/persistence";
import type { ExecutionAgentRequestInput, ExecutionAgentResult } from "@/lib/types";

type GitStatusEntry = {
  path: string;
  status: string;
};

type ExecutionAgentServiceOptions = {
  input?: ExecutionAgentRequestInput;
  explicitProvider?: ExecutionAgentProvider | null;
  registry?: ExecutionAgentProviderRegistry;
};

export class ExecutionAgentServiceError extends Error {
  status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.status = status;
  }
}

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

function logEvent(message: string, metadata?: Record<string, unknown>) {
  console.info(`[execution-agent] ${message}${safeStringify(metadata)}`);
}

function extractCodexPrompt(planId: string, prompt: string) {
  const value = prompt.trim();
  if (!value) {
    throw new ExecutionAgentServiceError(`Stored build plan ${planId} does not include a Codex prompt to execute.`, 400);
  }
  return value;
}

function parseGitStatusLine(line: string): GitStatusEntry | null {
  if (!line.trim()) {
    return null;
  }

  const status = line.slice(0, 2).trim() || "??";
  const pathValue = line.slice(3).trim();
  if (!pathValue) {
    return null;
  }

  const normalizedPath = pathValue.includes(" -> ")
    ? pathValue.split(" -> ").at(-1)?.trim() || pathValue
    : pathValue;

  return {
    path: normalizedPath,
    status,
  };
}

async function runGitStatus(projectRoot: string) {
  return new Promise<{ ok: boolean; entries: GitStatusEntry[]; error?: string }>((resolve) => {
    const child = spawn("git", ["status", "--porcelain=v1", "--untracked-files=all"], {
      cwd: projectRoot,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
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
      if (code !== 0) {
        resolve({
          ok: false,
          entries: [],
          error: stderr.trim() || stdout.trim() || "Could not inspect git status.",
        });
        return;
      }

      resolve({
        ok: true,
        entries: stdout
          .split("\n")
          .map((line) => parseGitStatusLine(line))
          .filter((entry): entry is GitStatusEntry => Boolean(entry)),
      });
    });

    child.on("error", (error) => {
      resolve({
        ok: false,
        entries: [],
        error: error.message,
      });
    });
  });
}

function diffGitStatuses(before: GitStatusEntry[], after: GitStatusEntry[]) {
  const beforeMap = new Map(before.map((entry) => [entry.path, entry.status]));
  const afterMap = new Map(after.map((entry) => [entry.path, entry.status]));
  const paths = Array.from(new Set([...beforeMap.keys(), ...afterMap.keys()])).sort((left, right) => left.localeCompare(right));

  return paths
    .map((path) => {
      const beforeStatus = beforeMap.get(path) || "";
      const afterStatus = afterMap.get(path) || "";
      if (beforeStatus === afterStatus) {
        return null;
      }

      return {
        path,
        beforeStatus,
        afterStatus,
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
}

export async function executeStoredPlanForRequest(
  id: string,
  options?: ExecutionAgentServiceOptions,
): Promise<ExecutionAgentResult> {
  const buildRequestId = id.trim();
  if (!buildRequestId) {
    throw new ExecutionAgentServiceError("Build request id is required.", 400);
  }

  try {
    await assertFeatureEnabled(
      "builder_execution_agent",
      "Execution Agent runs are currently disabled by feature flag. You can still review prompts and run them manually.",
    );
  } catch (error) {
    if (error instanceof FeatureFlagServiceError) {
      logEvent("Blocked execution because the feature flag is disabled.", {
        buildRequestId,
      });
      throw new ExecutionAgentServiceError(error.message, error.status);
    }
    throw error;
  }

  const buildRequest = await getStoredBuildRequest(buildRequestId);
  if (!buildRequest) {
    throw new ExecutionAgentServiceError("Build request not found.", 404);
  }

  const plan = await getStoredBuildPlan(buildRequest.id);
  if (!plan) {
    throw new ExecutionAgentServiceError("Build plan not found for this request.", 404);
  }

  const prompt = extractCodexPrompt(plan.id, plan.artifacts.codexPrompt || plan.codexPrompt || plan.planPayload.codexPrompt);
  const settings = await getResolvedSettings();
  const runtime = getRuntimeEnvironment();
  const logger = createExecutionAgentLogger();
  const beforeStatus = await runGitStatus(runtime.roots.project);

  if (!beforeStatus.ok) {
    logEvent("Could not inspect git status before execution.", {
      buildRequestId: buildRequest.id,
      error: beforeStatus.error,
    });
  }

  const resolvedProvider = await resolveExecutionAgentProvider({
    settings,
    explicitProvider: options?.explicitProvider,
    registry: options?.registry,
    logger,
  });

  const workspaceBackup = await createExecutionWorkspaceBackup({
    projectRoot: runtime.roots.project,
    actor: "execution_agent",
    reason: `execution_agent_preflight:${buildRequest.id}`,
  });

  logEvent("Executing stored Builder plan.", {
    buildRequestId: buildRequest.id,
    planId: plan.id,
    requestedProvider: resolvedProvider.requestedProvider,
    activeProvider: resolvedProvider.activeProvider.id,
    workspaceBackupPath: workspaceBackup.backupPath,
  });

  let providerResult;

  try {
    providerResult = await resolvedProvider.activeProvider.execute({
      buildRequest,
      plan,
      prompt,
      projectRoot: runtime.roots.project,
      settings,
      modelOverride: options?.input?.model,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Execution provider failed.";

    logEvent("Execution provider failed.", {
      buildRequestId: buildRequest.id,
      planId: plan.id,
      provider: resolvedProvider.activeProvider.id,
      error: message,
    });

    throw new ExecutionAgentServiceError(message, 500);
  }

  const afterStatus = await runGitStatus(runtime.roots.project);
  if (!afterStatus.ok) {
    logEvent("Could not inspect git status after execution.", {
      buildRequestId: buildRequest.id,
      error: afterStatus.error,
    });
  }

  const changedFiles = diffGitStatuses(beforeStatus.entries, afterStatus.entries);
  const completedAt = new Date().toISOString();

  logEvent("Execution completed.", {
    buildRequestId: buildRequest.id,
    planId: plan.id,
    provider: providerResult.provider,
    model: providerResult.model,
    changedFileCount: changedFiles.length,
    changedFiles: changedFiles.map((file) => file.path),
  });

  return {
    buildRequestId: buildRequest.id,
    planId: plan.id,
    prompt,
    provider: providerResult.provider,
    model: providerResult.model,
    workspaceBackupPath: workspaceBackup.backupPath,
    changedFiles,
    summary: providerResult.summary,
    commitPending: true,
    autoCommitted: false,
    completedAt,
    output: providerResult.output,
  };
}
