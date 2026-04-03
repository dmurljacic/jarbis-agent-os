"use client";

import { FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Sparkles } from "lucide-react";
import { FeedbackMessage } from "@/components/app/feedback-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch, jsonRequest } from "@/lib/api";
import type { Task } from "@/lib/types";

type CommandRoute = {
  href: string;
  label: string;
};

type ParsedQuickTask = {
  cleanTitle: string;
  dueAt?: string;
  reminderAt?: string;
  reminderEnabled?: boolean;
  detectedLabel?: string;
};

type EisenhowerQuadrant = "do" | "schedule" | "delegate" | "eliminate";
type EisenhowerScope = "inbox" | "today" | "overdue" | "next" | "scheduled" | "all";
type SnoozeMode = "15m" | "1h" | "tomorrow_morning";

type AssistantCommand =
  | {
      type: "show_bucket";
      bucket: EisenhowerQuadrant;
    }
  | {
      type: "show_priority_bucket";
      bucket: "high" | "medium" | "low";
    }
  | {
      type: "show_overdue_reminders";
    }
  | {
      type: "open_focus_now";
    }
  | {
      type: "reevaluate_scope";
      scope: EisenhowerScope;
    }
  | {
      type: "suggest_today";
    }
  | {
      type: "set_bucket";
      titleQuery: string;
      bucket: EisenhowerQuadrant;
    }
  | {
      type: "complete_task";
      titleQuery: string;
    }
  | {
      type: "snooze_task";
      titleQuery: string;
      mode: SnoozeMode;
    };

