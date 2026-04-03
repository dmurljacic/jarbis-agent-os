/**
 * Local-first backup and restore helpers for destructive writes.
 *
 * This layer keeps backups readable on disk and lightweight enough for current
 * Jarbis write paths, while leaving room for future rollback automation.
 */
import { copyFile, mkdir, readFile, readdir, stat, writeFile } from "fs/promises";
import { createHash, randomUUID } from "crypto";
import { spawn } from "child_process";
import { dirname, extname, join, relative, resolve } from "path";
import { getRuntimeEnvironment } from "@/lib/server/persistence";
import type { BackupActor, BackupContentType, BackupEntry, BackupRestoreResult } from "@/lib/types";

type BackupOptions = {
  actor: BackupActor | string;
  reason: string;
  contentType: BackupContentType | string;
  metadata?: Record<string, unknown>;
};

type BackupFileOptions = BackupOptions & {
  originalPath: string;
};

type BackupRecordOptions = BackupOptions & {
  recordScope: string;
  recordId: string;
  originalPath?: string;
};

type BackupExecutionWorkspaceOptions = {
  projectRoot: string;
  actor?: BackupActor | string;
  reason?: string;
};

type BackupCommandResult = {
  code: number | null;
  stdout: string;
  stderr: string;
};

export class BackupServiceError extends Error {
  status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.status = status;
  }
}

function nowIso() {
  return new Date().toISOString();
}

function currentDateStamp(value = new Date()) {
  return value.toISOString().slice(0, 10);
}

