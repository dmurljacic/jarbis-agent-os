import { access, readdir } from "fs/promises";
import { resolve } from "path";
import { getRuntimeEnvironment } from "@/lib/server/persistence";
import type {
  RepoInspectorArchitectureSummary,
  RepoInspectorLocations,
  RepoInspectorModule,
  RepoInspectorOutput,
  RepoInspectorTopLevelFolder,
} from "@/lib/types";

type NamedFolderDescription = {
  name: string;
  description: string;
};

const KNOWN_TOP_LEVEL_FOLDERS: NamedFolderDescription[] = [
  {
    name: "ui",
    description: "Maintained Next.js app with pages, API routes, client components, and server-side services.",
  },
  {
    name: "api",
    description: "FastAPI backend surface for legacy chat flows, simulations, and Python-served endpoints.",
  },
  {
    name: "integrations",
    description: "Python integration clients for external providers such as Google Calendar and YNAB.",
  },
  {
    name: "services",
    description: "Python service workflows and synchronization jobs.",
  },
  {
    name: "scripts",
    description: "Operational scripts and bridge entry points for integrations and sync execution.",
  },
  {
    name: "simulations",
    description: "Simulation engines and supporting domain logic.",
  },
  {
    name: "data",
    description: "Local JSON fallback storage for runtime documents and Builder state.",
  },
  {
    name: "pocketbase",
    description: "PocketBase binary, data directory, and migration files for durable storage.",
  },
  {
    name: "core",
    description: "Legacy orchestration layer and older agent-routing code.",
  },
  {
    name: "agents",
    description: "Older Python domain-agent modules.",
  },
  {
    name: "models",
    description: "Legacy Python data-model definitions.",
  },
  {
    name: "tools",
    description: "Python helper tools and provider-specific utilities.",
  },
  {
    name: "tests",
    description: "Backend-focused automated tests.",
  },
  {
    name: "src",
    description: "Older frontend/client code that predates the maintained ui app.",
  },
];

const MODULE_CANDIDATES: RepoInspectorModule[] = [
  {
    name: "Next.js app surface",
    category: "frontend",
    summary: "Primary maintained product surface with app routes, pages, and client components.",
    paths: ["ui/src/app", "ui/src/components", "ui/src/lib/api.ts"],
  },
  {
    name: "Next.js server services",
    category: "backend",
    summary: "Main maintained backend logic for routes, persistence access, and domain services.",
    paths: ["ui/src/app/api", "ui/src/lib/server", "ui/src/lib/types.ts"],
  },
  {
    name: "Python backend",
    category: "backend",
    summary: "Secondary backend for simulations and older agent-oriented flows.",
    paths: ["api/server.py", "api/simulation_routes.py", "simulations"],
  },
  {
    name: "Persistence and config",
    category: "storage",
    summary: "Shared JSON and PocketBase storage adapter plus runtime configuration resolution.",
    paths: ["ui/src/lib/server/persistence.ts", "ui/src/lib/server/store.ts", "pocketbase/migrations", "data"],
  },
  {
    name: "Integration layer",
    category: "integrations",
    summary: "Provider bridges and Python integration clients for external systems.",
    paths: ["integrations", "services", "scripts", "ui/src/lib/server/google-calendar-bridge.ts"],
  },
  {
    name: "Scheduled and sync jobs",
    category: "automation",
    summary: "Cron-like routes, sync scripts, and background-oriented workflows.",
    paths: ["ui/src/app/api/reminders/process/route.ts", "ui/vercel.json", "services/money_calendar_sync.py", "scripts/run_ynab_sync.sh"],
  },
  {
    name: "Legacy agent stack",
    category: "legacy",
    summary: "Older orchestrator and agent modules that still exist alongside the maintained Next.js stack.",
    paths: ["core/orchestrator.py", "agents", "jarbis.py"],
  },
];

const LOCATION_CANDIDATES: RepoInspectorLocations = {
  frontend: ["ui/src/app", "ui/src/components", "ui/src/lib/api.ts"],
  backend: ["ui/src/app/api", "ui/src/lib/server", "api/server.py", "api"],
  storage: ["ui/src/lib/server/persistence.ts", "ui/src/lib/server/store.ts", "data", "pocketbase/migrations"],
  integrations: ["integrations", "services", "scripts", "ui/src/lib/server/google-calendar-bridge.ts"],
  routes: ["ui/src/app/api", "api/server.py", "api/simulation_routes.py"],
  services: ["ui/src/lib/server", "services", "core/orchestrator.py"],
  dataModels: ["ui/src/lib/types.ts", "ui/src/lib/server/validators.ts", "models", "pocketbase/migrations"],
  scheduledJobs: ["ui/src/app/api/reminders/process/route.ts", "ui/vercel.json", "services/money_calendar_sync.py", "scripts/run_ynab_sync.sh"],
  uiPages: ["ui/src/app", "ui/src/app/builder/page.tsx", "ui/src/app/settings/page.tsx"],
  uiComponents: ["ui/src/components", "ui/src/components/builder", "ui/src/components/settings"],
};

const CONFIG_FILE_CANDIDATES = [
  ".env",
  ".env.example",
  ".env.local",
  "README.md",
  "ui/package.json",
  "ui/next.config.ts",
  "ui/tsconfig.json",
  "ui/vercel.json",
  "pocketbase/README.md",
];