function toLocalDateTimeInput(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  const hours = `${date.getHours()}`.padStart(2, "0");
  const minutes = `${date.getMinutes()}`.padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function setTime(date: Date, hour: number, minute = 0) {
  const next = new Date(date);
  next.setHours(hour, minute, 0, 0);
  return next;
}

function addHours(date: Date, hours: number) {
  const next = new Date(date);
  next.setHours(next.getHours() + hours);
  return next;
}

function addMinutes(date: Date, minutes: number) {
  const next = new Date(date);
  next.setMinutes(next.getMinutes() + minutes);
  return next;
}

function nextNineAmLocal() {
  const now = new Date();
  const next = new Date(now);
  next.setHours(9, 0, 0, 0);
  if (next <= now) {
    next.setDate(next.getDate() + 1);
  }
  return next;
}

function tonightAtSeven() {
  const now = new Date();
  const tonight = setTime(now, 19);
  if (tonight <= now) {
    tonight.setDate(tonight.getDate() + 1);
  }
  return tonight;
}

function nextWeekendMorning() {
  const now = new Date();
  const next = new Date(now);
  const day = next.getDay();
  const delta = day === 6 ? 0 : (6 - day + 7) % 7;
  next.setDate(next.getDate() + delta);
  const weekend = setTime(next, 9);
  if (weekend <= now) {
    weekend.setDate(weekend.getDate() + 7);
  }
  return weekend;
}

function nextWeekMorning() {
  const next = nextNineAmLocal();
  next.setDate(next.getDate() + 7);
  return next;
}

function snoozeReminderValue(mode: SnoozeMode) {
  if (mode === "15m") {
    return toLocalDateTimeInput(addMinutes(new Date(), 15));
  }
  if (mode === "1h") {
    return toLocalDateTimeInput(addHours(new Date(), 1));
  }
  const tomorrow = nextNineAmLocal();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return toLocalDateTimeInput(tomorrow);
}

function endOfToday() {
  const now = new Date();
  const target = setTime(now, 17);
  return target > now ? target : addHours(now, 1);
}

function weekdayIndex(label: string) {
  const map: Record<string, number> = {
    sunday: 0,
    monday: 1,
    tuesday: 2,
    wednesday: 3,
    thursday: 4,
    friday: 5,
    saturday: 6,
  };
  return map[label.toLowerCase()] ?? -1;
}

function nextWeekday(targetDay: number, hour: number, minute = 0) {
  const now = new Date();
  const next = new Date(now);
  const delta = (targetDay - next.getDay() + 7) % 7;
  next.setDate(next.getDate() + delta);
  const candidate = setTime(next, hour, minute);
  if (candidate <= now) {
    candidate.setDate(candidate.getDate() + 7);
  }
  return candidate;
}

function parseTimeParts(hourText: string, minuteText?: string, meridiem?: string) {
  let hour = Number(hourText);
  const minute = minuteText ? Number(minuteText) : 0;

  if (Number.isNaN(hour) || Number.isNaN(minute)) {
    return null;
  }

  if (meridiem) {
    const normalizedMeridiem = meridiem.toLowerCase();
    if (normalizedMeridiem === "pm" && hour < 12) {
      hour += 12;
    }
    if (normalizedMeridiem === "am" && hour === 12) {
      hour = 0;
    }
  } else if (hour >= 1 && hour <= 7) {
    hour += 12;
  }

  return { hour, minute };
}

function cleanQuickTaskTitle(value: string) {
  return value.replace(/^remind me\s+/i, "").replace(/^to\s+/i, "").replace(/\s+/g, " ").trim();
}

function parseQuickTaskInput(value: string): ParsedQuickTask | null {
  const raw = value.trim();
  if (!raw) {
    return null;
  }

  let working = raw;
  const reminderOnly = /^remind me\b/i.test(working);
  working = working.replace(/^remind me\s+/i, "");

  const inOneHourMatch = working.match(/\bin\s+1\s+hour\b/i) || working.match(/\bin\s+an\s+hour\b/i);
  if (inOneHourMatch) {
    working = working.replace(inOneHourMatch[0], " ");
    return {
      cleanTitle: cleanQuickTaskTitle(working),
      reminderAt: toLocalDateTimeInput(addHours(new Date(), 1)),
      reminderEnabled: true,
      detectedLabel: "in 1 hour",
    };
  }

  const weekendMatch = working.match(/\bthis weekend\b/i);
  if (weekendMatch) {
    working = working.replace(weekendMatch[0], " ");
    const target = nextWeekendMorning();
    return {
      cleanTitle: cleanQuickTaskTitle(working),
      dueAt: reminderOnly ? "" : toLocalDateTimeInput(target),
      reminderAt: reminderOnly ? toLocalDateTimeInput(target) : "",
      reminderEnabled: reminderOnly,
      detectedLabel: "this weekend",
    };
  }

  const nextWeekMatch = working.match(/\bnext week\b/i);
  if (nextWeekMatch) {
    working = working.replace(nextWeekMatch[0], " ");
    const target = nextWeekMorning();
    return {
      cleanTitle: cleanQuickTaskTitle(working),
      dueAt: reminderOnly ? "" : toLocalDateTimeInput(target),
      reminderAt: reminderOnly ? toLocalDateTimeInput(target) : "",
      reminderEnabled: reminderOnly,
      detectedLabel: "next week",
    };
  }

  const relativeMatch = working.match(
    /\b(today|tomorrow|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?:\s+(morning|afternoon|evening))?(?:\s+at\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?)?/i,
  );

  if (!relativeMatch) {
    return null;
  }

  const [, dayToken, partOfDay, hourText, minuteText, meridiem] = relativeMatch;
  working = working.replace(relativeMatch[0], " ");

  let target: Date;

  if (dayToken.toLowerCase() === "today") {
    target = endOfToday();
  } else if (dayToken.toLowerCase() === "tomorrow") {
    target = nextNineAmLocal();
    target.setDate(target.getDate() + 1);
  } else if (dayToken.toLowerCase() === "tonight") {
    target = tonightAtSeven();
  } else {
    const dayIndex = weekdayIndex(dayToken);
    target = nextWeekday(dayIndex, reminderOnly ? 9 : 17);
  }

  if (partOfDay) {
    if (partOfDay.toLowerCase() === "morning") {
      target = setTime(target, 9);
    } else if (partOfDay.toLowerCase() === "afternoon") {
      target = setTime(target, 15);
    } else {
      target = setTime(target, 19);
    }
  }

  if (hourText) {
    const parsedTime = parseTimeParts(hourText, minuteText, meridiem);
    if (parsedTime) {
      target = setTime(target, parsedTime.hour, parsedTime.minute);
    }
  }

  const normalizedTarget = toLocalDateTimeInput(target);
  return {
    cleanTitle: cleanQuickTaskTitle(working),
    dueAt: reminderOnly ? "" : normalizedTarget,
    reminderAt: reminderOnly ? normalizedTarget : "",
    reminderEnabled: reminderOnly,
    detectedLabel: relativeMatch[0].trim(),
  };
}

function looksLikeTaskCommand(rawValue: string) {
  const normalized = rawValue.trim().toLowerCase();
  if (!normalized) {
    return false;
  }

  return /^(call|text|buy|send|email|message|pay|book|schedule|remind me|remember to|pick up|grab)\b/.test(normalized);
}

function routeCommand(rawValue: string): CommandRoute {
  const value = rawValue.trim();
  const normalized = value.toLowerCase();

  if (!value) {
    return {
      href: "/tasks?compose=quick_task",
      label: "Quick Task",
    };
  }

  if (
    normalized.includes("bill") ||
    normalized.includes("budget") ||
    normalized.includes("money") ||
    normalized.includes("expense") ||
    normalized.includes("spend") ||
    normalized.includes("$")
  ) {
    return {
      href: "/money",
      label: "Money",
    };
  }

  if (
    normalized.includes("meal") ||
    normalized.includes("dinner") ||
    normalized.includes("lunch") ||
    normalized.includes("prep") ||
    normalized.includes("grocery")
  ) {
    return {
      href: "/meal-plan",
      label: "Meal Plan",
    };
  }

  if (
    normalized.includes("calendar") ||
    normalized.includes("event") ||
    normalized.includes("appointment") ||
    normalized.includes("week")
  ) {
    return {
      href: "/calendar",
      label: "Calendar",
    };
  }

  if (
    normalized.includes("project") ||
    normalized.includes("cleanup") ||
    normalized.includes("yard") ||
    normalized.includes("paint") ||
    normalized.includes("vacation") ||
    normalized.includes("compare") ||
    normalized.includes("plan ")
  ) {
    return {
      href: `/tasks?compose=project&prefill=${encodeURIComponent(value)}`,
      label: "Project",
    };
  }

  return {
    href: `/tasks?compose=quick_task&prefill=${encodeURIComponent(value)}`,
    label: "Quick Task",
  };
}

function parseAssistantCommand(rawValue: string): AssistantCommand | null {
  const normalized = rawValue.trim().toLowerCase();
  if (!normalized) {
    return null;
  }

  const showBucketMatch = normalized.match(/^(?:show me\s+)?(?:my\s+)?(do|schedule|delegate|eliminate)\s+tasks$/);
  if (showBucketMatch) {
    return {
      type: "show_bucket",
      bucket: showBucketMatch[1] as EisenhowerQuadrant,
    };
  }

  const showPriorityMatch = normalized.match(/^(?:show me\s+)?(?:my\s+)?(high|medium|low)\s+priority\s+tasks$/);
  if (showPriorityMatch) {
    return {
      type: "show_priority_bucket",
      bucket: showPriorityMatch[1] as "high" | "medium" | "low",
    };
  }

  if (normalized === "show overdue reminders") {
    return { type: "show_overdue_reminders" };
  }

  if (normalized === "open focus now") {
    return { type: "open_focus_now" };
  }

  const reevaluateMatch = normalized.match(
    /^re-?evaluate\s+eisenhower\s+for\s+(?:my\s+)?(inbox|today|overdue|next|scheduled|all)$/,
  );
  if (reevaluateMatch) {
      return {
        type: "reevaluate_scope",
        scope: reevaluateMatch[1] as EisenhowerScope,
      };
    }

  if (
    normalized === "what should i do first today?" ||
    normalized === "what should i do first today" ||
    normalized === "what should i do next?" ||
    normalized === "what should i do next"
  ) {
    return { type: "suggest_today" };
  }

  const setBucketMatch = rawValue.trim().match(
    /^(?:mark|set)\s+(.+?)\s+(?:as|to)\s+(do|schedule|delegate|eliminate)$/i,
  );
  if (setBucketMatch) {
    return {
      type: "set_bucket",
      titleQuery: setBucketMatch[1].trim(),
      bucket: setBucketMatch[2].toLowerCase() as EisenhowerQuadrant,
    };
  }

  const completeMatch = rawValue.trim().match(/^(?:complete|finish|mark done)\s+(.+)$/i);
  if (completeMatch) {
    return {
      type: "complete_task",
      titleQuery: completeMatch[1].trim(),
    };
  }

  const snoozeMatch = rawValue
    .trim()
    .match(/^(?:snooze)\s+(.+?)\s+(15m|15 min|15 minutes|1h|1 hour|tomorrow|tomorrow morning)$/i);
  if (snoozeMatch) {
    const normalizedMode = snoozeMatch[2].toLowerCase();
    return {
      type: "snooze_task",
      titleQuery: snoozeMatch[1].trim(),
      mode:
        normalizedMode === "15m" || normalizedMode === "15 min" || normalizedMode === "15 minutes"
          ? "15m"
          : normalizedMode === "1h" || normalizedMode === "1 hour"
            ? "1h"
            : "tomorrow_morning",
    };
  }

  return null;
}

function matchesTaskScope(task: Task, scope: EisenhowerScope) {
  const now = new Date();
  const nowIso = toLocalDateTimeInput(now);
  const today = nowIso.slice(0, 10);
  const deadline = task.dueAt || task.reminderAt || (task.dueDate ? `${task.dueDate}T23:59` : "");

  if (scope === "all") {
    return task.status !== "done";
  }
  if (scope === "inbox") {
    return task.status === "inbox";
  }
  if (scope === "next") {
    return task.status === "next";
  }
  if (scope === "scheduled") {
    return task.status === "scheduled";
  }
  if (scope === "overdue") {
    return Boolean(deadline && deadline < nowIso && task.status !== "done");
  }
  return Boolean(deadline && deadline.slice(0, 10) === today && task.status !== "done");
}

function getQuadrant(task: Task): EisenhowerQuadrant {
  if (task.important && task.urgent) {
    return "do";
  }
  if (task.important && !task.urgent) {
    return "schedule";
  }
  if (!task.important && task.urgent) {
    return "delegate";
  }
  return "eliminate";
}

function scoreTaskMatch(task: Task, query: string) {
  const normalizedQuery = query.trim().toLowerCase();
  const normalizedTitle = task.title.toLowerCase();
  if (!normalizedQuery) {
    return 0;
  }
  if (normalizedTitle === normalizedQuery) {
    return 100;
  }
  if (normalizedTitle.startsWith(normalizedQuery)) {
    return 80;
  }
  if (normalizedTitle.includes(normalizedQuery)) {
    return 60;
  }

  const queryWords = normalizedQuery.split(/\s+/).filter(Boolean);
  const titleWords = new Set(normalizedTitle.split(/\s+/).filter(Boolean));
  const overlap = queryWords.filter((word) => titleWords.has(word)).length;
  return overlap > 0 ? overlap * 10 : 0;
}

function mapQuadrantToFlags(bucket: EisenhowerQuadrant) {
  if (bucket === "do") {
    return { urgent: true, important: true };
  }
  if (bucket === "schedule") {
    return { urgent: false, important: true };
  }
  if (bucket === "delegate") {
    return { urgent: true, important: false };
  }
  return { urgent: false, important: false };
}

const examplePrompts = [
  "Call Mike tomorrow at 3",
  "Complete taxes",
  "Snooze call Mike 1 hour",
  "Show me my do tasks",
  "Show me my high priority tasks",
  "Set buy mulch to do",
  "What should I do next?",
  "Plan meals for next 3 days",
  "Re-evaluate Eisenhower for my inbox",
];

export function AssistantCommandBar() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [resultMessage, setResultMessage] = useState("");
  const [resultTone, setResultTone] = useState<"success" | "error" | "neutral">("neutral");
  const [submitting, setSubmitting] = useState(false);

  const nextRoute = useMemo(() => routeCommand(value), [value]);
  const parsedQuickTask = useMemo(() => parseQuickTaskInput(value), [value]);
  const parsedCommand = useMemo(() => parseAssistantCommand(value), [value]);
  const assistantPreviewCopy = useMemo(() => {
    if (!parsedCommand) {
      return "";
    }

    if (parsedCommand.type === "show_bucket") {
      return `Jarbis can open the ${parsedCommand.bucket} bucket in Board view.`;
    }
    if (parsedCommand.type === "show_priority_bucket") {
      return `Jarbis can open the ${parsedCommand.bucket} priority bucket in Board view.`;
    }
    if (parsedCommand.type === "show_overdue_reminders") {
      return "Jarbis can route you to reminder-driven work in Today view.";
    }
    if (parsedCommand.type === "open_focus_now") {
      return "Jarbis can open the Focus Now view in Tasks.";
    }
    if (parsedCommand.type === "set_bucket") {
      return `Jarbis can update a matching task to ${parsedCommand.bucket}.`;
    }
    if (parsedCommand.type === "complete_task") {
      return "Jarbis can complete a matching task directly.";
    }
    if (parsedCommand.type === "snooze_task") {
      return "Jarbis can snooze a matching reminder directly.";
    }
    if (parsedCommand.type === "suggest_today") {
      return "Jarbis can suggest the best task to do first today.";
    }
    return `Jarbis can re-evaluate Eisenhower for your ${parsedCommand.scope} tasks.`;
  }, [parsedCommand]);

  async function tryCreateTaskDirectly(rawValue: string) {
    if (!looksLikeTaskCommand(rawValue)) {
      return false;
    }

    const parsed = parseQuickTaskInput(rawValue);
    const resolvedTitle = (parsed?.cleanTitle || rawValue).trim();
    if (!resolvedTitle) {
      return false;
    }

    const dueAt = parsed?.dueAt || "";
    const reminderAt = parsed?.reminderAt || "";
    const status = dueAt || reminderAt ? "scheduled" : "inbox";

    const created = await apiFetch<Task>(
      "/api/tasks",
      jsonRequest(
        {
          taskType: "quick_task",
          title: resolvedTitle,
          description: "",
          status,
          priority: "medium",
          dueAt,
          dueDate: dueAt ? dueAt.slice(0, 10) : "",
          reminderAt,
          repeatReminder: "none",
          projectId: "general",
          category: "",
          source: "manual",
          tags: [],
          checklist: [],
          completedAt: "",
        },
        { method: "POST" },
      ),
    );

    const confirmationLabel = parsed?.detectedLabel
      ? `${created.title} ${parsed.detectedLabel}`.trim()
      : created.title;
    setResultMessage(`Added: ${confirmationLabel}`);
    setResultTone("success");
    setValue("");
    router.refresh();
    return true;
  }

  function routeTaskFallback(titleQuery: string, label: string) {
    router.push(`/tasks?view=today&search=${encodeURIComponent(titleQuery)}`);
    setResultMessage(`I found a few possible matches for ${label}. Review them in Tasks.`);
    setResultTone("neutral");
    setValue("");
    return true;
  }

  async function executeAssistantCommand(command: AssistantCommand) {
    if (command.type === "show_bucket") {
      router.push(`/tasks?view=board&group=eisenhower&bucket=${command.bucket}`);
      setResultMessage(`Showing ${command.bucket} tasks in Board view.`);
      setResultTone("neutral");
      setValue("");
      return true;
    }

    if (command.type === "show_priority_bucket") {
      router.push(`/tasks?view=board&group=priority&bucket=${command.bucket}`);
      setResultMessage(`Showing ${command.bucket} priority tasks in Board view.`);
      setResultTone("neutral");
      setValue("");
      return true;
    }

    if (command.type === "show_overdue_reminders") {
      router.push("/tasks?view=today&filter=reminders");
      setResultMessage("Showing reminder-driven tasks in Today view.");
      setResultTone("neutral");
      setValue("");
      return true;
    }

    if (command.type === "open_focus_now") {
      router.push("/tasks?view=today");
      setResultMessage("Opened Focus Now.");
      setResultTone("neutral");
      setValue("");
      return true;
    }

    const tasks = await apiFetch<Task[]>("/api/tasks");

    if (command.type === "suggest_today") {
      const candidate = [...tasks]
        .filter((task) => task.status !== "done")
        .sort((left, right) => {
          const leftScore = getQuadrant(left) === "do" ? 0 : getQuadrant(left) === "schedule" ? 1 : 2;
          const rightScore = getQuadrant(right) === "do" ? 0 : getQuadrant(right) === "schedule" ? 1 : 2;
          if (leftScore !== rightScore) {
            return leftScore - rightScore;
          }
          const leftDate = left.dueAt || left.reminderAt || left.dueDate || "9999-12-31";
          const rightDate = right.dueAt || right.reminderAt || right.dueDate || "9999-12-31";
          return leftDate.localeCompare(rightDate);
        })[0];

      if (!candidate) {
        setResultMessage("No active tasks found for today.");
        setResultTone("neutral");
        return true;
      }

      router.push(`/tasks?view=today&highlight=${encodeURIComponent(candidate.id)}`);
      setResultMessage(`Start with: ${candidate.title}`);
      setResultTone("success");
      setValue("");
      return true;
    }

    if (command.type === "set_bucket" || command.type === "complete_task" || command.type === "snooze_task") {
      const match = [...tasks]
        .filter((task) => task.status !== "done")
        .map((task) => ({ task, score: scoreTaskMatch(task, command.titleQuery) }))
        .sort((left, right) => right.score - left.score)[0];

      if (!match || match.score < 20) {
        return routeTaskFallback(command.titleQuery, `"${command.titleQuery}"`);
      }

      if (command.type === "complete_task") {
        const updated = await apiFetch<Task>(
          `/api/tasks/${match.task.id}`,
          jsonRequest(
            {
              ...match.task,
              status: "done",
              completedAt: new Date().toISOString(),
            },
            { method: "PUT" },
          ),
        );

        setResultMessage(`Completed: ${updated.title}`);
        setResultTone("success");
        setValue("");
        router.refresh();
        return true;
      }

      if (command.type === "snooze_task") {
        const updated = await apiFetch<Task>(
          `/api/tasks/${match.task.id}`,
          jsonRequest(
            {
              ...match.task,
              reminderAt: snoozeReminderValue(command.mode),
              status: "scheduled",
              snoozeCount: (match.task.snoozeCount || 0) + 1,
            },
            { method: "PUT" },
          ),
        );

        setResultMessage(
          `Snoozed: ${updated.title} ${command.mode === "15m" ? "15 minutes" : command.mode === "1h" ? "1 hour" : "until tomorrow morning"}`,
        );
        setResultTone("success");
        setValue("");
        router.refresh();
        return true;
      }

      const updated = await apiFetch<Task>(
        `/api/tasks/${match.task.id}`,
        jsonRequest(
          {
            ...match.task,
            ...mapQuadrantToFlags(command.bucket),
            rationale: `Manually set to ${command.bucket} from the assistant command bar.`,
          },
          { method: "PUT" },
        ),
      );

      setResultMessage(`Updated: ${updated.title} → ${command.bucket}`);
      setResultTone("success");
      setValue("");
      router.refresh();
      return true;
    }

    const scopedTasks = tasks.filter((task) => matchesTaskScope(task, command.scope));
    if (scopedTasks.length === 0) {
      setResultMessage(`No ${command.scope} tasks need Eisenhower review right now.`);
      setResultTone("neutral");
      setValue("");
      return true;
    }

    const result = await apiFetch<{ items: Array<{ id: string; urgent: boolean; important: boolean; rationale: string }>; source: string }>(
      "/api/eisenhower",
      jsonRequest(
        {
          tasks: scopedTasks.map((task) => ({
            id: task.id,
            title: task.title,
            project: task.projectId,
            dueDate: task.dueAt || task.dueDate,
            reminderAt: task.reminderAt,
            notes: task.description,
          })),
          projects: [],
        },
        { method: "POST" },
      ),
    );

    const merged = tasks.map((task) => {
      const update = result.items.find((item) => item.id === task.id);
      return update ? { ...task, urgent: update.urgent, important: update.important, rationale: update.rationale } : task;
    });

    await apiFetch<Task[]>("/api/tasks", jsonRequest({ items: merged }, { method: "PUT" }));
    setResultMessage(`Re-evaluated Eisenhower for ${scopedTasks.length} ${command.scope} task${scopedTasks.length === 1 ? "" : "s"}.`);
    setResultTone("success");
    setValue("");
    router.refresh();
    return true;
  }

  async function submitCommand(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!value.trim()) {
      return;
    }

    setSubmitting(true);
    setResultMessage("");

    try {
      if (parsedCommand) {
        const handled = await executeAssistantCommand(parsedCommand);
        if (handled) {
          return;
        }
      }

      const created = await tryCreateTaskDirectly(value);
      if (!created) {
        router.push(nextRoute.href);
        setValue("");
      }
    } catch (error) {
      setResultMessage(error instanceof Error ? error.message : "Could not complete that action.");
      setResultTone("error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-3 rounded-[1.75rem] border border-border bg-card/90 p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
            <Sparkles className="h-4 w-4 text-primary" />
            Tell Jarbis what you want to do
          </div>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            Type the task or plan in plain English. Jarbis will execute the clear ones now and route the rest into the right flow.
          </p>
        </div>
        <Link href="/chat" className="hidden text-sm font-medium text-primary md:inline">
          Ask
        </Link>
      </div>

      <form className="flex flex-col gap-3 sm:flex-row" onSubmit={submitCommand}>
        <Input
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            if (resultMessage) {
              setResultMessage("");
            }
          }}
          placeholder="Call Mike tomorrow at 3"
          className="h-12 rounded-2xl bg-background text-base"
          aria-label="Tell Jarbis what to do"
        />
        <Button type="submit" className="h-12 rounded-2xl px-5" disabled={submitting}>
          {submitting
            ? "Working..."
            : parsedCommand
              ? "Run command"
              : looksLikeTaskCommand(value)
                ? "Add task"
                : `Send to ${nextRoute.label}`}
          <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </form>

      {parsedQuickTask?.detectedLabel && looksLikeTaskCommand(value) ? (
        <div className="rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-muted-foreground">
          Jarbis can add this now and use <span className="font-medium text-foreground">{parsedQuickTask.detectedLabel}</span>.
        </div>
      ) : null}

      {parsedCommand ? (
        <div className="rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-muted-foreground">
          {assistantPreviewCopy}
        </div>
      ) : null}

      {resultMessage ? <FeedbackMessage tone={resultTone} message={resultMessage} /> : null}

      <div className="flex flex-wrap gap-2">
        {examplePrompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => setValue(prompt)}
            className="rounded-full border border-border bg-background px-3 py-2 text-sm text-muted-foreground transition hover:border-primary/30 hover:bg-primary/5 hover:text-foreground"
          >
            {prompt}
          </button>
        ))}
      </div>
    </div>
  );
}
