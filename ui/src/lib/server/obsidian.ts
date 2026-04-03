/**
 * Lightweight Obsidian filesystem integration for local-first markdown export.
 *
 * This module now supports writing, listing, reading, and simple text search
 * across Jarbis-managed notes without introducing an external index or plugin
 * dependency.
 */
import { access, mkdir, readFile, readdir, stat } from "fs/promises";
import { basename, extname, isAbsolute, join, relative, resolve } from "path";
import { writeFileWithBackup } from "@/lib/server/backup";
import { getResolvedObsidianConfig } from "@/lib/server/config";
import type {
  ObsidianExportResult,
  ObsidianFolderKey,
  ObsidianNoteDetail,
  ObsidianNoteMetadata,
  ObsidianNoteSearchResult,
  ObsidianNoteSummary,
  ResolvedObsidianConfig,
  SettingsData,
} from "@/lib/types";

const OBSIDIAN_FOLDER_MAP: Record<ObsidianFolderKey, string> = {
  system: "00_System",
  builds: "01_Builds",
  knowledge: "02_Knowledge",
  finance: "03_Finance",
  home: "04_Home",
  groceries: "05_Groceries",
  travel: "06_Travel",
  health: "07_Health",
  ideas: "08_Ideas",
};

export class ObsidianServiceError extends Error {
  status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.status = status;
  }
}

function logEvent(level: "info" | "warn" | "error", message: string, metadata?: Record<string, unknown>) {
  const payload = metadata ? ` ${JSON.stringify(metadata)}` : "";
  console[level](`[obsidian] ${message}${payload}`);
}

function formatCollisionTimestamp(value = new Date()) {
  const year = value.getFullYear();
  const month = `${value.getMonth() + 1}`.padStart(2, "0");
  const day = `${value.getDate()}`.padStart(2, "0");
  const hours = `${value.getHours()}`.padStart(2, "0");
  const minutes = `${value.getMinutes()}`.padStart(2, "0");
  const seconds = `${value.getSeconds()}`.padStart(2, "0");
  return `${year}${month}${day}-${hours}${minutes}${seconds}`;
}

export function sanitizeObsidianFileName(input: string, fallback = "jarbis-note") {
  const normalized = input
    .normalize("NFKD")
    .replace(/[^\x00-\x7F]/g, "")
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, " ")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);

  return normalized || fallback;
}

function normalizeRelativePath(path: string) {
  return path.replace(/\\/g, "/");
}

function getVaultRootPath(config: ResolvedObsidianConfig) {
  return resolve(config.vaultPath, config.jarbisRoot);
}

function formatFrontmatterValue(value: string | boolean) {
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }

  return `"${value.replace(/"/g, '\\"')}"`;
}

export function renderObsidianFrontmatter(fields: Record<string, string | boolean | undefined>) {
  const lines = Object.entries(fields)
    .filter((entry): entry is [string, string | boolean] => entry[1] !== undefined && entry[1] !== "")
    .map(([key, value]) => `${key}: ${formatFrontmatterValue(value)}`);

  return lines.length > 0 ? ["---", ...lines, "---", ""].join("\n") : "";
}

async function ensureVaultAccessible(config: ResolvedObsidianConfig, mode: "read" | "write") {
  if (!config.enabled) {
    throw new ObsidianServiceError(
      `Obsidian ${mode === "write" ? "export" : "read/search"} is disabled. Enable the Obsidian integration in Settings or set OBSIDIAN_ENABLED=true.`,
      400,
    );
  }

  if (!config.vaultPath.trim()) {
    logEvent("warn", "Obsidian export is enabled but no vault path is configured.", {
      source: config.source,
    });
    throw new ObsidianServiceError(
      "Obsidian export is enabled, but no vault path is configured. Set OBSIDIAN_VAULT_PATH or the Obsidian integration vault path in Settings.",
      400,
    );
  }

  try {
    const details = await stat(config.vaultPath);
    if (!details.isDirectory()) {
      throw new ObsidianServiceError(
        `The configured Obsidian vault path is not a directory: ${config.vaultPath}`,
        400,
      );
    }
  } catch (error) {
    if (error instanceof ObsidianServiceError) {
      logEvent("warn", "Obsidian export is enabled but the configured vault path is invalid.", {
        vaultPath: config.vaultPath,
      });
      throw error;
    }

    logEvent("warn", "Obsidian export is enabled but the configured vault path could not be accessed.", {
      vaultPath: config.vaultPath,
      error: error instanceof Error ? error.message : "Unknown error.",
    });
    throw new ObsidianServiceError(
      `The configured Obsidian vault path could not be accessed: ${config.vaultPath}`,
      400,
    );
  }
}

