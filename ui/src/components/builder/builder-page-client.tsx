"use client";

import { useEffect, useMemo, useState } from "react";
import { Copy, FileText, Play, RefreshCw, Sparkles } from "lucide-react";
import { generateBuilderDocumentationNotes, serializeBuilderDocumentationNotesToMarkdown } from "@/lib/builder-docs";
import { BUILDER_CODEX_PROMPT_TEMPLATES, generateCodexImplementationPrompt } from "@/lib/builder-codex-prompt";
import { generateBuilderQaChecklist } from "@/lib/builder-qa";
import { BUILDER_SAMPLE_REQUEST_TITLE, SAMPLE_BUILDER_CREATE_REQUEST_INPUT } from "@/lib/builder-sample";
import { EmptyState } from "@/components/app/empty-state";
import { FeedbackMessage } from "@/components/app/feedback-message";
import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch, jsonRequest } from "@/lib/api";
import type {
  BackupEntry,
  BackupRestoreResult,
  BuilderCodexPromptVariant,
  BuilderCreateRequestInput,
  BuilderStoredPlan,
  BuilderStoredRequest,
  ExecutionAgentResult,
  ObsidianExportResult,
} from "@/lib/types";

type FeedbackTone = "success" | "error" | "neutral";
type CopiedArtifact = "prompt" | "notes" | null;

type BuilderDraft = BuilderCreateRequestInput;

const defaultDraft: BuilderDraft = {
  title: "",
  description: "",
  status: "new",
  priority: "medium",
  requestedBy: "",
  domain: "general",
  notes: "",
  context: "",
  goals: [],
  constraints: [],
};

const suggestedDomains = [
  "general",
  "finance",
  "calendar",
  "groceries",
  "housing",
  "yard",
  "streaming",
  "email",
  "travel",
  "meal-planning",
] as const;

function SectionCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="rounded-3xl border-border/70 bg-card/90">
      <CardHeader className="pb-4">
        <CardTitle className="text-lg">{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

function formatDateTime(value: string) {
  return value
    ? new Date(value).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "Not generated yet";
}

function shortText(value: string, limit = 140) {
  return value.length > limit ? `${value.slice(0, limit - 3).trim()}...` : value;
}

function buildGoalPreview(request: BuilderStoredRequest) {
  return request.requestPayload.goals.length > 0
    ? request.requestPayload.goals.join(" • ")
    : shortText(request.description, 120);
}

export function BuilderPageClient({
  initialRequests,
  initialSelectedRequestId,
  initialPlan,
  planGenerationEnabled,
  obsidianExportEnabled,
  executionEnabled,
}: {
  initialRequests: BuilderStoredRequest[];
  initialSelectedRequestId?: string;
  initialPlan: BuilderStoredPlan | null;
  planGenerationEnabled: boolean;
  obsidianExportEnabled: boolean;
  executionEnabled: boolean;
}) {
  const [draft, setDraft] = useState<BuilderDraft>(defaultDraft);
  const [requests, setRequests] = useState(initialRequests);
  const [selectedRequestId, setSelectedRequestId] = useState(initialSelectedRequestId || initialRequests[0]?.id || "");
  const [selectedPlan, setSelectedPlan] = useState<BuilderStoredPlan | null>(initialPlan);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [runningExample, setRunningExample] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [exportingObsidian, setExportingObsidian] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [feedbackTone, setFeedbackTone] = useState<FeedbackTone>("neutral");
  const [planMissing, setPlanMissing] = useState(false);
  const [planError, setPlanError] = useState("");
  const [executionError, setExecutionError] = useState("");
  const [executionResult, setExecutionResult] = useState<ExecutionAgentResult | null>(null);
  const [backupsLoading, setBackupsLoading] = useState(false);
  const [backupsError, setBackupsError] = useState("");
  const [backups, setBackups] = useState<BackupEntry[]>([]);
  const [restoringBackupPath, setRestoringBackupPath] = useState("");
  const [promptVariant, setPromptVariant] = useState<BuilderCodexPromptVariant>("implementation");
  const [copiedArtifact, setCopiedArtifact] = useState<CopiedArtifact>(null);

  const selectedRequest = useMemo(
    () => requests.find((item) => item.id === selectedRequestId) || null,
    [requests, selectedRequestId],
  );
  const selectedPromptTemplate = BUILDER_CODEX_PROMPT_TEMPLATES[promptVariant];
  const generatedCodexPrompt = useMemo(
    () => (selectedPlan ? generateCodexImplementationPrompt(selectedPlan, { variant: promptVariant }) : ""),
    [selectedPlan, promptVariant],
  );
  const qaChecklist = useMemo(
    () => (selectedPlan ? selectedPlan.planPayload.qaChecklist || generateBuilderQaChecklist(selectedPlan.planPayload) : null),
    [selectedPlan],
  );
  const documentationNotes = useMemo(
    () => (selectedPlan ? selectedPlan.planPayload.documentationNotes || generateBuilderDocumentationNotes(selectedPlan.planPayload) : null),
    [selectedPlan],
  );
  const documentationNotesMarkdown = useMemo(
    () => (documentationNotes ? serializeBuilderDocumentationNotesToMarkdown(documentationNotes) : ""),
    [documentationNotes],
  );

  async function refreshRequests(preserveSelection = true) {
    setRefreshing(true);

    try {
      const next = await apiFetch<BuilderStoredRequest[]>("/api/builder/requests");
      setRequests(next);
      if (!preserveSelection) {
        setSelectedRequestId(next[0]?.id || "");
      } else if (selectedRequestId && !next.some((item) => item.id === selectedRequestId)) {
        setSelectedRequestId(next[0]?.id || "");
      }
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Could not refresh build requests.");
      setFeedbackTone("error");
    } finally {
      setRefreshing(false);
    }
  }

  function patchRequestStatus(id: string, status: BuilderStoredRequest["status"]) {
    setRequests((current) =>
      current.map((item) =>
        item.id === id
          ? {
              ...item,
              status,
              updatedAt: new Date().toISOString(),
            }
          : item,
      ),
    );
  }

  async function loadStoredPlan(requestId: string, allowMissing = true) {
    setLoadingPlan(true);
    setPlanError("");

    try {
      const plan = await apiFetch<BuilderStoredPlan>(`/api/builder/requests/${requestId}/plan`);
      setSelectedPlan(plan);
      setPlanMissing(false);
      setExecutionError("");
      setExecutionResult(null);
      setCopiedArtifact(null);
      return plan;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not load build plan.";
      if (allowMissing && message.toLowerCase().includes("not found")) {
        setSelectedPlan(null);
        setPlanMissing(true);
        setPlanError("");
        return null;
      }

      setPlanError(message);
      setSelectedPlan(null);
      setPlanMissing(false);
      return null;
    } finally {
      setLoadingPlan(false);
    }
  }

  async function generatePlan(requestId: string) {
    if (!requestId) {
      return;
    }

    if (!planGenerationEnabled) {
      const message = "Builder plan generation is currently disabled by feature flag. You can still capture requests and review existing plans.";
      setPlanError("");
      setPlanMissing(true);
      setFeedback(message);
      setFeedbackTone("neutral");
      return null;
    }

    setGenerating(true);
    setPlanError("");
    setPlanMissing(false);
    patchRequestStatus(requestId, "planning");

    try {
      const plan = await apiFetch<BuilderStoredPlan>(`/api/builder/requests/${requestId}/plan`, {
        method: "POST",
      });
      setSelectedPlan(plan);
      setExecutionError("");
      setExecutionResult(null);
      setCopiedArtifact(null);
      patchRequestStatus(requestId, "planned");
      setFeedback("Build plan generated and stored.");
      setFeedbackTone("success");
      await refreshRequests(true);
      return plan;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not generate build plan.";
      setPlanError(message);
      patchRequestStatus(requestId, "new");
      setFeedback(message);
      setFeedbackTone("error");
      return null;
    } finally {
      setGenerating(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFeedback("");
    setFeedbackTone("neutral");

    try {
      const created = await apiFetch<BuilderStoredRequest>(
        "/api/builder/requests",
        jsonRequest(draft, { method: "POST" }),
      );

      setRequests((current) => [created, ...current.filter((item) => item.id !== created.id)]);
      setSelectedRequestId(created.id);
      setSelectedPlan(null);
      setExecutionResult(null);
      setExecutionError("");
      setPlanMissing(true);
      setDraft(defaultDraft);
      if (planGenerationEnabled) {
        setFeedback("Build request created. Generating plan...");
        setFeedbackTone("success");
        await generatePlan(created.id);
      } else {
        setFeedback("Build request created. Plan generation is currently disabled by feature flag.");
        setFeedbackTone("neutral");
      }
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Could not create build request.");
      setFeedbackTone("error");
    } finally {
      setSubmitting(false);
    }
  }

  async function runExampleWorkflow() {
    if (runningExample) {
      return;
    }

    setRunningExample(true);
    setFeedback("");
    setFeedbackTone("neutral");

    try {
      const existing = requests.find(
        (item) =>
          item.title.trim().toLowerCase() === SAMPLE_BUILDER_CREATE_REQUEST_INPUT.title.trim().toLowerCase()
          && item.description.trim() === SAMPLE_BUILDER_CREATE_REQUEST_INPUT.description.trim(),
      );

      let targetRequest = existing || null;

      if (!targetRequest) {
        const created = await apiFetch<BuilderStoredRequest>(
          "/api/builder/requests",
          jsonRequest(SAMPLE_BUILDER_CREATE_REQUEST_INPUT, { method: "POST" }),
        );
        targetRequest = created;
        setRequests((current) => [created, ...current.filter((item) => item.id !== created.id)]);
      }

      if (!targetRequest) {
        throw new Error("Example build request could not be resolved.");
      }

      setSelectedRequestId(targetRequest.id);
      setSelectedPlan(null);
      setExecutionResult(null);
      setExecutionError("");
      setCopiedArtifact(null);

      if (planGenerationEnabled) {
        setFeedback(`Running the Builder example for "${BUILDER_SAMPLE_REQUEST_TITLE}"...`);
        setFeedbackTone("success");
        await generatePlan(targetRequest.id);
      } else {
        const existingPlan = await loadStoredPlan(targetRequest.id, true);
        setFeedback(existingPlan
          ? "Loaded the stored example request and plan. Plan generation is currently disabled by feature flag."
          : "Loaded the example request. Plan generation is currently disabled by feature flag.");
        setFeedbackTone("neutral");
      }
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Could not run the example Builder workflow.");
      setFeedbackTone("error");
    } finally {
      setRunningExample(false);
    }
  }

  async function copyCodexPrompt() {
    if (!generatedCodexPrompt) {
      return;
    }

    try {
      await navigator.clipboard.writeText(generatedCodexPrompt);
      setCopiedArtifact("prompt");
      setFeedback(`${selectedPromptTemplate.label} prompt copied to clipboard.`);
      setFeedbackTone("success");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Could not copy Codex prompt.");
      setFeedbackTone("error");
    }
  }

  async function copyDocumentationNotes() {
    if (!documentationNotesMarkdown) {
      return;
    }

    try {
      await navigator.clipboard.writeText(documentationNotesMarkdown);
      setCopiedArtifact("notes");
      setFeedback("Implementation notes copied to clipboard.");
      setFeedbackTone("success");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Could not copy implementation notes.");
      setFeedbackTone("error");
    }
  }

  async function exportPlanToObsidian(requestId: string) {
    if (!requestId || exportingObsidian) {
      return;
    }

    setExportingObsidian(true);

    try {
      const result = await apiFetch<ObsidianExportResult>(`/api/builder/requests/${requestId}/obsidian`, {
        method: "POST",
      });
      await loadStoredPlan(requestId, false);
      setFeedback(
        result.status === "written"
          ? `Exported build plan to Obsidian at ${result.relativePath || result.filename}.`
          : result.reason || "Skipped Obsidian export.",
      );
      setFeedbackTone(result.status === "written" ? "success" : "neutral");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Could not export this build plan to Obsidian.");
      setFeedbackTone("error");
    } finally {
      setExportingObsidian(false);
    }
  }

  async function loadRollbackBackups(request: BuilderStoredRequest | null, plan: BuilderStoredPlan | null) {
    if (!request) {
      setBackups([]);
      setBackupsError("");
      return;
    }

    setBackupsLoading(true);
    setBackupsError("");

    try {
      const queries = [
        `/api/backups?recordScope=builder_requests&recordId=${encodeURIComponent(request.id)}&limit=8`,
      ];

      if (plan) {
        queries.push(`/api/backups?recordScope=build_plans&recordId=${encodeURIComponent(plan.id)}&limit=8`);
        if (plan.latestRunSummary?.id) {
          queries.push(`/api/backups?recordScope=agent_run_summaries&recordId=${encodeURIComponent(plan.latestRunSummary.id)}&limit=8`);
        }
      }

      const responses = await Promise.all(queries.map((query) => apiFetch<BackupEntry[]>(query)));
      const merged = responses
        .flat()
        .reduce<BackupEntry[]>((items, entry) => {
          if (items.some((existing) => existing.backupPath === entry.backupPath)) {
            return items;
          }
          items.push(entry);
          return items;
        }, [])
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt));

      setBackups(merged);
    } catch (error) {
      setBackups([]);
      setBackupsError(error instanceof Error ? error.message : "Could not load rollback backups.");
    } finally {
      setBackupsLoading(false);
    }
  }

  async function executeStoredPlan(requestId: string) {
    if (!requestId || !selectedPlan || executing) {
      return;
    }

    if (!executionEnabled) {
      setExecutionError("");
      setFeedback("Execution Agent runs are currently disabled by feature flag. You can still copy the prompt and run it manually.");
      setFeedbackTone("neutral");
      return;
    }

    setExecuting(true);
    setExecutionError("");
    setFeedback("");

    try {
      const result = await apiFetch<ExecutionAgentResult>(`/api/builder/requests/${requestId}/execute`, {
        method: "POST",
      });
      setExecutionResult(result);
      setFeedback(
        result.changedFiles.length > 0
          ? `Execution Agent completed with ${result.changedFiles.length} changed file${result.changedFiles.length === 1 ? "" : "s"}. No commit was created.`
          : "Execution Agent completed. No working-tree file changes were detected, and no commit was created.",
      );
      setFeedbackTone("success");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not execute the stored Builder plan.";
      setExecutionError(message);
      setExecutionResult(null);
      setFeedback(message);
      setFeedbackTone("error");
    } finally {
      setExecuting(false);
    }
  }

  async function restoreBackup(backupPath: string) {
    if (!backupPath || restoringBackupPath) {
      return;
    }

    setRestoringBackupPath(backupPath);
    setBackupsError("");

    try {
      const result = await apiFetch<BackupRestoreResult>(
        "/api/backups/restore",
        jsonRequest({ backupPath }, { method: "POST" }),
      );
      await refreshRequests(true);
      if (selectedRequestId) {
        await loadStoredPlan(selectedRequestId, true);
      }
      await loadRollbackBackups(
        requests.find((item) => item.id === selectedRequestId) || selectedRequest,
        selectedPlan,
      );
      setFeedback(`Restored backup to ${result.restoredTo}.`);
      setFeedbackTone("success");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not restore backup.";
      setBackupsError(message);
      setFeedback(message);
      setFeedbackTone("error");
    } finally {
      setRestoringBackupPath("");
    }
  }

  useEffect(() => {
    if (!selectedRequestId) {
      setSelectedPlan(null);
      setPlanMissing(false);
      setPlanError("");
      return;
    }

    const request = requests.find((item) => item.id === selectedRequestId);
    if (!request) {
      return;
    }

    if (selectedPlan?.buildRequestId === request.id) {
      return;
    }

    void loadStoredPlan(request.id, true);
  }, [selectedRequestId, requests, selectedPlan]);

  useEffect(() => {
    if (!copiedArtifact) {
      return;
    }

    const timer = window.setTimeout(() => setCopiedArtifact(null), 1800);
    return () => window.clearTimeout(timer);
  }, [copiedArtifact]);

  useEffect(() => {
    setCopiedArtifact(null);
  }, [promptVariant, selectedRequestId]);

  useEffect(() => {
    setExecutionError("");
    setExecutionResult(null);
  }, [selectedRequestId]);

  useEffect(() => {
    void loadRollbackBackups(selectedRequest, selectedPlan);
  }, [selectedRequest, selectedPlan]);

  return (
    <div className="space-y-8">
              <PageHeader
        eyebrow="Builder Agent"
        title="Jarbis Builder"
        description="Capture product ideas, turn them into stored build requests, and review generated implementation plans without leaving the main Jarbis workspace."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              className="rounded-2xl"
              onClick={runExampleWorkflow}
              disabled={runningExample || submitting || generating}
            >
              <Sparkles className="mr-2 h-4 w-4" />
              {runningExample ? "Running example..." : "Run example workflow"}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="rounded-2xl"
              onClick={() => refreshRequests(true)}
              disabled={refreshing}
            >
              <RefreshCw className={`mr-2 h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            {selectedRequest ? <StatusBadge status={selectedRequest.status} /> : null}
          </div>
        }
      />

      {feedback ? <FeedbackMessage tone={feedbackTone} message={feedback} /> : null}
      {!planGenerationEnabled ? (
        <FeedbackMessage
          tone="neutral"
          message="Builder plan generation is turned off by feature flag. Existing requests and saved plans remain visible."
        />
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <div className="space-y-6">
          <SectionCard
            title="Create Build Request"
            description="Start with the smallest amount of detail that still gives the Builder Agent useful direction."
          >
            <div className="rounded-2xl border border-border bg-background/60 px-4 py-3 text-sm text-muted-foreground">
              Example available:
              {" "}
              <span className="font-medium text-foreground">{BUILDER_SAMPLE_REQUEST_TITLE}</span>
              . Use
              {" "}
              <span className="font-medium text-foreground">Run example workflow</span>
              {" "}
              to create the request, generate the plan, and render the prompt, QA checklist, and implementation notes through the live Builder flow.
            </div>
            <form className="space-y-4" onSubmit={handleSubmit}>
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground" htmlFor="builder-title">
                  Title
                </label>
                <Input
                  id="builder-title"
                  value={draft.title}
                  onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
                  placeholder="Add YNAB target categories to my calendar"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground" htmlFor="builder-domain">
                    Domain
                  </label>
                  <select
                    id="builder-domain"
                    value={draft.domain}
                    onChange={(event) => setDraft((current) => ({ ...current, domain: event.target.value }))}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    {suggestedDomains.map((domain) => (
                      <option key={domain} value={domain}>
                        {domain}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground" htmlFor="builder-priority">
                    Priority
                  </label>
                  <select
                    id="builder-priority"
                    value={draft.priority}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        priority: event.target.value as BuilderDraft["priority"],
                      }))
                    }
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground" htmlFor="builder-description">
                  Description
                </label>
                <Textarea
                  id="builder-description"
                  value={draft.description}
                  onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))}
                  placeholder="Describe the feature, workflow, or system you want Jarbis to help build."
                  className="min-h-36"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground" htmlFor="builder-notes">
                  Notes
                </label>
                <Textarea
                  id="builder-notes"
                  value={draft.notes}
                  onChange={(event) => setDraft((current) => ({ ...current, notes: event.target.value }))}
                  placeholder="Optional implementation notes, caveats, or constraints you want called out."
                />
              </div>

              <Button
                type="submit"
                className="w-full rounded-2xl"
                disabled={submitting || generating || runningExample}
              >
                <Sparkles className="mr-2 h-4 w-4" />
                {submitting ? "Creating request..." : generating ? "Generating plan..." : "Create and generate plan"}
              </Button>
            </form>
          </SectionCard>

          <SectionCard
            title="Build Requests"
            description="Review prior requests, their current planning state, and the latest stored plan."
          >
            {requests.length === 0 ? (
              <EmptyState
                title="No build requests yet"
                detail="Create your first Builder request to start capturing architecture-ready product ideas."
              />
            ) : (
              <ScrollArea className="max-h-[34rem] pr-1">
                <div className="space-y-3">
                  {requests.map((request) => {
                    const active = request.id === selectedRequestId;
                    return (
                      <button
                        key={request.id}
                        type="button"
                        onClick={() => {
                          setSelectedRequestId(request.id);
                          setPlanError("");
                          setPlanMissing(false);
                        }}
                        className={`w-full rounded-2xl border px-4 py-4 text-left transition ${
                          active
                            ? "border-primary/30 bg-primary/10"
                            : "border-border bg-background hover:border-primary/20 hover:bg-muted/50"
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="font-medium text-foreground">{request.title}</div>
                            <div className="text-sm text-muted-foreground">{shortText(request.description, 150)}</div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge status={request.status} />
                            <StatusBadge status={request.priority} />
                          </div>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                          <span>{request.domain || "general"}</span>
                          <span>Updated {formatDateTime(request.updatedAt)}</span>
                          <span>{buildGoalPreview(request)}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </ScrollArea>
            )}
          </SectionCard>
        </div>

        <div className="space-y-6">
          <SectionCard
            title={selectedRequest ? selectedRequest.title : "Build Plan"}
            description={
              selectedRequest
                ? `Domain: ${selectedRequest.domain || "general"}`
                : "Select a build request to inspect the generated implementation plan."
            }
          >
            {!selectedRequest ? (
              <EmptyState
                title="Pick a build request"
                detail="Your generated Builder plan will appear here once you select a stored request."
              />
            ) : (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center gap-3">
                  <StatusBadge status={selectedRequest.status} />
                  <StatusBadge status={selectedRequest.priority} />
                  <span className="text-sm text-muted-foreground">Requested by {selectedRequest.requestedBy || "local-user"}</span>
                  {selectedPlan?.artifacts.obsidianNote ? (
                    <span className="text-sm text-muted-foreground">
                      Obsidian note: {selectedPlan.artifacts.obsidianNote.relativePath}
                    </span>
                  ) : null}
                  {selectedPlan && executionEnabled ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="rounded-2xl"
                      onClick={() => executeStoredPlan(selectedRequest.id)}
                      disabled={executing}
                    >
                      <Play className="mr-2 h-4 w-4" />
                      {executing ? "Executing..." : "Execute with Codex"}
                    </Button>
                  ) : null}
                  {selectedPlan && obsidianExportEnabled ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="rounded-2xl"
                      onClick={() => exportPlanToObsidian(selectedRequest.id)}
                      disabled={exportingObsidian}
                    >
                      <FileText className="mr-2 h-4 w-4" />
                      {exportingObsidian ? "Exporting to Obsidian..." : "Export to Obsidian"}
                    </Button>
                  ) : null}
                </div>

                {loadingPlan ? (
                  <FeedbackMessage tone="neutral" message="Loading stored build plan..." />
                ) : planError ? (
                  <FeedbackMessage tone="error" message={planError} />
                ) : planMissing || !selectedPlan ? (
                  <div className="space-y-4">
                    <EmptyState
                      title="No stored build plan yet"
                      detail={
                        planGenerationEnabled
                          ? "Generate a plan for this request to populate the Builder output and Codex prompt."
                          : "Builder plan generation is disabled right now. You can still keep the request here and review any previously stored plans."
                      }
                    />
                    {planGenerationEnabled ? (
                      <Button
                        type="button"
                        className="rounded-2xl"
                        onClick={() => generatePlan(selectedRequest.id)}
                        disabled={generating}
                      >
                        <Sparkles className="mr-2 h-4 w-4" />
                        {generating ? "Generating..." : "Generate plan"}
                      </Button>
                    ) : null}
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="grid gap-4 xl:grid-cols-2">
                      <Card className="rounded-2xl border-border/70 bg-background/50">
                        <CardHeader className="pb-3">
                          <CardTitle className="text-base">Goal</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <p className="text-sm leading-6 text-muted-foreground">{selectedPlan.planPayload.goal}</p>
                        </CardContent>
                      </Card>

                      <Card className="rounded-2xl border-border/70 bg-background/50">
                        <CardHeader className="pb-3">
                          <CardTitle className="text-base">Systems Impacted</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                          {selectedPlan.planPayload.systemsImpacted.map((system) => (
                            <div key={system.key} className="rounded-2xl border border-border bg-card px-4 py-3">
                              <div className="font-medium text-foreground">{system.label}</div>
                              <div className="mt-1 text-sm text-muted-foreground">{system.reason}</div>
                              {system.existingModules.length > 0 ? (
                                <div className="mt-2 text-xs text-muted-foreground">
                                  {system.existingModules.join(", ")}
                                </div>
                              ) : null}
                            </div>
                          ))}
                        </CardContent>
                      </Card>
                    </div>

                    <Card className="rounded-2xl border-border/70 bg-background/50">
                      <CardHeader className="pb-3">
                        <CardTitle className="text-base">Architecture</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <p className="text-sm leading-6 text-muted-foreground">{selectedPlan.planPayload.proposedArchitecture.summary}</p>
                        <div className="grid gap-3 lg:grid-cols-2">
                          {selectedPlan.planPayload.proposedArchitecture.components.map((component) => (
                            <div key={component.name} className="rounded-2xl border border-border bg-card px-4 py-3">
                              <div className="font-medium text-foreground">{component.name}</div>
                              <div className="mt-1 text-sm text-muted-foreground">{component.responsibility}</div>
                              <div className="mt-2 text-xs text-muted-foreground">
                                {component.insertionPoints.join(", ")}
                              </div>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>

                    <div className="grid gap-4 xl:grid-cols-2">
                      <Card className="rounded-2xl border-border/70 bg-background/50">
                        <CardHeader className="pb-3">
                          <CardTitle className="text-base">File-Level Tasks</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                          {selectedPlan.planPayload.fileLevelTaskList.map((task) => (
                            <div key={`${task.path}-${task.action}`} className="rounded-2xl border border-border bg-card px-4 py-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <code className="text-sm text-foreground">{task.path}</code>
                                <span className="rounded-full border border-border px-2 py-1 text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                                  {task.action}
                                </span>
                              </div>
                              <div className="mt-2 text-sm text-muted-foreground">{task.summary}</div>
                            </div>
                          ))}
                        </CardContent>
                      </Card>

                      <Card className="rounded-2xl border-border/70 bg-background/50">
                        <CardHeader className="pb-3">
                          <CardTitle className="text-base">Risks / Edge Cases</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                          {selectedPlan.planPayload.risksEdgeCases.map((issue) => (
                            <div key={`${issue.type}-${issue.title}`} className="rounded-2xl border border-border bg-card px-4 py-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-full border border-border px-2 py-1 text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                                  {issue.type.replace("_", " ")}
                                </span>
                                <div className="font-medium text-foreground">{issue.title}</div>
                              </div>
                              <div className="mt-2 text-sm text-muted-foreground">{issue.description}</div>
                              {issue.mitigation ? (
                                <div className="mt-2 text-sm text-foreground">Mitigation: {issue.mitigation}</div>
                              ) : null}
                            </div>
                          ))}
                        </CardContent>
                      </Card>
                    </div>

                    <div className="grid gap-4 xl:grid-cols-2">
                      <Card className="rounded-2xl border-border/70 bg-background/50">
                        <CardHeader className="pb-3">
                          <CardTitle className="text-base">Test Plan</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                          {selectedPlan.planPayload.testPlan.map((test) => (
                            <div key={`${test.layer}-${test.area}-${test.scenario}`} className="rounded-2xl border border-border bg-card px-4 py-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-full border border-border px-2 py-1 text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                                  {test.layer}
                                </span>
                                <div className="font-medium text-foreground">{test.area}</div>
                              </div>
                              <div className="mt-2 text-sm text-muted-foreground">{test.scenario}</div>
                            </div>
                          ))}
                        </CardContent>
                      </Card>
                    </div>

                    {qaChecklist ? (
                      <Card className="rounded-2xl border-border/70 bg-background/50">
                        <CardHeader className="pb-3">
                          <CardTitle className="text-base">QA Checklist</CardTitle>
                          <CardDescription>{qaChecklist.summary}</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          <div className="grid gap-3 xl:grid-cols-2">
                            {qaChecklist.sections.map((section) => (
                              <div key={section.key} className="rounded-2xl border border-border bg-card px-4 py-3">
                                <div className="font-medium text-foreground">{section.title}</div>
                                <div className="mt-3 space-y-2">
                                  {section.items.map((item) => (
                                    <div key={item} className="text-sm leading-6 text-muted-foreground">
                                      {item}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        </CardContent>
                      </Card>
                    ) : null}

                    {selectedPlan ? (
                      <Card className="rounded-2xl border-border/70 bg-background/50">
                        <CardHeader className="pb-3">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <CardTitle className="text-base">Execution Agent</CardTitle>
                              <CardDescription>
                                Runs the stored Builder Codex prompt against this repo and reports file changes without auto-committing.
                              </CardDescription>
                            </div>
                            <Button
                              type="button"
                              variant="outline"
                              className="rounded-2xl"
                              onClick={() => executeStoredPlan(selectedRequest.id)}
                              disabled={executing || !executionEnabled}
                            >
                              <Play className="mr-2 h-4 w-4" />
                              {executing ? "Executing..." : "Run execution"}
                            </Button>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          {!executionEnabled ? (
                            <FeedbackMessage
                              tone="neutral"
                              message="Execution Agent runs are disabled by feature flag. You can still copy the stored Codex prompt and run it manually."
                            />
                          ) : executionError ? (
                            <FeedbackMessage tone="error" message={executionError} />
                          ) : executionResult ? (
                            <>
                              <div className="grid gap-3 xl:grid-cols-2">
                                <div className="rounded-2xl border border-border bg-card px-4 py-3">
                                  <div className="font-medium text-foreground">Run Summary</div>
                                  <div className="mt-2 text-sm leading-6 text-muted-foreground">{executionResult.summary}</div>
                                  <div className="mt-3 text-xs text-muted-foreground">
                                    Provider: {executionResult.provider} | Model: {executionResult.model}
                                  </div>
                                  <div className="mt-1 text-xs text-muted-foreground">
                                    Completed {formatDateTime(executionResult.completedAt)}
                                  </div>
                                </div>
                                <div className="rounded-2xl border border-border bg-card px-4 py-3">
                                  <div className="font-medium text-foreground">Commit Safety</div>
                                  <div className="mt-2 text-sm leading-6 text-muted-foreground">
                                    No commit was created automatically. Review the changed files and git diff before deciding whether to commit.
                                  </div>
                                  <div className="mt-3 text-xs text-muted-foreground">
                                    commitPending: {executionResult.commitPending ? "true" : "false"} | autoCommitted: false
                                  </div>
                                  {executionResult.workspaceBackupPath ? (
                                    <div className="mt-1 text-xs text-muted-foreground">
                                      Workspace backup: {executionResult.workspaceBackupPath}
                                    </div>
                                  ) : null}
                                </div>
                              </div>

                              <div className="rounded-2xl border border-border bg-card px-4 py-3">
                                <div className="font-medium text-foreground">Changed Files</div>
                                <div className="mt-3 space-y-3">
                                  {executionResult.changedFiles.length > 0 ? (
                                    executionResult.changedFiles.map((file) => (
                                      <div key={`${file.path}-${file.afterStatus}`} className="rounded-2xl border border-border bg-background px-4 py-3">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <code className="text-sm text-foreground">{file.path}</code>
                                          <span className="rounded-full border border-border px-2 py-1 text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                                            {`${file.beforeStatus || "clean"} -> ${file.afterStatus || "clean"}`}
                                          </span>
                                        </div>
                                      </div>
                                    ))
                                  ) : (
                                    <div className="text-sm leading-6 text-muted-foreground">
                                      No working-tree delta was detected from git status after the execution run.
                                    </div>
                                  )}
                                </div>
                              </div>

                              <Textarea
                                readOnly
                                value={executionResult.output}
                                placeholder="The execution agent summary will appear here after a run."
                                className="min-h-[14rem] font-mono text-xs leading-6"
                              />
                            </>
                          ) : (
                            <div className="text-sm leading-6 text-muted-foreground">
                              Run the stored plan when you are ready to let the local coding model inspect the repo and apply changes. The execution result will show changed files and final output here.
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    ) : null}

                    <Card className="rounded-2xl border-border/70 bg-background/50">
                      <CardHeader className="pb-3">
                        <CardTitle className="text-base">Rollback / Backups</CardTitle>
                        <CardDescription>
                          Review available Builder backups for this request and explicitly restore a selected snapshot.
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        {backupsLoading ? (
                          <FeedbackMessage tone="neutral" message="Loading available backups..." />
                        ) : backupsError ? (
                          <FeedbackMessage tone="error" message={backupsError} />
                        ) : backups.length === 0 ? (
                          <div className="text-sm leading-6 text-muted-foreground">
                            No Builder-targeted backups were found for this request yet.
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {backups.map((backup) => (
                              <div key={backup.backupPath} className="rounded-2xl border border-border bg-card px-4 py-3">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                  <div className="space-y-1">
                                    <div className="font-medium text-foreground">
                                      {backup.recordScope || backup.contentType}
                                    </div>
                                    <div className="text-sm text-muted-foreground">
                                      {backup.reason}
                                    </div>
                                  </div>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    className="rounded-2xl"
                                    onClick={() => restoreBackup(backup.backupPath)}
                                    disabled={restoringBackupPath === backup.backupPath}
                                  >
                                    {restoringBackupPath === backup.backupPath ? "Restoring..." : "Restore"}
                                  </Button>
                                </div>
                                <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
                                  <span>{formatDateTime(backup.createdAt)}</span>
                                  <span>actor: {backup.actor}</span>
                                  <span>type: {backup.contentType}</span>
                                  {backup.recordId ? <span>record: {backup.recordId}</span> : null}
                                </div>
                                <div className="mt-2 text-xs text-muted-foreground">
                                  {backup.backupPath}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </CardContent>
                    </Card>

                    {documentationNotes ? (
                      <Card className="rounded-2xl border-border/70 bg-background/50">
                        <CardHeader className="pb-3">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <CardTitle className="text-base">Implementation Notes</CardTitle>
                              <CardDescription>{documentationNotes.summary}</CardDescription>
                            </div>
                            <Button
                              type="button"
                              variant="outline"
                              className="rounded-2xl"
                              onClick={copyDocumentationNotes}
                              disabled={!documentationNotesMarkdown}
                            >
                              <Copy className="mr-2 h-4 w-4" />
                              {copiedArtifact === "notes" ? "Copied notes" : "Copy notes"}
                            </Button>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          <div className="grid gap-3 xl:grid-cols-2">
                            <div className="rounded-2xl border border-border bg-card px-4 py-3">
                              <div className="font-medium text-foreground">What Feature Was Added</div>
                              <div className="mt-2 text-sm leading-6 text-muted-foreground">{documentationNotes.whatFeatureWasAdded}</div>
                            </div>
                            <div className="rounded-2xl border border-border bg-card px-4 py-3">
                              <div className="font-medium text-foreground">Known Limitations</div>
                              <div className="mt-3 space-y-2">
                                {documentationNotes.knownLimitations.map((item) => (
                                  <div key={item} className="text-sm leading-6 text-muted-foreground">
                                    {item}
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>

                          <div className="grid gap-3 xl:grid-cols-2">
                            {[
                              { title: "New Env Vars", items: documentationNotes.newEnvVars },
                              { title: "Setup / Migration Steps", items: documentationNotes.setupMigrationSteps },
                              { title: "New Routes / Endpoints", items: documentationNotes.newRoutesEndpoints },
                              { title: "New Pages / Views", items: documentationNotes.newPagesViews },
                              { title: "New Collections / Models", items: documentationNotes.newCollectionsModels },
                              { title: "How To Test Locally", items: documentationNotes.localTestingSteps },
                            ].map((section) => (
                              <div key={section.title} className="rounded-2xl border border-border bg-card px-4 py-3">
                                <div className="font-medium text-foreground">{section.title}</div>
                                <div className="mt-3 space-y-2">
                                  {section.items.length > 0 ? (
                                    section.items.map((item) => (
                                      <div key={item} className="text-sm leading-6 text-muted-foreground">
                                        {item}
                                      </div>
                                    ))
                                  ) : (
                                    <div className="text-sm leading-6 text-muted-foreground">None identified from the current plan.</div>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>

                          <Textarea
                            readOnly
                            value={documentationNotesMarkdown}
                            placeholder="Implementation notes will appear here once a plan includes documentation guidance."
                            className="min-h-[18rem] font-mono text-xs leading-6"
                          />
                        </CardContent>
                      </Card>
                    ) : null}

                    <Card className="rounded-2xl border-border/70 bg-background/50">
                      <CardHeader className="pb-3">
                        <CardTitle className="text-base">Acceptance Criteria</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-2">
                        {selectedPlan.planPayload.acceptanceCriteria.map((criterion) => (
                          <div key={criterion} className="rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
                            {criterion}
                          </div>
                        ))}
                      </CardContent>
                    </Card>

                    <Card className="rounded-2xl border-border/70 bg-background/50">
                      <CardHeader className="pb-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <CardTitle className="text-base">Codex Prompt</CardTitle>
                            <CardDescription>{selectedPromptTemplate.summary}</CardDescription>
                          </div>
                          <div className="flex flex-wrap items-center gap-3">
                            <select
                              value={promptVariant}
                              onChange={(event) => setPromptVariant(event.target.value as BuilderCodexPromptVariant)}
                              className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                            >
                              {Object.entries(BUILDER_CODEX_PROMPT_TEMPLATES).map(([value, template]) => (
                                <option key={value} value={value}>
                                  {template.label}
                                </option>
                              ))}
                            </select>
                            <Button
                              type="button"
                              variant="outline"
                              className="rounded-2xl"
                              onClick={copyCodexPrompt}
                              disabled={!generatedCodexPrompt}
                            >
                              <Copy className="mr-2 h-4 w-4" />
                              {copiedArtifact === "prompt" ? "Copied prompt" : "Copy prompt"}
                            </Button>
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent>
                        <div className="mb-4 flex flex-wrap gap-2">
                          {selectedPromptTemplate.focusAreas.map((area) => (
                            <span
                              key={area}
                              className="rounded-full border border-border px-2 py-1 text-[11px] uppercase tracking-[0.14em] text-muted-foreground"
                            >
                              {area}
                            </span>
                          ))}
                        </div>
                        <Textarea
                          readOnly
                          value={generatedCodexPrompt}
                          placeholder="The generated implementation prompt will appear here once a stored plan is available."
                          className="min-h-[18rem] font-mono text-xs leading-6"
                        />
                      </CardContent>
                    </Card>
                  </div>
                )}
              </div>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