let cachedInspection: Promise<RepoInspectorOutput> | null = null;

function nowIso() {
  return new Date().toISOString();
}

async function pathExists(path: string) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function listDetectedTopLevelFolders(projectRoot: string): Promise<RepoInspectorTopLevelFolder[]> {
  const entries = await readdir(projectRoot, { withFileTypes: true });
  const entryNames = new Set(entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name));

  return KNOWN_TOP_LEVEL_FOLDERS.filter((item) => entryNames.has(item.name)).map((item) => ({
    name: item.name,
    path: item.name,
    description: item.description,
  }));
}

async function filterExistingPaths(projectRoot: string, paths: string[]) {
  const results = await Promise.all(
    paths.map(async (path) => ({
      path,
      exists: await pathExists(resolve(projectRoot, path)),
    })),
  );
  return results.filter((item) => item.exists).map((item) => item.path);
}

async function detectMajorModules(projectRoot: string) {
  const modules = await Promise.all(
    MODULE_CANDIDATES.map(async (module) => {
      const existingPaths = await filterExistingPaths(projectRoot, module.paths);
      return existingPaths.length > 0
        ? {
            ...module,
            paths: existingPaths,
          }
        : null;
    }),
  );

  return modules.filter((item): item is RepoInspectorModule => Boolean(item));
}

async function detectLocations(projectRoot: string): Promise<RepoInspectorLocations> {
  const entries = await Promise.all(
    Object.entries(LOCATION_CANDIDATES).map(async ([key, paths]) => [key, await filterExistingPaths(projectRoot, paths)] as const),
  );

  return Object.fromEntries(entries) as RepoInspectorLocations;
}

async function detectConfigFiles(projectRoot: string) {
  return filterExistingPaths(projectRoot, CONFIG_FILE_CANDIDATES);
}

function buildArchitectureSummary(locations: RepoInspectorLocations): RepoInspectorArchitectureSummary {
  const frontend = locations.frontend.includes("ui/src/app")
    ? "Frontend is centered on the maintained Next.js app under ui/src/app and ui/src/components."
    : "Frontend surface needs manual verification.";
  const backend = locations.backend.includes("ui/src/app/api")
    ? "Backend is split between maintained Next.js route handlers/services and a smaller FastAPI/Python layer."
    : "Backend surface needs manual verification.";
  const storage = locations.storage.includes("ui/src/lib/server/persistence.ts")
    ? "Storage runs through a shared JSON-or-PocketBase persistence adapter with domain helpers layered above it."
    : "Storage surface needs manual verification.";
  const integrations = locations.integrations.includes("integrations")
    ? "External integrations cluster around Python clients, scripts, and a few Next-side bridge modules."
    : "Integration surface needs manual verification.";

  return {
    frontend,
    backend,
    storage,
    integrations,
    likelyInsertionPoints: {
      routes: locations.routes,
      services: locations.services,
      dataModels: locations.dataModels,
      scheduledJobs: locations.scheduledJobs,
      uiPages: locations.uiPages,
      uiComponents: locations.uiComponents,
    },
  };
}

function buildCompactSummary(modules: RepoInspectorModule[], architectureSummary: RepoInspectorArchitectureSummary, configFiles: string[]) {
  const moduleNames = modules.map((module) => module.name).join(", ");
  const configSummary = configFiles.length > 0 ? `Config/env files include ${configFiles.join(", ")}.` : "No config files were detected.";

  return [
    `Top-level architecture surfaces: ${moduleNames}.`,
    architectureSummary.frontend,
    architectureSummary.backend,
    architectureSummary.storage,
    architectureSummary.integrations,
    `Likely route insertion points: ${architectureSummary.likelyInsertionPoints.routes.join(", ") || "none detected"}.`,
    `Likely service insertion points: ${architectureSummary.likelyInsertionPoints.services.join(", ") || "none detected"}.`,
    configSummary,
  ].join(" ");
}

async function inspectRepositoryUncached(): Promise<RepoInspectorOutput> {
  const runtime = getRuntimeEnvironment();
  const projectRoot = runtime.roots.project;
  const topLevelFolders = await listDetectedTopLevelFolders(projectRoot);
  const majorModules = await detectMajorModules(projectRoot);
  const locations = await detectLocations(projectRoot);
  const configFiles = await detectConfigFiles(projectRoot);
  const architectureSummary = buildArchitectureSummary(locations);

  return {
    generatedAt: nowIso(),
    projectRoot,
    topLevelFolders,
    majorModules,
    locations,
    configFiles,
    architectureSummary,
    compactSummary: buildCompactSummary(majorModules, architectureSummary, configFiles),
  };
}

export async function inspectRepository(options?: { forceRefresh?: boolean }) {
  if (options?.forceRefresh || !cachedInspection) {
    cachedInspection = inspectRepositoryUncached();
  }

  return cachedInspection;
}

export async function getRepositoryArchitectureSummary(options?: { forceRefresh?: boolean }) {
  const inspection = await inspectRepository(options);
  return inspection.architectureSummary;
}

export async function getRepositoryCompactSummary(options?: { forceRefresh?: boolean }) {
  const inspection = await inspectRepository(options);
  return inspection.compactSummary;
}