function currentTimestamp(value = new Date()) {
  return value.toISOString().replace(/[:.]/g, "-");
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

function logEvent(level: "info" | "warn" | "error", message: string, metadata?: Record<string, unknown>) {
  console[level](`[backup] ${message}${safeStringify(metadata)}`);
}

function getBackupRoot() {
  return resolve(getRuntimeEnvironment().roots.data, "backups");
}

function normalizePath(value: string) {
  return value.replace(/\\/g, "/");
}

function sanitizeSegment(value: string, fallback = "item") {
  const normalized = value
    .replace(/\\/g, "/")
    .replace(/[^a-zA-Z0-9._/-]+/g, "-")
    .replace(/\/+/g, "/")
    .replace(/^-+|-+$/g, "")
    .replace(/\/-/g, "/")
    .replace(/-\//g, "/");

  return normalized || fallback;
}

function checksumForContent(content: string | Uint8Array) {
  return createHash("sha256").update(content).digest("hex");
}

function isWithinBackupRoot(targetPath: string) {
  const backupRoot = getBackupRoot();
  const relativePath = relative(backupRoot, resolve(targetPath));
  return Boolean(relativePath) && !relativePath.startsWith("..") && !relativePath.startsWith("/");
}

async function ensureParentDirectory(path: string) {
  await mkdir(dirname(path), { recursive: true });
}

async function pathExists(path: string) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

function buildFileBackupContentPath(originalPath: string) {
  const runtime = getRuntimeEnvironment();
  const projectRelative = normalizePath(relative(runtime.roots.project, originalPath));
  const relativePath = sanitizeSegment(projectRelative || originalPath.replace(/[:/\\]+/g, "-"));
  const extension = extname(originalPath) || ".bak";
  const fileBase = relativePath.replace(/[/.]+/g, "__");
  return join("files", currentDateStamp(), `${fileBase}--${currentTimestamp()}${extension}`);
}

function buildRecordBackupContentPath(recordScope: string, recordId: string) {
  return join(
    "records",
    sanitizeSegment(recordScope, "records"),
    sanitizeSegment(recordId, "record"),
    `${currentTimestamp()}.json`,
  );
}

function buildWorkspaceBackupRootPath() {
  return join("execution_workspace", currentDateStamp(), `${currentTimestamp()}-${randomUUID().slice(0, 8)}`);
}

async function writeMetadataFile(entry: BackupEntry) {
  const metadataPath = resolve(getBackupRoot(), `${entry.backupPath}.meta.json`);
  await ensureParentDirectory(metadataPath);
  await writeFile(metadataPath, JSON.stringify(entry, null, 2), "utf8");
}

function asBackupEntry(value: unknown): BackupEntry | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const record = value as Partial<BackupEntry>;
  if (!record.id || !record.backupPath || !record.contentPath || !record.createdAt || !record.actor || !record.reason || !record.contentType) {
    return null;
  }

  return {
    id: record.id,
    backupPath: record.backupPath,
    contentPath: record.contentPath,
    createdAt: record.createdAt,
    actor: record.actor,
    reason: record.reason,
    contentType: record.contentType,
    originalPath: record.originalPath,
    recordScope: record.recordScope,
    recordId: record.recordId,
    checksum: record.checksum,
    sizeBytes: record.sizeBytes,
    metadata: record.metadata,
  };
}

async function createBackupEntry(
  backupPath: string,
  content: string | Uint8Array,
  details: BackupFileOptions | BackupRecordOptions,
): Promise<BackupEntry> {
  const entry: BackupEntry = {
    id: randomUUID(),
    backupPath: normalizePath(backupPath),
    contentPath: normalizePath(backupPath),
    createdAt: nowIso(),
    actor: details.actor,
    reason: details.reason,
    contentType: details.contentType,
    originalPath: "originalPath" in details ? details.originalPath : details.originalPath,
    recordScope: "recordScope" in details ? details.recordScope : undefined,
    recordId: "recordId" in details ? details.recordId : undefined,
    checksum: checksumForContent(content),
    sizeBytes: typeof content === "string" ? Buffer.byteLength(content) : content.byteLength,
    metadata: details.metadata,
  };

  return entry;
}

async function runCommand(projectRoot: string, args: string[]) {
  return new Promise<BackupCommandResult>((resolvePromise) => {
    const child = spawn(args[0], args.slice(1), {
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
      resolvePromise({ code, stdout, stderr });
    });

    child.on("error", (error) => {
      resolvePromise({ code: 1, stdout: "", stderr: error.message });
    });
  });
}

export async function backupFileBeforeWrite(options: BackupFileOptions) {
  if (isWithinBackupRoot(options.originalPath)) {
    return null;
  }

  if (!(await pathExists(options.originalPath))) {
    return null;
  }

  const content = await readFile(options.originalPath);
  const backupPath = buildFileBackupContentPath(options.originalPath);
  const absoluteBackupPath = resolve(getBackupRoot(), backupPath);
  await ensureParentDirectory(absoluteBackupPath);
  await writeFile(absoluteBackupPath, content);

  const entry = await createBackupEntry(backupPath, content, options);
  await writeMetadataFile(entry);

  logEvent("info", "Created file backup.", {
    originalPath: options.originalPath,
    backupPath: entry.backupPath,
    actor: options.actor,
    reason: options.reason,
  });

  return entry;
}

export async function backupJsonRecordSnapshot(options: BackupRecordOptions & { record: unknown }) {
  const serialized = `${JSON.stringify(options.record, null, 2)}\n`;
  const backupPath = buildRecordBackupContentPath(options.recordScope, options.recordId);
  const absoluteBackupPath = resolve(getBackupRoot(), backupPath);
  await ensureParentDirectory(absoluteBackupPath);
  await writeFile(absoluteBackupPath, serialized, "utf8");

  const entry = await createBackupEntry(backupPath, serialized, options);
  await writeMetadataFile(entry);

  logEvent("info", "Created JSON record backup.", {
    recordScope: options.recordScope,
    recordId: options.recordId,
    backupPath: entry.backupPath,
    actor: options.actor,
    reason: options.reason,
  });

  return entry;
}

export async function writeFileWithBackup(
  path: string,
  content: string | Uint8Array,
  options: BackupOptions,
) {
  if (!isWithinBackupRoot(path)) {
    await backupFileBeforeWrite({
      ...options,
      originalPath: path,
    });
  }

  await ensureParentDirectory(path);
  if (typeof content === "string") {
    await writeFile(path, content, "utf8");
  } else {
    await writeFile(path, content);
  }
}

export async function createExecutionWorkspaceBackup(options: BackupExecutionWorkspaceOptions) {
  const actor = options.actor || "execution_agent";
  const reason = options.reason || "execution_agent_preflight";
  const backupRootPath = buildWorkspaceBackupRootPath();
  const absoluteRoot = resolve(getBackupRoot(), backupRootPath);
  const metadataPath = join(absoluteRoot, "metadata.json");
  const statusPath = join(absoluteRoot, "status.txt");
  const patchPath = join(absoluteRoot, "working-tree.patch");
  const untrackedRoot = join(absoluteRoot, "untracked");

  await mkdir(absoluteRoot, { recursive: true });
  await mkdir(untrackedRoot, { recursive: true });

  const statusResult = await runCommand(options.projectRoot, ["git", "status", "--porcelain=v1", "--untracked-files=all"]);
  if (statusResult.code !== 0) {
    throw new BackupServiceError(statusResult.stderr.trim() || "Could not create execution workspace backup status snapshot.");
  }

  const diffResult = await runCommand(options.projectRoot, ["git", "diff", "--binary", "HEAD"]);
  if (diffResult.code !== 0) {
    throw new BackupServiceError(diffResult.stderr.trim() || "Could not create execution workspace backup diff snapshot.");
  }

  const untrackedResult = await runCommand(options.projectRoot, ["git", "ls-files", "--others", "--exclude-standard"]);
  if (untrackedResult.code !== 0) {
    throw new BackupServiceError(untrackedResult.stderr.trim() || "Could not collect execution workspace untracked files.");
  }

  await writeFile(statusPath, statusResult.stdout, "utf8");
  await writeFile(patchPath, diffResult.stdout, "utf8");

  const untrackedFiles = untrackedResult.stdout
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);

  for (const relativePath of untrackedFiles) {
    const sourcePath = resolve(options.projectRoot, relativePath);
    const destinationPath = resolve(untrackedRoot, relativePath);
    await ensureParentDirectory(destinationPath);
    await copyFile(sourcePath, destinationPath);
  }

  const metadata = {
    id: randomUUID(),
    backupPath: normalizePath(join(backupRootPath, "metadata.json")),
    contentPath: normalizePath(join(backupRootPath, "working-tree.patch")),
    createdAt: nowIso(),
    actor,
    reason,
    contentType: "workspace_snapshot",
    originalPath: normalizePath(options.projectRoot),
    checksum: checksumForContent(diffResult.stdout),
    sizeBytes: Buffer.byteLength(diffResult.stdout),
    metadata: {
      statusPath: normalizePath(join(backupRootPath, "status.txt")),
      patchPath: normalizePath(join(backupRootPath, "working-tree.patch")),
      untrackedRoot: normalizePath(join(backupRootPath, "untracked")),
      untrackedFiles,
    },
  } satisfies BackupEntry;

  await writeFile(metadataPath, JSON.stringify(metadata, null, 2), "utf8");

  logEvent("info", "Created execution workspace backup.", {
    projectRoot: options.projectRoot,
    backupPath: metadata.backupPath,
    untrackedCount: untrackedFiles.length,
  });

  return metadata;
}