async function ensureJarbisFolders(config: ResolvedObsidianConfig) {
  const rootPath = join(config.vaultPath, config.jarbisRoot);
  await mkdir(rootPath, { recursive: true });
  await Promise.all(
    Object.values(OBSIDIAN_FOLDER_MAP).map((folder) => mkdir(join(rootPath, folder), { recursive: true })),
  );
}

async function resolveUniqueNotePath(folderPath: string, baseName: string) {
  const initialPath = join(folderPath, `${baseName}.md`);
  try {
    await access(initialPath);
  } catch {
    return initialPath;
  }

  const stampedBase = `${baseName}-${formatCollisionTimestamp()}`;
  let attempt = 0;

  while (attempt < 25) {
    const candidate = join(folderPath, `${stampedBase}${attempt > 0 ? `-${attempt + 1}` : ""}.md`);
    try {
      await access(candidate);
      attempt += 1;
    } catch {
      return candidate;
    }
  }

  throw new ObsidianServiceError("Could not find a safe unique filename for the Obsidian export.", 500);
}

async function pathExists(path: string) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function listMarkdownFiles(rootPath: string, maxFiles = 500): Promise<string[]> {
  const queue = [rootPath];
  const files: string[] = [];

  while (queue.length > 0 && files.length < maxFiles) {
    const current = queue.shift();
    if (!current) {
      continue;
    }

    const entries = await readdir(current, { withFileTypes: true });
    entries.forEach((entry) => {
      const nextPath = join(current, entry.name);
      if (entry.isDirectory()) {
        queue.push(nextPath);
      } else if (entry.isFile() && extname(entry.name).toLowerCase() === ".md" && files.length < maxFiles) {
        files.push(nextPath);
      }
    });
  }

  return files;
}

function parseFrontmatter(markdown: string): { metadata: ObsidianNoteMetadata; body: string } {
  if (!markdown.startsWith("---\n")) {
    return { metadata: {}, body: markdown };
  }

  const frontmatterEnd = markdown.indexOf("\n---\n", 4);
  if (frontmatterEnd < 0) {
    return { metadata: {}, body: markdown };
  }

  const rawFrontmatter = markdown.slice(4, frontmatterEnd);
  const body = markdown.slice(frontmatterEnd + 5);
  const metadata: ObsidianNoteMetadata = {};

  rawFrontmatter.split("\n").forEach((line) => {
    const separator = line.indexOf(":");
    if (separator < 0) {
      return;
    }

    const key = line.slice(0, separator).trim();
    const rawValue = line.slice(separator + 1).trim();
    if (!key || !rawValue) {
      return;
    }

    if (rawValue === "true" || rawValue === "false") {
      metadata[key] = rawValue === "true";
      return;
    }

    metadata[key] = rawValue.replace(/^"(.*)"$/, "$1").replace(/\\"/g, "\"");
  });

  return { metadata, body };
}

