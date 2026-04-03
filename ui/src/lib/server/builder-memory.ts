/**
 * Lightweight retrieval helpers over normalized Builder storage.
 *
 * These helpers are intentionally small and query-friendly so future agents can
 * answer what was planned, what is still pending, and what changed recently
 * without reaching into route handlers or UI state.
 */
import { listStoredBuilderRunSummaries, listStoredBuildPlans, listStoredBuildRequests } from "@/lib/server/builder-store";
import type { BuilderKnowledgeSnapshot, BuilderStoredPlan, BuilderStoredRequest } from "@/lib/types";

type BuilderPlanQuery = {
  domain?: string;
  limit?: number;
  search?: string;
};

function matchesSearch(plan: BuilderStoredPlan, search: string) {
  const haystack = [
    plan.requestTitle,
    plan.summary,
    plan.domain,
    plan.artifacts.codexPrompt,
    plan.planPayload.goal,
    ...plan.acceptanceCriteria,
  ].join(" ").toLowerCase();

  return haystack.includes(search.toLowerCase());
}

/**
 * Query normalized Builder plans by domain and free-text search.
 */
export async function queryStoredBuildPlans(query: BuilderPlanQuery = {}) {
  const plans = await listStoredBuildPlans();
  const filtered = plans.filter((plan) => {
    if (query.domain && plan.domain !== query.domain) {
      return false;
    }

    if (query.search && !matchesSearch(plan, query.search)) {
      return false;
    }

    return true;
  });

  return typeof query.limit === "number" ? filtered.slice(0, query.limit) : filtered;
}

/**
 * Return requests that have not yet reached a stored planned or archived state.
 */
export async function listPendingBuildRequests() {
  const requests = await listStoredBuildRequests();
  return requests.filter((request) => request.status !== "planned" && request.status !== "archived");
}

/**
 * Provide a compact reusable knowledge snapshot for future orchestration or
 * agent-style read paths.
 */
export async function getBuilderKnowledgeSnapshot(limit = 10): Promise<BuilderKnowledgeSnapshot> {
  const [plans, pendingRequests, recentRunSummaries] = await Promise.all([
    queryStoredBuildPlans({ limit }),
    listPendingBuildRequests(),
    listStoredBuilderRunSummaries().then((items) => items.slice(0, limit)),
  ]);

  return {
    recentPlans: plans,
    pendingRequests,
    recentRunSummaries,
  };
}

/**
 * Summarize remaining build work in a human-readable list for dashboards or
 * follow-up prompts.
 */
export function summarizeOutstandingBuildWork(requests: BuilderStoredRequest[]) {
  return requests.map((request) => `${request.title} [${request.status}]`);
}