async function collectMetadataFiles(rootPath: string, found: string[] = []): Promise<string[]> {
  if (!(await pathExists(rootPath))) {
    return found;
  }

  const entries = await readdir(rootPath, { withFileTypes: true });
  for (const entry of entries) {
    const nextPath = join(rootPath, entry.name);
    if (entry.isDirectory()) {
      await collectMetadataFiles(nextPath, found);
    } else if (entry.isFile() && entry.name.endsWith(".meta.json")) {
      found.push(nextPath);
    } else if (entry.isFile() && entry.name === "metadata.json") {
      found.push(nextPath);
    }
  }

  return found;
}

export async function getBackupEntry(backupPath: string) {
  const normalizedBackupPath = normalizePath(backupPath.trim());
  if (!normalizedBackupPath) {
    throw new BackupServiceError("Backup path is required.", 400);
  }

  const absoluteContentPath = resolve(getBackupRoot(), normalizedBackupPath);
  const metadataPath = absoluteContentPath.endsWith("metadata.json")
    ? absoluteContentPath
    : resolve(getBackupRoot(), `${normalizedBackupPath}.meta.json`);
  const raw = JSON.parse(await readFile(metadataPath, "utf8")) as unknown;
  const entry = asBackupEntry(raw);

  if (!entry) {
    throw new BackupServiceError("Backup metadata is invalid or missing.", 404);
  }

  return entry;
}