function inferTitleFromMarkdown(relativePath: string, body: string, metadata: ObsidianNoteMetadata) {
  if (typeof metadata.title === "string" && metadata.title.trim()) {
    return metadata.title.trim();
  }

  const heading = body.split("\n").find((line) => line.trim().startsWith("# "));
  if (heading) {
    return heading.replace(/^#\s+/, "").trim();
  }

  return basename(relativePath, ".md");
}

function buildSnippet(body: string) {
  const line = body
    .split("\n")
    .map((item) => item.trim())
    .find((item) => item && !item.startsWith("#"));
  return line || "No preview available.";
}

function buildSearchSnippet(content: string, query: string) {
  const lowerContent = content.toLowerCase();
  const index = lowerContent.indexOf(query.toLowerCase());
  if (index < 0) {
    return "";
  }

  const start = Math.max(0, index - 80);
  const end = Math.min(content.length, index + query.length + 120);
  return content.slice(start, end).replace(/\s+/g, " ").trim();
}

async function mapFileToNoteSummary(absolutePath: string, rootPath: string): Promise<ObsidianNoteSummary> {
  const raw = await readFile(absolutePath, "utf8");
  const { metadata, body } = parseFrontmatter(raw);
  const stats = await stat(absolutePath);
  const relativePath = normalizeRelativePath(relative(rootPath, absolutePath));

  return {
    title: inferTitleFromMarkdown(relativePath, body, metadata),
    relativePath,
    folder: normalizeRelativePath(relativePath.split("/")[0] || ""),
    metadata,
    snippet: buildSnippet(body),
    updatedAt: stats.mtime.toISOString(),
  };
}

async function loadReadableConfig() {
  const config = await getResolvedObsidianConfig();
  await ensureVaultAccessible(config, "read");
  const rootPath = getVaultRootPath(config);
  return {
    config,
    rootPath,
    rootExists: await pathExists(rootPath),
  };
}

function resolveNotePath(rootPath: string, noteRelativePath: string) {
  const safeRelativePath = normalizeRelativePath(noteRelativePath).replace(/^\/+/, "");
  const absolutePath = resolve(rootPath, safeRelativePath);
  const relativeToRoot = relative(rootPath, absolutePath);
  if (relativeToRoot.startsWith("..") || isAbsolute(relativeToRoot)) {
    throw new ObsidianServiceError("Requested Obsidian note path is outside the configured Jarbis vault root.", 400);
  }

  return absolutePath;
}

export async function writeObsidianMarkdownNote(options: {
  folderKey: ObsidianFolderKey;
  title: string;
  markdown: string;
  settings?: SettingsData;
}): Promise<ObsidianExportResult> {
  const config = await getResolvedObsidianConfig(options.settings);
  const safeFileName = sanitizeObsidianFileName(options.title);
  if (!config.enabled) {
    logEvent("info", "Skipped Obsidian write because the integration is disabled.", {
      folderKey: options.folderKey,
      title: options.title,
      source: config.source,
    });
    return {
      status: "skipped",
      folderKey: options.folderKey,
      absolutePath: "",
      relativePath: "",
      filename: `${safeFileName}.md`,
      reason: "Obsidian export is disabled.",
    };
  }

  await ensureVaultAccessible(config, "write");
  await ensureJarbisFolders(config);

  const folderName = OBSIDIAN_FOLDER_MAP[options.folderKey];
  const folderPath = join(config.vaultPath, config.jarbisRoot, folderName);
  const notePath = await resolveUniqueNotePath(folderPath, safeFileName);
  await writeFileWithBackup(notePath, options.markdown.trimEnd() + "\n", {
    actor: "obsidian_export",
    reason: `write_obsidian_note:${options.folderKey}`,
    contentType: "markdown",
    metadata: {
      folderKey: options.folderKey,
      title: options.title,
    },
  });

  const relativePath = normalizeRelativePath(join(config.jarbisRoot, folderName, notePath.split(/[/\\]/).at(-1) || `${safeFileName}.md`));
  const result: ObsidianExportResult = {
    status: "written",
    folderKey: options.folderKey,
    absolutePath: notePath,
    relativePath,
    filename: notePath.split(/[/\\]/).at(-1) || `${safeFileName}.md`,
  };

  logEvent("info", "Wrote Obsidian markdown note.", {
    folderKey: options.folderKey,
    relativePath: result.relativePath,
  });

  return result;
}

export async function listObsidianNotes(options?: {
  limit?: number;
  folderKey?: ObsidianFolderKey;
}): Promise<ObsidianNoteSummary[]> {
  const { rootPath, rootExists } = await loadReadableConfig();
  if (!rootExists) {
    logEvent("info", "Obsidian Jarbis root does not exist yet; returning an empty note list.", {
      rootPath,
    });
    return [];
  }

  const searchRoot = options?.folderKey
    ? join(rootPath, OBSIDIAN_FOLDER_MAP[options.folderKey])
    : rootPath;
  if (!(await pathExists(searchRoot))) {
    return [];
  }

  const files = await listMarkdownFiles(searchRoot);
  const summaries = await Promise.all(files.map((file) => mapFileToNoteSummary(file, rootPath)));
  const sorted = summaries.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  const limited = typeof options?.limit === "number" ? sorted.slice(0, options.limit) : sorted;

  logEvent("info", "Listed Obsidian notes.", {
    count: limited.length,
  });

  return limited;
}

export async function readObsidianNote(noteRelativePath: string): Promise<ObsidianNoteDetail> {
  const normalizedPath = noteRelativePath.trim();
  if (!normalizedPath) {
    throw new ObsidianServiceError("Obsidian note path is required.", 400);
  }

  const { rootPath, rootExists } = await loadReadableConfig();
  if (!rootExists) {
    throw new ObsidianServiceError("The configured Jarbis Obsidian root does not exist yet.", 404);
  }

  const absolutePath = resolveNotePath(rootPath, normalizedPath);
  if (!(await pathExists(absolutePath))) {
    throw new ObsidianServiceError("Obsidian note not found.", 404);
  }

  const raw = await readFile(absolutePath, "utf8");
  const { metadata, body } = parseFrontmatter(raw);
  const details = await stat(absolutePath);
  const relativePath = normalizeRelativePath(relative(rootPath, absolutePath));
  const note = {
    title: inferTitleFromMarkdown(relativePath, body, metadata),
    relativePath,
    folder: normalizeRelativePath(relativePath.split("/")[0] || ""),
    metadata,
    snippet: buildSnippet(body),
    updatedAt: details.mtime.toISOString(),
    absolutePath,
    content: raw,
    body,
  };

  logEvent("info", "Read Obsidian note.", {
    relativePath,
  });

  return note;
}

export async function searchObsidianNotes(query: string, options?: {
  limit?: number;
  folderKey?: ObsidianFolderKey;
}): Promise<ObsidianNoteSearchResult[]> {
  const normalizedQuery = query.trim();
  if (!normalizedQuery) {
    return [];
  }

  const { rootPath, rootExists } = await loadReadableConfig();
  if (!rootExists) {
    logEvent("info", "Obsidian Jarbis root does not exist yet; returning empty search results.", {
      rootPath,
    });
    return [];
  }

  const searchRoot = options?.folderKey
    ? join(rootPath, OBSIDIAN_FOLDER_MAP[options.folderKey])
    : rootPath;
  if (!(await pathExists(searchRoot))) {
    return [];
  }

  const files = await listMarkdownFiles(searchRoot);
  const matches: ObsidianNoteSearchResult[] = [];

  for (const file of files) {
    if (typeof options?.limit === "number" && matches.length >= options.limit) {
      break;
    }

    const raw = await readFile(file, "utf8");
    if (!raw.toLowerCase().includes(normalizedQuery.toLowerCase())) {
      continue;
    }

    const { metadata, body } = parseFrontmatter(raw);
    const details = await stat(file);
    const relativePath = normalizeRelativePath(relative(rootPath, file));
    matches.push({
      title: inferTitleFromMarkdown(relativePath, body, metadata),
      relativePath,
      folder: normalizeRelativePath(relativePath.split("/")[0] || ""),
      matchedSnippet: buildSearchSnippet(raw, normalizedQuery) || buildSnippet(body),
      metadata,
      updatedAt: details.mtime.toISOString(),
    });
  }

  const sorted = matches.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));

  logEvent("info", "Searched Obsidian notes.", {
    query: normalizedQuery,
    count: sorted.length,
  });

  return sorted;
}

export async function getLatestObsidianNote(): Promise<ObsidianNoteDetail | null> {
  const notes = await listObsidianNotes({ limit: 1 });
  if (notes.length === 0) {
    return null;
  }

  return readObsidianNote(notes[0].relativePath);
}

export function listObsidianFolderDefinitions() {
  return OBSIDIAN_FOLDER_MAP;
}

// TODO(obsidian-linking): persist exported note paths back into Builder storage once note-link tracking is needed.
