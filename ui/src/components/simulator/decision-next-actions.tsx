"use client";

import { useMemo, useState } from "react";

import { FeedbackMessage } from "@/components/app/feedback-message";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiFetch, jsonRequest } from "@/lib/api";
import type { DecisionActionMode, DecisionActionSource } from "@/lib/types";

type RecommendationInput = {
  id?: string;
  label: string;
  detail: string;
};

type DecisionNextActionsProps = {
  source: DecisionActionSource;
  summary: string;
  recommendations: RecommendationInput[];
};

const sourceCopy: Record<DecisionActionSource, { lead: string; intro: string }> = {
  simulation_plan: {
    lead: "Jarbis",
    intro: "Jarbis used Monte Carlo planning to turn this result into practical next steps.",
  },
  home_affordability: {
    lead: "Oscar",
    intro: "Oscar recommends these next steps using Monte Carlo planning.",
  },
  retirement_guide: {
    lead: "Oscar",
    intro: "Oscar recommends these retirement follow-ups using Monte Carlo planning.",
  },
};

function normalizeRecommendations(recommendations: RecommendationInput[]) {
  return recommendations
    .map((item, index) => ({
      id: item.id?.trim() || `recommendation_${index + 1}`,
      label: item.label.trim(),
      detail: item.detail.trim(),
    }))
    .filter((item) => item.label.length > 0);
}

export function DecisionNextActions({ source, summary, recommendations }: DecisionNextActionsProps) {
  const [loadingAction, setLoadingAction] = useState("");
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const normalized = useMemo(() => normalizeRecommendations(recommendations).slice(0, 3), [recommendations]);

  async function runAction(mode: DecisionActionMode, recommendationId?: string) {
    setLoadingAction(recommendationId ? `${mode}:${recommendationId}` : mode);
    setFeedback(null);

    try {
      const response = await apiFetch<{ message: string }>("/api/decision-actions", jsonRequest({
        source,
        summary,
        recommendations: normalized,
        mode,
        recommendationId,
      }, { method: "POST" }));

      setFeedback({
        tone: "success",
        message: response.message,
      });
    } catch (error) {
      setFeedback({
        tone: "error",
        message: error instanceof Error ? error.message : "Could not create follow-up actions.",
      });
    } finally {
      setLoadingAction("");
    }
  }

  if (!normalized.length) {
    return null;
  }

  return (
    <Card className="rounded-3xl border-border bg-card/90">
      <CardHeader>
        <CardTitle className="text-xl">Next actions</CardTitle>
        <CardDescription>
          {sourceCopy[source].intro} Alfred can turn them into tasks, Pam can queue reminder drafts, Creed will save the decision trail, and Batman stays in the loop if approval is needed.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {feedback ? <FeedbackMessage tone={feedback.tone} message={feedback.message} /> : null}

        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => runAction("apply_plan")} disabled={loadingAction.length > 0}>
            {loadingAction === "apply_plan" ? "Applying..." : "Apply plan"}
          </Button>
          <Button type="button" variant="outline" onClick={() => runAction("remind_me_later")} disabled={loadingAction.length > 0}>
            {loadingAction === "remind_me_later" ? "Scheduling..." : "Remind me later"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => runAction("ignore")} disabled={loadingAction.length > 0}>
            {loadingAction === "ignore" ? "Ignoring..." : "Ignore"}
          </Button>
        </div>

        <div className="space-y-3">
          {normalized.map((item) => {
            const createTaskKey = `create_task:${item.id}`;
            const scheduleKey = `schedule_reminder:${item.id}`;
            const dismissKey = `dismiss:${item.id}`;

            return (
              <div key={item.id} className="rounded-2xl border border-border bg-background p-4">
                <div className="font-medium text-foreground">{item.label}</div>
                <p className="mt-2 text-sm text-muted-foreground">{item.detail}</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {sourceCopy[source].lead} recommends this. Alfred can turn it into a task, and Pam can remind you to revisit it later.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button type="button" size="sm" onClick={() => runAction("create_task", item.id)} disabled={loadingAction.length > 0}>
                    {loadingAction === createTaskKey ? "Creating..." : "Create task"}
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => runAction("schedule_reminder", item.id)} disabled={loadingAction.length > 0}>
                    {loadingAction === scheduleKey ? "Scheduling..." : "Schedule reminder"}
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => runAction("dismiss", item.id)} disabled={loadingAction.length > 0}>
                    {loadingAction === dismissKey ? "Dismissing..." : "Dismiss"}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