export async function readBackupContent(backupPath: string) {
  const entry = await getBackupEntry(backupPath);
  const contentPath = resolve(getBackupRoot(), entry.contentPath);
  return {
    entry,
    content: await readFile(contentPath, "utf8"),
  };
}

export async function listBackups(options?: {
  originalPath?: string;
  recordScope?: string;
  recordId?: string;
  limit?: number;
}) {
  const rootPath = getBackupRoot();
  const files = await collectMetadataFiles(rootPath);
  const entries: BackupEntry[] = [];

  for (const filePath of files) {
    try {
      const raw = JSON.parse(await readFile(filePath, "utf8")) as unknown;
      const entry = asBackupEntry(raw);
      if (!entry) {
        continue;
      }

      if (options?.originalPath && entry.originalPath !== options.originalPath) {
        continue;
      }
      if (options?.recordScope && entry.recordScope !== options.recordScope) {
        continue;
      }
      if (options?.recordId && entry.recordId !== options.recordId) {
        continue;
      }

      entries.push(entry);
    } catch (error) {
      logEvent("warn", "Ignored unreadable backup metadata file.", {
        filePath,
        error: error instanceof Error ? error.message : "Unknown error.",
      });
    }
  }

  return entries
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    .slice(0, options?.limit || 100);
}

export async function restoreFileBackup(backupPath: string): Promise<BackupRestoreResult> {
  const normalizedBackupPath = normalizePath(backupPath.trim());
  if (!normalizedBackupPath) {
    throw new BackupServiceError("Backup path is required for restore.", 400);
  }

  const metadata = await getBackupEntry(normalizedBackupPath);

  if (metadata.contentType === "json_record" || metadata.contentType === "workspace_snapshot") {
    throw new BackupServiceError(
      "This backup type is inspectable but not directly restorable through the file-restore helper yet.",
      400,
    );
  }

  if (!metadata.originalPath) {
    throw new BackupServiceError("This backup does not point to a restorable file path.", 400);
  }

  const sourceContentPath = resolve(getBackupRoot(), metadata.contentPath);
  const content = await readFile(sourceContentPath);
  const safetyBackup = await backupFileBeforeWrite({
    originalPath: metadata.originalPath,
    actor: "restore",
    reason: `restore_target_before_restore:${metadata.backupPath}`,
    contentType: metadata.contentType,
    metadata: {
      restoreSource: metadata.backupPath,
    },
  });

  await ensureParentDirectory(metadata.originalPath);
  await writeFile(metadata.originalPath, content);

  logEvent("info", "Restored file backup.", {
    backupPath: metadata.backupPath,
    restoredTo: metadata.originalPath,
    createdSafetyBackup: safetyBackup?.backupPath || "",
  });

  return {
    restored: true,
    backupPath: metadata.backupPath,
    restoredTo: metadata.originalPath,
    restoredAt: nowIso(),
    createdSafetyBackup: safetyBackup?.backupPath,
  };
}

// TODO(backup-write-helpers): route future agent-owned file mutations through
// writeFileWithBackup(...) so repo-managed writes automatically gain pre-write
// protection without each agent re-implementing backup logic.
