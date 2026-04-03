"use client";

import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpToLine,
  Bell,
  BellRing,
  CalendarClock,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  FolderKanban,
  Layers3,
  MoreHorizontal,
  Plus,
  Undo2,
  X,
} from "lucide-react";
import { useFocusMode } from "@/components/app/focus-mode-provider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/app/empty-state";
import { FeedbackMessage } from "@/components/app/feedback-message";
import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { apiFetch, jsonRequest } from "@/lib/api";
import { isWebPushSubscriptionData, urlBase64ToUint8Array } from "@/lib/push";
import type {
  ProjectSummary,
  Task,
  TaskChecklistItem,
  TaskPriority,
  TaskRepeatReminder,
  TaskSource,
  TaskStatus,
  TaskType,
} from "@/lib/types";

type ReminderPreset = "custom" | "in_one_hour" | "tonight" | "tomorrow_morning" | "next_week";
type TaskView = "today" | "board" | "projects";
type TaskSortOption = "manual" | "due" | "reminder" | "priority" | "updated";
type TaskFilterOption = "all" | "tasks" | "reminders" | "projects" | "high_priority" | "overdue" | "needs_review";
type BoardGrouping = "status" | "priority" | "eisenhower";
type EisenhowerQuadrant = "do" | "schedule" | "delegate" | "eliminate";

type CompletionUndoState = {
  task: Task;
  previousStatus: TaskStatus;
  previousCompletedAt: string;
} | null;

type BoardColumn = {
  key: string;
  label: string;
  tasks: Task[];
};

type TaskDraft = {
  id?: string;
  taskType: TaskType;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueAt: string;
  scheduleTouched: boolean;
  reminderEnabled: boolean;
  reminderAt: string;
  reminderPreset: ReminderPreset;
  reminderTouched: boolean;
  repeatReminder: TaskRepeatReminder;
  projectId: string;
  category: string;
  checklistText: string;
  source: TaskSource;
};

type ActiveTaskSession = {
  taskId: string;
  startedAt: string;
};

const reminderStorageKey = "jarbis.sent_reminders";
const activeTaskStorageKey = "jarbis.active_task_session";
const configuredVapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || "";
const displayTimeZone = process.env.NEXT_PUBLIC_TIME_ZONE?.trim() || "America/New_York";
const easternMonthDayYearFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: displayTimeZone,
});
const easternMonthDayFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: displayTimeZone,
});
const easternTimeFormatter = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: displayTimeZone,
});

function slugify(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "general";
}

function formatDate(value: string) {
  return value ? easternMonthDayYearFormatter.format(new Date(`${value}T12:00:00`)) : "No date";
}

function formatDateTime(value: string) {
  if (!value) {
    return "No reminder";
  }

  const date = new Date(value);
  return `${easternMonthDayFormatter.format(date)}, ${easternTimeFormatter.format(date)}`;
}

function formatDueLabel(task: Task) {
  if (task.dueAt) {
    return formatDateTime(task.dueAt);
  }
  if (task.dueDate) {
    return formatDate(task.dueDate);
  }
  return "No date";
}

function compareTasks(left: Task, right: Task) {
  const priorityRank = { high: 0, medium: 1, low: 2 };
  const leftDate = left.dueAt || left.reminderAt || left.dueDate || "9999-12-31";
  const rightDate = right.dueAt || right.reminderAt || right.dueDate || "9999-12-31";

  if (leftDate !== rightDate) {
    return leftDate.localeCompare(rightDate);
  }

  if (priorityRank[left.priority] !== priorityRank[right.priority]) {
    return priorityRank[left.priority] - priorityRank[right.priority];
  }

  return right.updatedAt.localeCompare(left.updatedAt);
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

function addMinutes(date: Date, minutes: number) {
  const next = new Date(date);
  next.setMinutes(next.getMinutes() + minutes);
  return next;
}

function addHours(date: Date, hours: number) {
  return addMinutes(date, hours * 60);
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

function endOfToday() {
  const now = new Date();
  const target = setTime(now, 17);
  return target > now ? target : addHours(now, 1);
}

function tonightAtSeven() {
  const now = new Date();
  const tonight = setTime(now, 19);
  if (tonight <= now) {
    tonight.setDate(tonight.getDate() + 1);
  }
  return tonight;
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

function quickDuePresetValue(preset: "none" | "today" | "tomorrow" | "weekend" | "next_week") {
  if (preset === "none") {
    return "";
  }
  if (preset === "today") {
    return toLocalDateTimeInput(endOfToday());
  }
  if (preset === "tomorrow") {
    const tomorrow = nextNineAmLocal();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return toLocalDateTimeInput(tomorrow);
  }
  if (preset === "weekend") {
    return toLocalDateTimeInput(nextWeekendMorning());
  }
  return toLocalDateTimeInput(nextWeekMorning());
}

function reminderPresetValue(preset: Exclude<ReminderPreset, "custom">) {
  if (preset === "in_one_hour") {
    return toLocalDateTimeInput(addHours(new Date(), 1));
  }
  if (preset === "tonight") {
    return toLocalDateTimeInput(tonightAtSeven());
  }
  if (preset === "tomorrow_morning") {
    const tomorrow = nextNineAmLocal();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return toLocalDateTimeInput(tomorrow);
  }
  return toLocalDateTimeInput(nextWeekMorning());
}

function defaultReminderFromPreset(preset: ReminderPreset) {
  if (preset === "custom") {
    return toLocalDateTimeInput(nextNineAmLocal());
  }

  return reminderPresetValue(preset);
}

function nextReminderForRepeat(reminderAt: string, repeatReminder: TaskRepeatReminder) {
  if (!reminderAt || repeatReminder === "none") {
    return reminderAt;
  }

  const base = new Date(reminderAt);
  if (Number.isNaN(base.getTime())) {
    return reminderAt;
  }

  base.setDate(base.getDate() + (repeatReminder === "daily" ? 1 : 7));
  return toLocalDateTimeInput(base);
}

function snoozeReminderValue(mode: "15m" | "1h" | "tomorrow_morning") {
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

function cleanQuickTaskTitle(value: string) {
  return value
    .replace(/^remind me\s+/i, "")
    .replace(/^to\s+/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseQuickTaskInput(value: string) {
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

function checklistToText(items: TaskChecklistItem[]) {
  return items.map((item) => item.title).join("\n");
}

function createDraft(task?: Task): TaskDraft {
  return {
    id: task?.id,
    taskType: task?.taskType || "quick_task",
    title: task?.title || "",
    description: task?.description || "",
    status: task?.status || "inbox",
    priority: task?.priority || "medium",
    dueAt: task?.dueAt || "",
    scheduleTouched: Boolean(task?.dueAt),
    reminderEnabled: Boolean(task?.reminderAt),
    reminderAt: task?.reminderAt || "",
    reminderPreset: "custom",
    reminderTouched: Boolean(task?.reminderAt),
    repeatReminder: task?.repeatReminder || "none",
    projectId: task?.projectId || "general",
    category: task?.category || "",
    checklistText: checklistToText(task?.checklist || []),
    source: task?.source || "manual",
  };
}

function isOverdue(task: Task, nowIso: string) {
  const deadline = task.dueAt || task.reminderAt || (task.dueDate ? `${task.dueDate}T23:59` : "");
  return Boolean(deadline && deadline < nowIso && task.status !== "done");
}

function isTodayTask(task: Task, today: string) {
  const deadline = task.dueAt || task.reminderAt || task.dueDate;
  return Boolean(deadline && deadline.slice(0, 10) === today && task.status !== "done");
}

function isUpcomingTask(task: Task, nowIso: string, today: string) {
  const deadline = task.dueAt || task.reminderAt || task.dueDate;
  return Boolean(deadline && deadline > nowIso && deadline.slice(0, 10) !== today && task.status !== "done");
}

function buildChecklist(text: string): TaskChecklistItem[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((title, index) => ({
      id: `check_${index}_${title.slice(0, 12)}`,
      title,
      completed: false,
    }));
}

function taskSummaryCopy(taskType: TaskType) {
  return taskType === "quick_task"
    ? "Capture it fast, tap a date or reminder if needed, and save."
    : "Break bigger work into a project with notes and subtasks.";
}

function getEisenhowerQuadrant(task: Task): EisenhowerQuadrant {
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

function eisenhowerCopy(quadrant: EisenhowerQuadrant) {
  if (quadrant === "do") {
    return { label: "Do", className: "border-rose-200 bg-rose-50 text-rose-800" };
  }
  if (quadrant === "schedule") {
    return { label: "Schedule", className: "border-sky-200 bg-sky-50 text-sky-800" };
  }
  if (quadrant === "delegate") {
    return { label: "Delegate", className: "border-amber-200 bg-amber-50 text-amber-800" };
  }
  return { label: "Eliminate", className: "border-slate-200 bg-slate-50 text-slate-700" };
}

function boardColumnLabel(grouping: BoardGrouping, value: string) {
  if (grouping === "status") {
    return value === "inbox" ? "Inbox" : value === "next" ? "Next" : value === "scheduled" ? "Scheduled" : "Done";
  }
  if (grouping === "priority") {
    return value === "high" ? "High" : value === "medium" ? "Medium" : "Low";
  }
  return eisenhowerCopy(value as EisenhowerQuadrant).label;
}

function focusTaskSignals(task: Task, nowIso: string, today: string) {
  let score = 0;
  const reasons: string[] = [];
  const quadrant = getEisenhowerQuadrant(task);
  const now = nowIso ? new Date(nowIso) : new Date();
  const soonWindow = toLocalDateTimeInput(addHours(now, 6));
  const nextDayWindow = toLocalDateTimeInput(addHours(now, 24));

  if (quadrant === "do") {
    score += 40;
    reasons.push("Eisenhower: Do");
  } else if (quadrant === "schedule") {
    score += 18;
  }

  if (isOverdue(task, nowIso)) {
    score += 35;
    reasons.push("Overdue");
  } else if (isTodayTask(task, today)) {
    score += 22;
    reasons.push("Due today");
  } else if (task.reminderAt && task.reminderAt <= soonWindow) {
    score += 16;
    reasons.push("Reminder soon");
  } else if (task.dueAt && task.dueAt <= nextDayWindow) {
    score += 10;
    reasons.push("Due soon");
  }

  if (task.priority === "high") {
    score += 20;
    reasons.push("High priority");
  } else if (task.priority === "medium") {
    score += 8;
  }

  if (task.status === "next") {
    score += 10;
    reasons.push("Ready next");
  } else if (task.status === "scheduled") {
    score += 6;
  } else if (task.status === "inbox") {
    score += 2;
  }

  if (reasons.length < 2 && task.rationale) {
    const simplified = task.rationale
      .split(/[.!?]/)[0]
      ?.replace(/^manually set to\s+/i, "")
      ?.trim();
    if (simplified) {
      reasons.push(simplified);
    }
  }

  return {
    score,
    reasons: reasons.slice(0, 2),
  };
}

function focusConfidenceLabel(score: number) {
  if (score >= 75) {
    return "High confidence";
  }
  return "Medium confidence";
}

function focusReasonSummary(reasons: string[]) {
  if (reasons.length === 0) {
    return "Because it is the clearest next action right now.";
  }
  if (reasons.length === 1) {
    return `Because it is ${reasons[0].toLowerCase()}.`;
  }
  return `Because it is ${reasons[0].toLowerCase()} and ${reasons[1].toLowerCase()}.`;
}

function formatActiveTaskDuration(startedAt: string, nowIso: string) {
  if (!startedAt || !nowIso) {
    return "";
  }

  const started = new Date(startedAt);
  const now = new Date(nowIso);
  const elapsedMs = now.getTime() - started.getTime();
  if (Number.isNaN(elapsedMs) || elapsedMs < 0) {
    return "";
  }

  const minutes = Math.max(1, Math.round(elapsedMs / (1000 * 60)));
  if (minutes < 60) {
    return `${minutes} min`;
  }

  const hours = Math.floor(minutes / 60);
  const remainderMinutes = minutes % 60;
  return remainderMinutes > 0 ? `${hours}h ${remainderMinutes}m` : `${hours}h`;
}

function daysSince(dateValue: string, now: Date) {
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) {
    return 0;
  }
  const diff = now.getTime() - date.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

function computeCompletedStreak(tasks: Task[], today: string) {
  const completedDays = new Set(
    tasks
      .filter((task) => task.completedAt)
      .map((task) => task.completedAt.slice(0, 10)),
  );

  if (!completedDays.has(today)) {
    return 0;
  }

  let streak = 0;
  const cursor = new Date(`${today}T12:00:00`);
  while (true) {
    const key = cursor.toISOString().slice(0, 10);
    if (!completedDays.has(key)) {
      break;
    }
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function TasksPageClient({
  initialTasks,
  projects,
}: {
  initialTasks: Task[];
  projects: ProjectSummary[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { focusMode } = useFocusMode();
  const [tasks, setTasks] = useState(initialTasks);
  const [draft, setDraft] = useState<TaskDraft>(createDraft());
  const [composerMode, setComposerMode] = useState<TaskType | null>(null);
  const [quickOptionsExpanded, setQuickOptionsExpanded] = useState(false);
  const [activeView, setActiveView] = useState<TaskView>("today");
  const [boardGrouping, setBoardGrouping] = useState<BoardGrouping>("status");
  const [boardFocusKey, setBoardFocusKey] = useState<string>("all");
  const [activeFilter, setActiveFilter] = useState<TaskFilterOption>("all");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"success" | "error" | "neutral">("neutral");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<TaskSortOption>("manual");
  const [undoCompletion, setUndoCompletion] = useState<CompletionUndoState>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [quickMoveTaskId, setQuickMoveTaskId] = useState<string | null>(null);
  const [updatedTaskId, setUpdatedTaskId] = useState<string | null>(null);
  const [highlightedTaskId, setHighlightedTaskId] = useState<string | null>(null);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [activeTaskStartedAt, setActiveTaskStartedAt] = useState("");
  const [snoozePickerTaskId, setSnoozePickerTaskId] = useState<string | null>(null);
  const [rescheduleTaskId, setRescheduleTaskId] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const taskRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const composeIntentRef = useRef("");
  const reminderActionIntentRef = useRef("");
  const [notificationPermission, setNotificationPermission] = useState<"loading" | NotificationPermission | "unsupported">("loading");
  const [pushSubscriptionState, setPushSubscriptionState] = useState<"loading" | "unsupported" | "ready" | "subscribed">("loading");
  const [pushPublicKey, setPushPublicKey] = useState(configuredVapidPublicKey);
  const [pushConfigChecked, setPushConfigChecked] = useState(Boolean(configuredVapidPublicKey));
  const [referenceNowIso, setReferenceNowIso] = useState("");
  const today = referenceNowIso.slice(0, 10);

  const filteredTasks = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    const now = referenceNowIso;
    const next = tasks.filter((task) => {
      const matchesSearch = !normalizedSearch || [
        task.title,
        task.description,
        task.projectId,
        task.category,
        task.checklist.map((item) => item.title).join(" "),
      ]
        .join(" ")
        .toLowerCase()
        .includes(normalizedSearch);

      return matchesSearch;
    });

    const filtered = next.filter((task) => {
      if (activeFilter === "all") {
        return true;
      }
      if (activeFilter === "tasks") {
        return task.taskType === "quick_task";
      }
      if (activeFilter === "reminders") {
        return Boolean(task.reminderAt);
      }
      if (activeFilter === "projects") {
        return task.taskType === "project";
      }
      if (activeFilter === "high_priority") {
        return task.priority === "high";
      }
      if (activeFilter === "overdue") {
        return isOverdue(task, now);
      }
      return !task.rationale;
    });

    return filtered.sort((left, right) => {
      if (sortBy === "manual") {
        return tasks.findIndex((item) => item.id === left.id) - tasks.findIndex((item) => item.id === right.id);
      }
      if (sortBy === "updated") {
        return right.updatedAt.localeCompare(left.updatedAt);
      }
      if (sortBy === "reminder") {
        const leftReminder = left.reminderAt || "9999-12-31T23:59";
        const rightReminder = right.reminderAt || "9999-12-31T23:59";
        return leftReminder.localeCompare(rightReminder);
      }
      if (sortBy === "priority") {
        const rank = { high: 0, medium: 1, low: 2 };
        return rank[left.priority] - rank[right.priority];
      }
      return compareTasks(left, right);
    });
  }, [activeFilter, referenceNowIso, search, sortBy, tasks]);

  const inboxTasks = filteredTasks.filter((task) => task.status === "inbox" && !task.dueAt && !task.dueDate && !task.reminderAt);
  const nextTasks = filteredTasks.filter((task) => task.status === "next");
  const projectTasks = filteredTasks.filter((task) => task.taskType === "project" && task.status !== "done");
  const overdueTasks = filteredTasks.filter((task) => isOverdue(task, referenceNowIso));
  const todayTasks = filteredTasks.filter((task) => !isOverdue(task, referenceNowIso) && isTodayTask(task, today));
  const upcomingTasks = filteredTasks.filter((task) => !isOverdue(task, referenceNowIso) && !isTodayTask(task, today) && isUpcomingTask(task, referenceNowIso, today));
  const needsAttention = filteredTasks.filter((task) => task.status !== "done" && Boolean(referenceNowIso && task.reminderAt && task.reminderAt <= referenceNowIso));
  const remindersSoon = filteredTasks.filter(
    (task) =>
      task.status !== "done" &&
      Boolean(task.reminderAt && task.reminderAt > referenceNowIso && task.reminderAt <= toLocalDateTimeInput(addHours(new Date(), 4))),
  );
  const completedToday = filteredTasks.filter((task) => task.status === "done" && task.completedAt.slice(0, 10) === today);
  const nextActionTasks = filteredTasks.filter(
    (task) =>
      task.status === "next" &&
      !isTodayTask(task, today) &&
      !isOverdue(task, referenceNowIso),
  );
  const topFocusTasks = useMemo(() => {
    return filteredTasks
      .filter((task) => task.status !== "done")
      .map((task) => ({
        task,
        ...focusTaskSignals(task, referenceNowIso, today),
      }))
      .filter(({ score }) => score > 0)
      .sort((left, right) => {
        if (right.score !== left.score) {
          return right.score - left.score;
        }
        return compareTasks(left.task, right.task);
      })
      .slice(0, 3);
  }, [filteredTasks, referenceNowIso, today]);
  const bestNextTask = topFocusTasks[0]?.task || null;
  const activeTask = useMemo(
    () => (activeTaskId ? tasks.find((task) => task.id === activeTaskId) || null : null),
    [activeTaskId, tasks],
  );
  const nowDate = useMemo(() => (referenceNowIso ? new Date(referenceNowIso) : new Date()), [referenceNowIso]);
  const staleTasks = useMemo(
    () =>
      filteredTasks.filter(
        (task) =>
          task.status !== "done" &&
          daysSince(task.updatedAt, nowDate) >= 7 &&
          (task.priority === "low" || getEisenhowerQuadrant(task) === "eliminate"),
      ),
    [filteredTasks, nowDate],
  );
  const oldReminderTasks = useMemo(
    () =>
      filteredTasks.filter(
        (task) =>
          task.status !== "done" &&
          task.reminderAt &&
          task.reminderAt < referenceNowIso &&
          daysSince(task.updatedAt, nowDate) >= 3,
      ),
    [filteredTasks, nowDate, referenceNowIso],
  );
  const doTasks = useMemo(
    () => filteredTasks.filter((task) => task.status !== "done" && getEisenhowerQuadrant(task) === "do"),
    [filteredTasks],
  );
  const repeatedSnoozeTasks = useMemo(
    () =>
      filteredTasks.filter(
        (task) => task.status !== "done" && task.reminderAt && (task.snoozeCount || 0) >= 2,
      ),
    [filteredTasks],
  );
  const overdueLowPriorityTasks = useMemo(
    () =>
      filteredTasks.filter(
        (task) => task.status !== "done" && task.priority === "low" && isOverdue(task, referenceNowIso),
      ),
    [filteredTasks, referenceNowIso],
  );
  const scheduleCandidate = useMemo(
    () =>
      doTasks.find(
        (task) =>
          !isOverdue(task, referenceNowIso) &&
          !isTodayTask(task, today) &&
          task.priority !== "high",
      ) || null,
    [doTasks, referenceNowIso, today],
  );
  const completedHighPriorityToday = useMemo(
    () => completedToday.filter((task) => task.priority === "high").length,
    [completedToday],
  );
  const focusStreak = useMemo(() => computeCompletedStreak(tasks, today), [tasks, today]);
  const quickTaskParse = useMemo(() => (draft.taskType === "quick_task" ? parseQuickTaskInput(draft.title) : null), [draft.taskType, draft.title]);

  const boardColumns = useMemo(() => {
    const grouped = new Map<string, Task[]>();
    const visible = filteredTasks.filter((task) => task.status !== "done" || boardGrouping === "status");
    visible.forEach((task) => {
      const key =
        boardGrouping === "status"
          ? task.status
          : boardGrouping === "priority"
            ? task.priority
            : getEisenhowerQuadrant(task);
      grouped.set(key, [...(grouped.get(key) || []), task]);
    });

    const order =
      boardGrouping === "status"
        ? ["inbox", "next", "scheduled", "done"]
        : boardGrouping === "priority"
          ? ["high", "medium", "low"]
          : ["do", "schedule", "delegate", "eliminate"];

    const columns = order.map((key) => ({
      key,
      label: boardColumnLabel(boardGrouping, key),
      tasks: grouped.get(key) || [],
    }));
    if (boardFocusKey === "all") {
      return columns;
    }
    return columns.filter((column) => column.key === boardFocusKey);
  }, [boardFocusKey, boardGrouping, filteredTasks]);

  const projectSummaries = useMemo(() => {
    const groups = new Map<string, Task[]>();
    filteredTasks
      .filter((task) => task.taskType === "project")
      .forEach((task) => {
        const key = task.projectId || task.id;
        groups.set(key, [...(groups.get(key) || []), task]);
      });

    return Array.from(groups.entries()).map(([key, items]) => {
      const openItems = items.filter((item) => item.status !== "done");
      const checklistTotal = items.reduce((sum, item) => sum + item.checklist.length, 0);
      const checklistComplete = items.reduce(
        (sum, item) => sum + item.checklist.filter((check) => check.completed).length,
        0,
      );
      const nextDueItem = [...openItems].sort(compareTasks)[0];
      const highestPriority = openItems.some((item) => item.priority === "high")
        ? "high"
        : openItems.some((item) => item.priority === "medium")
          ? "medium"
          : "low";
      const representative = nextDueItem || items[0];
      return {
        id: key,
        title: representative?.title || key,
        items,
        openItems,
        openSubtasks: items.reduce(
          (sum, item) => sum + item.checklist.filter((check) => !check.completed).length,
          0,
        ),
        checklistTotal,
        checklistComplete,
        progress:
          checklistTotal > 0
            ? Math.round((checklistComplete / checklistTotal) * 100)
            : items.length > 0
              ? Math.round(((items.length - openItems.length) / items.length) * 100)
              : 0,
        nextDueItem,
        priority: highestPriority as TaskPriority,
        eisenhower: representative ? getEisenhowerQuadrant(representative) : "schedule",
      };
    });
  }, [filteredTasks]);

  const openComposer = useCallback((taskType: TaskType, task?: Task, options?: { prefill?: string }) => {
    const nextDraft: TaskDraft = task
      ? createDraft(task)
      : {
          ...createDraft(),
          taskType,
          title: options?.prefill || "",
          status: taskType === "project" ? "next" : "inbox",
        };
    setDraft(nextDraft);
    setComposerMode(taskType);
    setQuickOptionsExpanded(
      taskType === "project" ||
        Boolean(
          task?.dueAt ||
            task?.reminderAt ||
            task?.category ||
            task?.repeatReminder !== "none" ||
            (task?.status && !["inbox", "scheduled"].includes(task.status)),
        ),
    );
    setMessage("");
  }, []);

  const closeComposer = useCallback(() => {
    setComposerMode(null);
    setDraft(createDraft());
    setQuickOptionsExpanded(false);
  }, []);

  const setViewWithContext = useCallback((view: TaskView, options?: { group?: BoardGrouping; bucket?: string }) => {
    setActiveView(view);
    if (options?.group) {
      setBoardGrouping(options.group);
    }
    if (view === "board") {
      setBoardFocusKey(options?.bucket || "all");
    }
  }, []);

  const persistTaskUpdate = useCallback(async (task: Task, patch: Partial<Task>, options?: { quiet?: boolean }) => {
    const updated = await apiFetch<Task>(
      `/api/tasks/${task.id}`,
      jsonRequest(
        {
          ...task,
          ...patch,
        },
        { method: "PUT" },
      ),
    );

    setTasks((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    setUpdatedTaskId(updated.id);

    if (!options?.quiet) {
      setMessage("Task updated.");
      setMessageTone("success");
    }

    return updated;
  }, []);

  useEffect(() => {
    if (!updatedTaskId) {
      return;
    }
    const timeoutId = window.setTimeout(() => {
      setUpdatedTaskId(null);
    }, 1800);

    return () => window.clearTimeout(timeoutId);
  }, [updatedTaskId]);

  useEffect(() => {
    if (!highlightedTaskId) {
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      taskRefs.current[highlightedTaskId]?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [highlightedTaskId]);

  const updateTaskStatus = useCallback(async (id: string, status: TaskStatus) => {
    const task = tasks.find((item) => item.id === id);
    if (!task) {
      return;
    }

    try {
      setSaving(true);
      await persistTaskUpdate(
        task,
        {
          status,
          completedAt: status === "done" ? new Date().toISOString() : "",
        },
        { quiet: true },
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to update task status.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }, [persistTaskUpdate, tasks]);

  const snoozeTask = useCallback(async (task: Task, mode: "15m" | "1h" | "tomorrow_morning") => {
    try {
      setSaving(true);
      await persistTaskUpdate(
        task,
        {
          reminderAt: snoozeReminderValue(mode),
          status: "scheduled",
          snoozeCount: (task.snoozeCount || 0) + 1,
        },
        { quiet: true },
      );
      setMessage("Reminder snoozed.");
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to snooze reminder.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }, [persistTaskUpdate]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    setReferenceNowIso(new Date().toISOString().slice(0, 16));
    const intervalId = window.setInterval(() => {
      setReferenceNowIso(new Date().toISOString().slice(0, 16));
    }, 60_000);

    if (!("Notification" in window)) {
      setNotificationPermission("unsupported");
    } else {
      setNotificationPermission(Notification.permission);
    }

    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const raw = window.localStorage.getItem(activeTaskStorageKey);
    if (!raw) {
      return;
    }

    try {
      const session = JSON.parse(raw) as ActiveTaskSession;
      if (session?.taskId && session?.startedAt) {
        setActiveTaskId(session.taskId);
        setActiveTaskStartedAt(session.startedAt);
      }
    } catch {
      window.localStorage.removeItem(activeTaskStorageKey);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (!activeTaskId || !activeTaskStartedAt) {
      window.localStorage.removeItem(activeTaskStorageKey);
      return;
    }

    window.localStorage.setItem(
      activeTaskStorageKey,
      JSON.stringify({
        taskId: activeTaskId,
        startedAt: activeTaskStartedAt,
      } satisfies ActiveTaskSession),
    );
  }, [activeTaskId, activeTaskStartedAt]);

  useEffect(() => {
    if (activeTaskId && !tasks.some((task) => task.id === activeTaskId && task.status !== "done")) {
      setActiveTaskId(null);
      setActiveTaskStartedAt("");
    }
  }, [activeTaskId, tasks]);

  useEffect(() => {
    const compose = searchParams.get("compose");
    const prefill = searchParams.get("prefill") || "";
    if (!compose) {
      return;
    }

    const taskType = compose === "project" ? "project" : compose === "quick_task" ? "quick_task" : null;
    if (!taskType) {
      return;
    }

    const intentKey = `${taskType}:${prefill}`;
    if (composeIntentRef.current === intentKey) {
      return;
    }

    composeIntentRef.current = intentKey;
    openComposer(taskType, undefined, { prefill });

    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.delete("compose");
    nextParams.delete("prefill");
    const nextHref = nextParams.toString() ? `${pathname}?${nextParams.toString()}` : pathname;
    router.replace(nextHref, { scroll: false });
  }, [openComposer, pathname, router, searchParams]);

  useEffect(() => {
    const view = searchParams.get("view");
    const group = searchParams.get("group");
    const bucket = searchParams.get("bucket");
    const filter = searchParams.get("filter");
    const highlight = searchParams.get("highlight");
    const searchQuery = searchParams.get("search");

    if (view === "today" || view === "board" || view === "projects") {
      setActiveView(view);
    }
    if (group === "status" || group === "priority" || group === "eisenhower") {
      setBoardGrouping(group);
    }
    if (bucket) {
      setBoardFocusKey(bucket);
    }
    if (!bucket && view === "board") {
      setBoardFocusKey("all");
    }
    if (
      filter === "all" ||
      filter === "tasks" ||
      filter === "reminders" ||
      filter === "projects" ||
      filter === "high_priority" ||
      filter === "overdue" ||
      filter === "needs_review"
    ) {
      setActiveFilter(filter);
    }
    if (searchQuery !== null) {
      setSearch(searchQuery);
    }
    setHighlightedTaskId(highlight || null);
  }, [searchParams]);

  useEffect(() => {
    const action = searchParams.get("action");
    const taskId = searchParams.get("task");
    if (!action || !taskId) {
      return;
    }

    const task = tasks.find((item) => item.id === taskId);
    if (!task) {
      return;
    }

    const intentKey = `${action}:${taskId}:${task.reminderAt}`;
    if (reminderActionIntentRef.current === intentKey) {
      return;
    }
    reminderActionIntentRef.current = intentKey;

    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.delete("action");
    nextParams.delete("task");
    const nextHref = nextParams.toString() ? `${pathname}?${nextParams.toString()}` : pathname;

    if (action === "do_now") {
      void updateTaskStatus(task.id, "done");
      setMessage(`Marked "${task.title}" done.`);
      setMessageTone("success");
    } else if (action === "snooze_15m") {
      void snoozeTask(task, "15m");
    } else if (action === "snooze_1h") {
      void snoozeTask(task, "1h");
    } else if (action === "snooze_tomorrow") {
      void snoozeTask(task, "tomorrow_morning");
    } else if (action === "reschedule") {
      openComposer(task.taskType, task);
      setQuickOptionsExpanded(true);
    }

    router.replace(nextHref, { scroll: false });
  }, [openComposer, pathname, router, searchParams, snoozeTask, tasks, updateTaskStatus]);

  useEffect(() => {
    let cancelled = false;

    async function loadPushConfiguration() {
      if (pushPublicKey) {
        setPushConfigChecked(true);
        return;
      }

      try {
        const result = await apiFetch<{ ok: true; configured: boolean; publicKey: string }>("/api/push/subscribe");
        if (!cancelled && result.publicKey) {
          setPushPublicKey(result.publicKey);
        }
      } catch {
        if (!cancelled) {
          setPushPublicKey("");
        }
      } finally {
        if (!cancelled) {
          setPushConfigChecked(true);
        }
      }
    }

    void loadPushConfiguration();

    return () => {
      cancelled = true;
    };
  }, [pushPublicKey]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (!pushConfigChecked) {
      setPushSubscriptionState("loading");
      return;
    }

    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !pushPublicKey) {
      setPushSubscriptionState("unsupported");
      return;
    }

    let cancelled = false;

    async function checkPushSubscription() {
      try {
        const registration = await navigator.serviceWorker.register("/task-reminders-sw.js");
        const subscription = await registration.pushManager.getSubscription();
        if (!cancelled) {
          setPushSubscriptionState(subscription ? "subscribed" : "ready");
        }
      } catch {
        if (!cancelled) {
          setPushSubscriptionState("ready");
        }
      }
    }

    void checkPushSubscription();

    return () => {
      cancelled = true;
    };
  }, [pushConfigChecked, pushPublicKey]);

  useEffect(() => {
    if (!composerMode || draft.taskType !== "quick_task") {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    });

    return () => window.cancelAnimationFrame(frame);
  }, [composerMode, draft.taskType]);

  useEffect(() => {
    async function maybeNotify() {
      if (notificationPermission !== "granted" || typeof window === "undefined" || !("serviceWorker" in navigator)) {
        return;
      }

      try {
        const registration = await navigator.serviceWorker.ready;
        const sent = JSON.parse(window.localStorage.getItem(reminderStorageKey) || "{}") as Record<string, string>;
        let changed = false;

        for (const task of needsAttention) {
          const notificationKey = `${task.id}:${task.reminderAt}`;
          if (sent[notificationKey]) {
            continue;
          }

          await registration.showNotification(
            task.title,
            {
              body: task.description || `Reminder for ${task.projectId || "your task list"}`,
              tag: notificationKey,
              actions: [
                { action: "do_now", title: "Do now" },
                { action: "snooze_15m", title: "Snooze 15 min" },
                { action: "reschedule", title: "Reschedule" },
              ],
              data: {
                url: "/tasks",
                taskId: task.id,
              },
            } as NotificationOptions & { actions: Array<{ action: string; title: string }> },
          );
          sent[notificationKey] = new Date().toISOString();
          changed = true;

          if (task.repeatReminder !== "none") {
            const nextReminderAt = nextReminderForRepeat(task.reminderAt, task.repeatReminder);
            if (nextReminderAt && nextReminderAt !== task.reminderAt) {
              const updatedTask = await apiFetch<Task>(
                `/api/tasks/${task.id}`,
                jsonRequest(
                  {
                    ...task,
                    reminderAt: nextReminderAt,
                    status: "scheduled",
                  },
                  { method: "PUT" },
                ),
              );
              setTasks((current) => current.map((item) => (item.id === updatedTask.id ? updatedTask : item)));
            }
          }
        }

        if (changed) {
          window.localStorage.setItem(reminderStorageKey, JSON.stringify(sent));
        }
      } catch {
        // Keep reminders visible in-app even if browser notifications fail.
      }
    }

    void maybeNotify();
  }, [needsAttention, notificationPermission]);

  const resolvePushPublicKey = useCallback(async () => {
    if (pushPublicKey) {
      return pushPublicKey;
    }

    const result = await apiFetch<{ ok: true; configured: boolean; publicKey: string }>("/api/push/subscribe");
    const nextKey = result.publicKey?.trim() || "";
    setPushPublicKey(nextKey);
    setPushConfigChecked(true);
    return nextKey;
  }, [pushPublicKey]);

  async function enableReminders() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setMessage("This browser does not support web notifications.");
      setMessageTone("error");
      return;
    }

    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setPushSubscriptionState("unsupported");
      setMessage("Push notifications are not supported in this browser.");
      setMessageTone("error");
      return;
    }

    const resolvedPushPublicKey = (await resolvePushPublicKey()).trim();

    if (!resolvedPushPublicKey) {
      setMessage("Push notifications are not configured yet. Add the VAPID environment variables before enabling notifications.");
      setMessageTone("error");
      return;
    }

    try {
      const registration = await navigator.serviceWorker.register("/task-reminders-sw.js");

      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);

      if (permission !== "granted") {
        setPushSubscriptionState("ready");
        setMessage("Reminder permission was not granted.");
        setMessageTone("neutral");
        return;
      }

      const existingSubscription = await registration.pushManager.getSubscription();
      const subscription =
        existingSubscription ||
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(resolvedPushPublicKey),
        }));

      const payload = subscription.toJSON();
      if (!isWebPushSubscriptionData(payload)) {
        throw new Error("The browser returned an invalid push subscription.");
      }

      await apiFetch<{ ok: true; id: string }>(
        "/api/push/subscribe",
        jsonRequest(
          {
            subscription: payload,
            userAgent: navigator.userAgent,
            deviceLabel: /iphone/i.test(navigator.userAgent) ? "iPhone" : "Jarbis browser",
          },
          { method: "POST" },
        ),
      );

      setPushSubscriptionState("subscribed");
      setMessage("Push notifications are enabled for this device.");
      setMessageTone("success");
    } catch (error) {
      setPushSubscriptionState("ready");
      setMessage(error instanceof Error ? error.message : "Could not enable reminders.");
      setMessageTone("error");
    }
  }

  async function disablePushReminders() {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await apiFetch<{ ok: true; removed: number }>(
          "/api/push/subscribe",
          jsonRequest({ endpoint: subscription.endpoint }, { method: "DELETE" }),
        );
        await subscription.unsubscribe();
      }

      setPushSubscriptionState("ready");
      setMessage("Push notifications are disabled for this device.");
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not disable push reminders.");
      setMessageTone("error");
    }
  }

  function resolveReminderAt() {
    if (!draft.reminderEnabled) {
      return "";
    }
    if (draft.reminderAt) {
      return draft.reminderAt;
    }
    if (draft.dueAt) {
      return `${draft.dueAt.slice(0, 10)}T09:00`;
    }
    return defaultReminderFromPreset(draft.reminderPreset);
  }

  async function saveTask() {
    if (!draft.title.trim()) {
      setMessage("Task title is required.");
      setMessageTone("error");
      return;
    }

    const parsedQuickTask =
      draft.taskType === "quick_task"
        ? parseQuickTaskInput(draft.title)
        : null;
    const resolvedTitle = (parsedQuickTask?.cleanTitle || draft.title).trim();
    const dueAt = draft.scheduleTouched ? draft.dueAt : draft.dueAt || parsedQuickTask?.dueAt || "";
    const autoReminderEnabled = draft.reminderTouched ? draft.reminderEnabled : draft.reminderEnabled || Boolean(parsedQuickTask?.reminderAt);
    const reminderAt = autoReminderEnabled
      ? draft.reminderTouched
        ? draft.reminderAt || resolveReminderAt()
        : draft.reminderAt || parsedQuickTask?.reminderAt || resolveReminderAt()
      : "";
    const resolvedStatus =
      draft.status === "done"
        ? "done"
        : dueAt || reminderAt
          ? "scheduled"
          : draft.status;
    const payload = {
      taskType: draft.taskType,
      title: resolvedTitle,
      description: draft.description.trim(),
      status: resolvedStatus,
      priority: draft.priority,
      dueAt,
      dueDate: dueAt ? dueAt.slice(0, 10) : "",
      reminderAt,
      repeatReminder: autoReminderEnabled ? draft.repeatReminder : "none",
      projectId: draft.taskType === "project" ? slugify(draft.projectId || resolvedTitle) : "general",
      category: draft.category.trim(),
      source: draft.source,
      tags: [],
      checklist: draft.taskType === "project" ? buildChecklist(draft.checklistText) : [],
      completedAt: resolvedStatus === "done" ? new Date().toISOString() : "",
    };

    try {
      setSaving(true);
      if (draft.id) {
        const updated = await apiFetch<Task>(`/api/tasks/${draft.id}`, jsonRequest(payload, { method: "PUT" }));
        setTasks((current) => current.map((item) => (item.id === updated.id ? updated : item)));
        setMessage(`${draft.taskType === "project" ? "Project" : "Task"} updated.`);
      } else {
        const created = await apiFetch<Task>("/api/tasks", jsonRequest(payload, { method: "POST" }));
        setTasks((current) => [created, ...current]);
        setUpdatedTaskId(created.id);
        setMessage(`${draft.taskType === "project" ? "Project" : "Task"} created.`);
      }
      setMessageTone("success");
      closeComposer();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to save task.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }

  async function deleteTask(id: string) {
    if (!window.confirm("Delete this item?")) {
      return;
    }

    try {
      setSaving(true);
      await apiFetch<{ success: true }>(`/api/tasks/${id}`, { method: "DELETE" });
      setTasks((current) => current.filter((item) => item.id !== id));
      if (draft.id === id) {
        closeComposer();
      }
      setMessage("Item deleted.");
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to delete item.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }

  async function bulkMarkDone(items: Task[]) {
    if (items.length === 0) {
      return;
    }

    try {
      setSaving(true);
      const updatedItems = tasks.map((task) =>
        items.some((item) => item.id === task.id)
          ? {
              ...task,
              status: "done" as TaskStatus,
              completedAt: new Date().toISOString(),
            }
          : task,
      );
      const saved = await apiFetch<Task[]>("/api/tasks", jsonRequest({ items: updatedItems }, { method: "PUT" }));
      setTasks(saved);
      setMessage(`Archived ${items.length} task${items.length === 1 ? "" : "s"} as done.`);
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to archive tasks.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }

  async function bulkDelete(items: Task[]) {
    if (items.length === 0) {
      return;
    }
    if (!window.confirm(`Delete ${items.length} task${items.length === 1 ? "" : "s"}?`)) {
      return;
    }

    try {
      setSaving(true);
      await Promise.all(items.map((task) => apiFetch<{ success: true }>(`/api/tasks/${task.id}`, { method: "DELETE" })));
      setTasks((current) => current.filter((task) => !items.some((item) => item.id === task.id)));
      setMessage(`Deleted ${items.length} task${items.length === 1 ? "" : "s"}.`);
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to delete tasks.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }

  function jumpToBestNextTask() {
    if (!bestNextTask) {
      setMessage("No clear next task right now.");
      setMessageTone("neutral");
      return;
    }
    setHighlightedTaskId(bestNextTask.id);
    setMessage(`Start with: ${bestNextTask.title}`);
    setMessageTone("success");
  }

  function startTaskMode(task: Task) {
    const startedAt = new Date().toISOString();
    setActiveView("today");
    setActiveTaskId(task.id);
    setActiveTaskStartedAt(startedAt);
    setHighlightedTaskId(task.id);
    setMessage(`Working on: ${task.title}`);
    setMessageTone("success");
  }

  function endTaskMode() {
    if (activeTask) {
      setMessage(`Ended focus session for ${activeTask.title}.`);
      setMessageTone("neutral");
    }
    setActiveTaskId(null);
    setActiveTaskStartedAt("");
  }

  function rescheduleTask(task: Task) {
    setRescheduleTaskId(task.id);
  }

  async function runEisenhower() {
    setSaving(true);
    setMessage("");

    try {
      const result = await apiFetch<{ items: Array<{ id: string; urgent: boolean; important: boolean; rationale: string }>; source: string }>(
        "/api/eisenhower",
        jsonRequest(
          {
            tasks: tasks.map((task) => ({
              id: task.id,
              title: task.title,
              project: task.projectId,
              dueDate: task.dueAt || task.dueDate,
              reminderAt: task.reminderAt,
              notes: task.description,
            })),
            projects: projects.map((project) => project.title),
          },
          { method: "POST" },
        ),
      );

      const merged = tasks.map((task) => {
        const update = result.items.find((item) => item.id === task.id);
        return update ? { ...task, urgent: update.urgent, important: update.important, rationale: update.rationale } : task;
      });

      const persisted = await apiFetch<Task[]>("/api/tasks", jsonRequest({ items: merged }, { method: "PUT" }));
      startTransition(() => {
        setTasks(persisted);
      });
      setMessage(`Eisenhower matrix refreshed using ${result.source}.`);
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to run Eisenhower matrix.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }

  async function runEisenhowerForTask(task: Task) {
    try {
      setSaving(true);
      const result = await apiFetch<{ items: Array<{ id: string; urgent: boolean; important: boolean; rationale: string }>; source: string }>(
        "/api/eisenhower",
        jsonRequest(
          {
            tasks: [
              {
                id: task.id,
                title: task.title,
                project: task.projectId,
                dueDate: task.dueAt || task.dueDate,
                reminderAt: task.reminderAt,
                notes: task.description,
              },
            ],
            projects: projects.map((project) => project.title),
          },
          { method: "POST" },
        ),
      );

      const updated = result.items[0];
      if (!updated) {
        return;
      }

      await persistTaskUpdate(
        task,
        {
          urgent: updated.urgent,
          important: updated.important,
          rationale: updated.rationale,
        },
        { quiet: true },
      );
      setMessage(`Re-evaluated "${task.title}" with ${result.source}.`);
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to re-evaluate task.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }

  async function updateTaskPriority(task: Task, priority: TaskPriority) {
    await persistTaskUpdate(task, { priority }, { quiet: true });
  }

  async function stepTaskPriority(task: Task, direction: "raise" | "lower") {
    const order: TaskPriority[] = ["low", "medium", "high"];
    const index = order.indexOf(task.priority);
    const nextIndex =
      direction === "raise"
        ? Math.min(order.length - 1, index + 1)
        : Math.max(0, index - 1);
    if (nextIndex === index) {
      return;
    }
    await updateTaskPriority(task, order[nextIndex]);
    setMessage(`${direction === "raise" ? "Raised" : "Lowered"} priority for ${task.title}.`);
    setMessageTone("success");
  }

  async function updateTaskWorkflow(task: Task, status: TaskStatus) {
    await persistTaskUpdate(
      task,
      {
        status,
        completedAt: status === "done" ? new Date().toISOString() : "",
      },
      { quiet: true },
    );
  }

  async function moveTaskToProject(task: Task, projectId: string) {
    await persistTaskUpdate(task, { projectId: slugify(projectId || task.projectId || task.title) }, { quiet: true });
  }

  async function applyEisenhowerOverride(task: Task, quadrant: EisenhowerQuadrant) {
    const mapping =
      quadrant === "do"
        ? { urgent: true, important: true }
        : quadrant === "schedule"
          ? { urgent: false, important: true }
          : quadrant === "delegate"
            ? { urgent: true, important: false }
            : { urgent: false, important: false };
    await persistTaskUpdate(
      task,
      {
        ...mapping,
        rationale: `Manually set to ${eisenhowerCopy(quadrant).label}.`,
      },
      { quiet: true },
    );
    setMessage(`Updated ${task.title} to ${eisenhowerCopy(quadrant).label}.`);
    setMessageTone("success");
  }

  async function toggleChecklistItem(task: Task, itemId: string) {
    const checklist = task.checklist.map((item) =>
      item.id === itemId ? { ...item, completed: !item.completed } : item,
    );
    await persistTaskUpdate(task, { checklist }, { quiet: true });
  }

  async function completeTask(task: Task) {
    setUndoCompletion({
      task,
      previousStatus: task.status,
      previousCompletedAt: task.completedAt,
    });
    await persistTaskUpdate(
      task,
      {
        status: "done",
        completedAt: new Date().toISOString(),
      },
      { quiet: true },
    );
    if (activeTaskId === task.id) {
      setActiveTaskId(null);
      setActiveTaskStartedAt("");
    }
    setMessage(`Completed: ${task.title}`);
    setMessageTone("success");
  }

  async function undoCompleteTask() {
    if (!undoCompletion) {
      return;
    }
    await persistTaskUpdate(
      undoCompletion.task,
      {
        status: undoCompletion.previousStatus,
        completedAt: undoCompletion.previousCompletedAt,
      },
      { quiet: true },
    );
    setMessage(`Restored: ${undoCompletion.task.title}`);
    setMessageTone("neutral");
    setHighlightedTaskId(undoCompletion.task.id);
    setUndoCompletion(null);
  }

  async function persistTaskOrder(nextTasks: Task[]) {
    const saved = await apiFetch<Task[]>("/api/tasks", jsonRequest({ items: nextTasks }, { method: "PUT" }));
    setTasks(saved);
  }

  async function reorderTask(task: Task, mode: "up" | "down" | "top") {
    const currentIndex = tasks.findIndex((item) => item.id === task.id);
    if (currentIndex === -1) {
      return;
    }

    const nextTasks = [...tasks];
    const [current] = nextTasks.splice(currentIndex, 1);
    let targetIndex = currentIndex;
    if (mode === "up") {
      targetIndex = Math.max(0, currentIndex - 1);
    } else if (mode === "down") {
      targetIndex = Math.min(nextTasks.length, currentIndex + 1);
    } else {
      targetIndex = 0;
    }
    nextTasks.splice(targetIndex, 0, current);
    await persistTaskOrder(nextTasks);
    setUpdatedTaskId(task.id);
    setMessage(`Moved "${task.title}" ${mode === "top" ? "to the top" : mode}.`);
    setMessageTone("success");
  }

  async function applyQuickReschedule(task: Task, preset: "none" | "today" | "tomorrow" | "weekend" | "next_week") {
    const nextDueAt = quickDuePresetValue(preset);
    const nextReminderAt = task.reminderAt
      ? preset === "none"
        ? ""
        : nextDueAt || reminderPresetValue("tomorrow_morning")
      : "";
    const nextStatus =
      preset === "none"
        ? task.taskType === "project"
          ? "next"
          : "inbox"
        : "scheduled";

    try {
      setSaving(true);
      await persistTaskUpdate(
        task,
        {
          dueAt: nextDueAt,
          dueDate: nextDueAt ? nextDueAt.slice(0, 10) : "",
          reminderAt: nextReminderAt,
          status: nextStatus,
        },
        { quiet: true },
      );
      setRescheduleTaskId(null);
      setMessage(
        preset === "none"
          ? `Moved ${task.title} back to ${nextStatus === "next" ? "Next" : "Inbox"}.`
          : `Rescheduled ${task.title}.`,
      );
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to reschedule task.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }

  async function completeProject(project: (typeof projectSummaries)[number]) {
    if (project.openItems.length === 0) {
      return;
    }

    try {
      setSaving(true);
      const updatedItems = tasks.map((task) =>
        project.items.some((item) => item.id === task.id)
          ? {
              ...task,
              status: "done" as TaskStatus,
              completedAt: new Date().toISOString(),
            }
          : task,
      );
      const saved = await apiFetch<Task[]>("/api/tasks", jsonRequest({ items: updatedItems }, { method: "PUT" }));
      setTasks(saved);
      setMessage(`Completed project: ${project.title}`);
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to complete project.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }

  async function updateProjectPriority(project: (typeof projectSummaries)[number], priority: TaskPriority) {
    try {
      setSaving(true);
      const updatedItems = tasks.map((task) =>
        project.items.some((item) => item.id === task.id)
          ? {
              ...task,
              priority,
            }
          : task,
      );
      const saved = await apiFetch<Task[]>("/api/tasks", jsonRequest({ items: updatedItems }, { method: "PUT" }));
      setTasks(saved);
      setMessage(`Updated project priority: ${project.title}`);
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to update project priority.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }

  async function updateProjectEisenhower(project: (typeof projectSummaries)[number], quadrant: EisenhowerQuadrant) {
    try {
      setSaving(true);
      const mapping =
        quadrant === "do"
          ? { urgent: true, important: true }
          : quadrant === "schedule"
            ? { urgent: false, important: true }
            : quadrant === "delegate"
              ? { urgent: true, important: false }
              : { urgent: false, important: false };
      const updatedItems = tasks.map((task) =>
        project.items.some((item) => item.id === task.id)
          ? {
              ...task,
              ...mapping,
              rationale: `Manually set project to ${eisenhowerCopy(quadrant).label}.`,
            }
          : task,
      );
      const saved = await apiFetch<Task[]>("/api/tasks", jsonRequest({ items: updatedItems }, { method: "PUT" }));
      setTasks(saved);
      setMessage(`Updated project Eisenhower: ${project.title}`);
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to update project classification.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }

  function renderTaskCard(task: Task, options?: { compact?: boolean; boardColumnKey?: string }) {
    const checklistComplete = task.checklist.filter((item) => item.completed).length;
    const reminderDue = Boolean(referenceNowIso && task.reminderAt && task.reminderAt <= referenceNowIso && task.status !== "done");
    const isDone = task.status === "done";
    const eisenhower = eisenhowerCopy(getEisenhowerQuadrant(task));
    const compact = options?.compact || false;
    const isHighlighted = highlightedTaskId === task.id;
    const isRecentlyUpdated = updatedTaskId === task.id;
    const isActiveTask = activeTaskId === task.id;
    const dimForFocus = Boolean(activeTaskId && activeTaskId !== task.id && activeView === "today");

    return (
      <div
        key={task.id}
        ref={(node) => {
          taskRefs.current[task.id] = node;
        }}
        className={`rounded-2xl border bg-background p-4 transition-all duration-300 ${
          isActiveTask
            ? "border-emerald-300 bg-emerald-50/70 shadow-[0_0_0_2px_rgba(16,185,129,0.12)]"
            : isHighlighted
            ? "border-primary/40 shadow-[0_0_0_2px_rgba(14,165,233,0.15)]"
            : isRecentlyUpdated
              ? "border-primary/30 bg-primary/5 shadow-[0_0_0_1px_rgba(14,165,233,0.12)]"
              : "border-border"
        } ${dimForFocus ? "opacity-60" : ""}`}
      >
        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => void completeTask(task)}
              className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${
                isDone ? "border-emerald-300 bg-emerald-50 text-emerald-700" : "border-border bg-card text-muted-foreground"
              }`}
              aria-label={isDone ? "Completed task" : "Mark task complete"}
            >
              <CheckCheck className="h-4 w-4" />
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className={`font-semibold ${compact ? "text-sm sm:text-base" : "text-base sm:text-lg"}`}>{task.title}</h3>
                <StatusBadge status={task.priority} />
                <button
                  type="button"
                  onClick={() => void applyEisenhowerOverride(task, getEisenhowerQuadrant(task) === "do" ? "schedule" : getEisenhowerQuadrant(task) === "schedule" ? "delegate" : getEisenhowerQuadrant(task) === "delegate" ? "eliminate" : "do")}
                  className={`rounded-full border px-2 py-1 text-xs font-medium ${eisenhower.className}`}
                  title="Tap to cycle Eisenhower. Use the menu for an exact choice."
                >
                  {eisenhower.label}
                </button>
                <span className="rounded-full border border-border px-2 py-1 text-xs text-muted-foreground">
                  {task.taskType === "project" ? "Project" : "Quick task"}
                </span>
              </div>
              <div className={`mt-2 flex flex-wrap items-center gap-2 text-muted-foreground ${compact ? "text-xs" : "text-sm"}`}>
                <StatusBadge status={task.status} />
                <span>Due: {formatDueLabel(task)}</span>
                <span>Reminder: {task.reminderAt ? formatDateTime(task.reminderAt) : "Off"}</span>
                <span>Area: {task.category || "General"}</span>
                {task.snoozeCount > 0 ? <span>Snoozed: {task.snoozeCount}x</span> : null}
                {task.taskType === "project" ? <span>Checklist: {checklistComplete}/{task.checklist.length}</span> : null}
              </div>
              {isActiveTask ? (
                <div className="mt-2 inline-flex rounded-full border border-emerald-200 bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800">
                  Working on this now
                </div>
              ) : null}
            </div>

            <details className="relative shrink-0">
              <summary className="inline-flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-xl border border-border bg-card text-muted-foreground">
                <MoreHorizontal className="h-4 w-4" />
              </summary>
              <div className="absolute right-0 z-20 mt-2 w-72 rounded-2xl border border-border bg-card p-3 shadow-xl">
                <div className="space-y-3 text-sm">
                  <div className="space-y-2">
                    <div className="font-medium text-foreground">Quick actions</div>
                    <div className="flex flex-wrap gap-2">
                      {!isDone ? (
                        <Button size="sm" onClick={() => void completeTask(task)}>
                          Mark complete
                        </Button>
                      ) : null}
                      <Button size="sm" variant="outline" onClick={() => openComposer(task.taskType, task)}>
                        Edit
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => void runEisenhowerForTask(task)}>
                        Re-evaluate
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="font-medium text-foreground">Priority</div>
                    <div className="flex flex-wrap gap-2">
                      {(["low", "medium", "high"] as TaskPriority[]).map((priority) => (
                        <button
                          key={priority}
                          type="button"
                          onClick={() => void updateTaskPriority(task, priority)}
                          className={`rounded-full border px-3 py-2 ${task.priority === priority ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-background text-muted-foreground"}`}
                        >
                          {priority === "high" ? "High" : priority === "medium" ? "Medium" : "Low"}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="font-medium text-foreground">Workflow</div>
                    <div className="flex flex-wrap gap-2">
                      {(["inbox", "next", "scheduled", "done"] as TaskStatus[]).map((status) => (
                        <button
                          key={status}
                          type="button"
                          onClick={() => void updateTaskWorkflow(task, status)}
                          className={`rounded-full border px-3 py-2 ${task.status === status ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-background text-muted-foreground"}`}
                        >
                          {status === "next" ? "Next" : status === "scheduled" ? "Scheduled" : status === "done" ? "Done" : "Inbox"}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="font-medium text-foreground">Eisenhower</div>
                    <div className="flex flex-wrap gap-2">
                      {(["do", "schedule", "delegate", "eliminate"] as EisenhowerQuadrant[]).map((quadrant) => (
                        <button
                          key={quadrant}
                          type="button"
                          onClick={() => void applyEisenhowerOverride(task, quadrant)}
                          className={`rounded-full border px-3 py-2 ${getEisenhowerQuadrant(task) === quadrant ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-background text-muted-foreground"}`}
                        >
                          {eisenhowerCopy(quadrant).label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="font-medium text-foreground">Order</div>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => void reorderTask(task, "top")}>
                        <ArrowUpToLine className="mr-1 h-3.5 w-3.5" />
                        Top
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => void reorderTask(task, "up")}>
                        <ArrowUp className="mr-1 h-3.5 w-3.5" />
                        Up
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => void reorderTask(task, "down")}>
                        <ArrowDown className="mr-1 h-3.5 w-3.5" />
                        Down
                      </Button>
                    </div>
                  </div>

                  <label className="space-y-2">
                    <span className="font-medium text-foreground">Move to project</span>
                    <select
                      className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                      value={task.projectId}
                      onChange={(event) => void moveTaskToProject(task, event.target.value)}
                    >
                      {projectOptions.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  </label>

                  {task.reminderAt ? (
                    <div className="space-y-2">
                      <div className="font-medium text-foreground">Snooze</div>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" onClick={() => void snoozeTask(task, "15m")}>
                          15 min
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => void snoozeTask(task, "1h")}>
                          1 hour
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => void snoozeTask(task, "tomorrow_morning")}>
                          Tomorrow
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </details>
          </div>
          {!compact && task.description ? <p className="text-sm text-muted-foreground">{task.description}</p> : null}
          {!compact && task.rationale ? <p className="text-sm text-primary">{task.rationale}</p> : null}
          {reminderDue ? (
            <div className="flex flex-wrap gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <span className="font-medium">Reminder is due now.</span>
              <Button size="sm" onClick={() => void completeTask(task)}>
                Do now
              </Button>
              <Button size="sm" variant="outline" onClick={() => void snoozeTask(task, "15m")}>
                Snooze 15 min
              </Button>
              <Button size="sm" variant="outline" onClick={() => void snoozeTask(task, "1h")}>
                Snooze 1 hour
              </Button>
              <Button size="sm" variant="outline" onClick={() => void snoozeTask(task, "tomorrow_morning")}>
                Tomorrow morning
              </Button>
              <Button size="sm" variant="outline" onClick={() => rescheduleTask(task)}>
                Reschedule
              </Button>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {!isDone ? (
              <Button size="sm" variant={isActiveTask ? "secondary" : "outline"} onClick={() => (isActiveTask ? endTaskMode() : startTaskMode(task))}>
                {isActiveTask ? "End session" : "Start"}
              </Button>
            ) : null}
            {!isDone ? (
              <Button size="sm" onClick={() => void completeTask(task)}>
                Mark complete
              </Button>
            ) : null}
            {task.reminderAt ? (
              <Button size="sm" variant="outline" onClick={() => setSnoozePickerTaskId(task.id)}>
                Snooze
              </Button>
            ) : null}
            <Button size="sm" variant="outline" onClick={() => rescheduleTask(task)}>
              Reschedule
            </Button>
            <Button size="sm" variant="outline" onClick={() => setQuickMoveTaskId(task.id)}>
              Quick move
            </Button>
            {task.status === "inbox" ? (
              <Button size="sm" variant="outline" onClick={() => void updateTaskWorkflow(task, "next")}>
                Move to next
              </Button>
            ) : null}
            {!compact ? (
              <Button size="sm" variant="outline" onClick={() => void stepTaskPriority(task, "raise")}>
                Raise
              </Button>
            ) : null}
            {!compact ? (
              <Button size="sm" variant="outline" onClick={() => void stepTaskPriority(task, "lower")}>
                Lower
              </Button>
            ) : null}
            {sortBy === "manual" ? (
              <Button size="sm" variant="outline" onClick={() => void reorderTask(task, "top")}>
                Move to top
              </Button>
            ) : null}
            {options?.boardColumnKey && boardGrouping !== "status" ? (
              <Button size="sm" variant="outline" onClick={() => void setViewWithContext("board", { group: boardGrouping, bucket: options.boardColumnKey })}>
                View bucket
              </Button>
            ) : null}
            <Button size="sm" variant="outline" onClick={() => openComposer(task.taskType, task)}>
              Edit
            </Button>
            <Button size="sm" variant="destructive" onClick={() => void deleteTask(task.id)}>
              Delete
            </Button>
          </div>
        </div>
      </div>
    );
  }

  function renderSection(title: string, detail: string, items: Task[]) {
    return (
      <Card className="rounded-3xl border-border bg-card/90">
        <CardHeader>
          <CardTitle className="text-xl">{title}</CardTitle>
          <CardDescription>{detail}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {items.length > 0 ? items.map((task) => renderTaskCard(task)) : <EmptyState title={`No ${title.toLowerCase()} items`} detail="This section is clear right now." />}
        </CardContent>
      </Card>
    );
  }

  function renderTopFocusSection(items: Array<{ task: Task; score: number; reasons: string[] }>) {
    return (
      <Card className="rounded-3xl border-primary/25 bg-primary/10 shadow-sm">
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle className="text-2xl">Focus Now</CardTitle>
              <CardDescription>Start here. Jarbis picked the next three tasks that matter most right now.</CardDescription>
            </div>
            <Button onClick={jumpToBestNextTask} disabled={!bestNextTask}>
              What should I do next?
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {items.length > 0 ? (
            items.map(({ task, reasons, score }, index) => {
              const eisenhower = eisenhowerCopy(getEisenhowerQuadrant(task));
              const confidence = focusConfidenceLabel(score);
              const reasonSummary = focusReasonSummary(reasons);
              const isActiveTask = activeTaskId === task.id;
              return (
                <div
                  key={task.id}
                  className={`flex items-start gap-3 rounded-2xl border px-4 py-4 shadow-[0_1px_0_rgba(0,0,0,0.03)] ${
                    isActiveTask ? "border-emerald-300 bg-emerald-50/80" : "border-primary/15 bg-background"
                  }`}
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-base font-semibold text-primary">
                    {index + 1}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="text-lg font-semibold leading-6 sm:text-xl">{task.title}</div>
                      <StatusBadge status={task.priority} />
                      <span className={`rounded-full border px-2 py-1 text-xs font-medium ${eisenhower.className}`}>
                        {eisenhower.label}
                      </span>
                      <span className="rounded-full border border-primary/15 bg-primary/5 px-2.5 py-1 text-xs font-medium text-primary">
                        {confidence}
                      </span>
                    </div>
                    {reasons.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {reasons.map((reason) => (
                          <span
                            key={reason}
                            className="rounded-full border border-primary/15 bg-primary/5 px-2.5 py-1 text-xs font-medium text-primary"
                          >
                            {reason}
                          </span>
                        ))}
                      </div>
                    ) : null}
                    <div className="mt-2 text-sm text-muted-foreground">{reasonSummary}</div>
                    <div className="mt-2 flex flex-wrap gap-3 text-sm text-muted-foreground">
                      <span>Due: {formatDueLabel(task)}</span>
                      <span>Reminder: {task.reminderAt ? formatDateTime(task.reminderAt) : "Off"}</span>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2">
                    <Button size="sm" variant={isActiveTask ? "secondary" : "outline"} onClick={() => (isActiveTask ? endTaskMode() : startTaskMode(task))}>
                      {isActiveTask ? "End" : "Start"}
                    </Button>
                    <Button size="sm" onClick={() => void completeTask(task)}>
                      Complete
                    </Button>
                    {task.reminderAt ? (
                      <Button size="sm" variant="outline" onClick={() => setSnoozePickerTaskId(task.id)}>
                        Snooze
                      </Button>
                    ) : null}
                    <Button size="sm" variant="outline" onClick={() => rescheduleTask(task)}>
                      Reschedule
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setQuickMoveTaskId(task.id)}>
                      Quick move
                    </Button>
                  </div>
                </div>
              );
            })
          ) : (
            <EmptyState title="No focus tasks right now" detail="Jarbis does not see any urgent or high-value tasks for today." />
          )}
        </CardContent>
      </Card>
    );
  }

  function renderActiveTaskMode() {
    if (!activeTask) {
      return null;
    }

    const elapsed = formatActiveTaskDuration(activeTaskStartedAt, referenceNowIso);
    return (
      <Card className="rounded-3xl border-emerald-200 bg-emerald-50/80 shadow-sm">
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle className="text-xl">Working on</CardTitle>
              <CardDescription>Jarbis is keeping the rest of Today quieter so you can stay with this one task.</CardDescription>
            </div>
            <Button variant="outline" onClick={endTaskMode}>
              End session
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="rounded-2xl border border-emerald-200 bg-background px-4 py-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="text-lg font-semibold">{activeTask.title}</div>
              <StatusBadge status={activeTask.priority} />
              <span className={`rounded-full border px-2 py-1 text-xs font-medium ${eisenhowerCopy(getEisenhowerQuadrant(activeTask)).className}`}>
                {eisenhowerCopy(getEisenhowerQuadrant(activeTask)).label}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-3 text-sm text-muted-foreground">
              <span>Due: {formatDueLabel(activeTask)}</span>
              <span>Reminder: {activeTask.reminderAt ? formatDateTime(activeTask.reminderAt) : "Off"}</span>
              {elapsed ? <span>Working for: {elapsed}</span> : null}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => void completeTask(activeTask)}>
              Complete
            </Button>
            {activeTask.reminderAt ? (
              <Button size="sm" variant="outline" onClick={() => setSnoozePickerTaskId(activeTask.id)}>
                Snooze
              </Button>
            ) : null}
            <Button size="sm" variant="outline" onClick={() => rescheduleTask(activeTask)}>
              Reschedule
            </Button>
            <Button size="sm" variant="outline" onClick={() => setQuickMoveTaskId(activeTask.id)}>
              Quick move
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  function renderDecisionSupport() {
    const suggestionCards = [];

    if (staleTasks.length > 0 || oldReminderTasks.length > 0) {
      suggestionCards.push(
        <Card key="cleanup" className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-lg">Auto-clean suggestions</CardTitle>
            <CardDescription>
              {staleTasks.length > 0
                ? `You have ${staleTasks.length} low-value or stale task${staleTasks.length === 1 ? "" : "s"} that may be worth cleaning up.`
                : `You have ${oldReminderTasks.length} old reminder${oldReminderTasks.length === 1 ? "" : "s"} that may be outdated.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {staleTasks.length > 0 ? (
              <div className="rounded-2xl border border-border bg-background px-4 py-3 text-sm text-muted-foreground">
                These tasks have not been touched in 7+ days and are low priority or in Eliminate.
              </div>
            ) : null}
            {oldReminderTasks.length > 0 ? (
              <div className="rounded-2xl border border-border bg-background px-4 py-3 text-sm text-muted-foreground">
                Some reminders are already old and may no longer deserve attention.
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {staleTasks.length > 0 ? (
                <Button size="sm" onClick={() => void bulkMarkDone(staleTasks)}>
                  Archive stale tasks
                </Button>
              ) : null}
              {oldReminderTasks.length > 0 ? (
                <Button size="sm" variant="outline" onClick={() => void bulkDelete(oldReminderTasks)}>
                  Delete old reminders
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>,
      );
    }

    if (repeatedSnoozeTasks.length > 0 || overdueLowPriorityTasks.length > 0) {
      const repeatedSnoozeTask = repeatedSnoozeTasks[0] || null;
      const overdueLowPriorityTask = overdueLowPriorityTasks[0] || null;

      suggestionCards.push(
        <Card key="friction" className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-lg">Friction reduction</CardTitle>
            <CardDescription>
              {repeatedSnoozeTasks.length > 0
                ? `${repeatedSnoozeTasks.length} reminder${repeatedSnoozeTasks.length === 1 ? "" : "s"} have been snoozed repeatedly.`
                : `${overdueLowPriorityTasks.length} overdue low-priority task${overdueLowPriorityTasks.length === 1 ? "" : "s"} may not deserve front-row attention.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {repeatedSnoozeTask ? (
              <div className="rounded-2xl border border-border bg-background px-4 py-3 text-sm text-muted-foreground">
                {repeatedSnoozeTask.title} has been snoozed {repeatedSnoozeTask.snoozeCount} times. It may be better to reschedule it properly.
              </div>
            ) : null}
            {overdueLowPriorityTask ? (
              <div className="rounded-2xl border border-border bg-background px-4 py-3 text-sm text-muted-foreground">
                {overdueLowPriorityTask.title} is overdue but still low priority. You may want to downgrade its urgency or move it to Eliminate.
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {repeatedSnoozeTask ? (
                <Button size="sm" onClick={() => rescheduleTask(repeatedSnoozeTask)}>
                  Reschedule repeated reminder
                </Button>
              ) : null}
              {overdueLowPriorityTask ? (
                <Button size="sm" variant="outline" onClick={() => void applyEisenhowerOverride(overdueLowPriorityTask, "eliminate")}>
                  Move to Eliminate
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>,
      );
    }

    if (doTasks.length > 4 || scheduleCandidate) {
      suggestionCards.push(
        <Card key="eisenhower-support" className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-lg">Eisenhower support</CardTitle>
            <CardDescription>
              {doTasks.length > 4
                ? `Too many tasks are in Do right now (${doTasks.length}). Rebalancing can make the list more trustworthy.`
                : "Jarbis found a task that may fit Schedule better than Do."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {scheduleCandidate ? (
              <div className="rounded-2xl border border-border bg-background px-4 py-3 text-sm text-muted-foreground">
                {scheduleCandidate.title} looks less urgent than your other Do tasks.
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {scheduleCandidate ? (
                <Button size="sm" onClick={() => void applyEisenhowerOverride(scheduleCandidate, "schedule")}>
                  Move to Schedule
                </Button>
              ) : null}
              <Button size="sm" variant="outline" onClick={() => setViewWithContext("board", { group: "eisenhower", bucket: "do" })}>
                Review Do bucket
              </Button>
              <Button size="sm" variant="outline" onClick={() => void runEisenhower()}>
                Batch re-evaluate
              </Button>
            </div>
          </CardContent>
        </Card>,
      );
    }

    if (suggestionCards.length === 0) {
      return null;
    }

    return <section className="grid gap-4 xl:grid-cols-2">{suggestionCards}</section>;
  }

  function renderMomentumSection() {
    return (
      <section className="grid gap-4 sm:grid-cols-3">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader className="pb-3">
            <CardDescription>Completed today</CardDescription>
            <CardTitle className="text-3xl">{completedToday.length}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">Tasks closed out so far today.</p>
          </CardContent>
        </Card>
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader className="pb-3">
            <CardDescription>High priority done</CardDescription>
            <CardTitle className="text-3xl">{completedHighPriorityToday}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">Important items you already moved off your plate.</p>
          </CardContent>
        </Card>
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader className="pb-3">
            <CardDescription>Focus streak</CardDescription>
            <CardTitle className="text-3xl">{focusStreak}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">Consecutive days with completed tasks.</p>
          </CardContent>
        </Card>
      </section>
    );
  }

  function renderBoardColumn(column: BoardColumn) {
    return (
      <Card key={column.key} className="min-w-[18rem] snap-start rounded-3xl border-border bg-card/90 xl:min-w-0">
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <CardTitle className="text-lg">{column.label}</CardTitle>
            <StatusBadge
              status={
                boardGrouping === "status"
                  ? (column.key as TaskStatus)
                  : boardGrouping === "priority"
                    ? (column.key as TaskPriority)
                    : column.key === "do"
                      ? "high"
                      : column.key === "schedule"
                        ? "scheduled"
                        : column.key === "delegate"
                          ? "medium"
                          : "low"
              }
            />
          </div>
          <CardDescription>{column.tasks.length} item{column.tasks.length === 1 ? "" : "s"}</CardDescription>
          {boardGrouping !== "status" ? (
            <div className="flex flex-wrap gap-2 pt-1">
              {(boardGrouping === "priority"
                ? (["high", "medium", "low"] as string[])
                : (["do", "schedule", "delegate", "eliminate"] as string[]))
                .filter((key) => key !== column.key)
                .slice(0, 3)
                .map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setBoardFocusKey(key)}
                    className="rounded-full border border-border bg-background px-2.5 py-1 text-xs text-muted-foreground"
                  >
                    {boardColumnLabel(boardGrouping, key)}
                  </button>
                ))}
            </div>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-3">
          {column.tasks.length > 0 ? column.tasks.map((task) => renderTaskCard(task, { compact: true, boardColumnKey: column.key })) : <EmptyState title={`No ${column.label.toLowerCase()} items`} detail="Nothing is grouped here right now." />}
        </CardContent>
      </Card>
    );
  }

  function renderProjectCard(project: (typeof projectSummaries)[number]) {
    return (
      <button
        key={project.id}
        type="button"
        onClick={() => setSelectedProjectId(project.id)}
        className="w-full rounded-3xl border border-border bg-card/90 p-5 text-left transition hover:border-primary/30 hover:bg-primary/5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <div className="text-lg font-semibold">{project.title}</div>
              <StatusBadge status={project.priority} />
              <span className={`rounded-full border px-2 py-1 text-xs font-medium ${eisenhowerCopy(project.eisenhower).className}`}>
                {eisenhowerCopy(project.eisenhower).label}
              </span>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              {project.openItems.length} open item{project.openItems.length === 1 ? "" : "s"} and {project.openSubtasks} open subtask{project.openSubtasks === 1 ? "" : "s"}.
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-background px-3 py-2 text-sm text-muted-foreground">
            {project.progress}% complete
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {project.openItems.length > 0 ? (
            <Button
              size="sm"
              onClick={(event) => {
                event.stopPropagation();
                void completeProject(project);
              }}
            >
              Mark project done
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            onClick={(event) => {
              event.stopPropagation();
              void updateProjectPriority(project, project.priority === "high" ? "medium" : project.priority === "medium" ? "low" : "high");
            }}
          >
            Priority: {project.priority}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={(event) => {
              event.stopPropagation();
              void updateProjectEisenhower(project, project.eisenhower === "do" ? "schedule" : project.eisenhower === "schedule" ? "delegate" : project.eisenhower === "delegate" ? "eliminate" : "do");
            }}
          >
            Eisenhower: {eisenhowerCopy(project.eisenhower).label}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={(event) => {
              event.stopPropagation();
              setSelectedProjectId(project.id);
            }}
          >
            Open details
          </Button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-border bg-background px-4 py-3">
            <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Next due</div>
            <div className="mt-2 text-sm font-medium text-foreground">
              {project.nextDueItem ? formatDueLabel(project.nextDueItem) : "No due item"}
            </div>
          </div>
          <div className="rounded-2xl border border-border bg-background px-4 py-3">
            <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Checklist</div>
            <div className="mt-2 text-sm font-medium text-foreground">
              {project.checklistComplete}/{project.checklistTotal || 0}
            </div>
          </div>
          <div className="rounded-2xl border border-border bg-background px-4 py-3">
            <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Open subtasks</div>
            <div className="mt-2 text-sm font-medium text-foreground">{project.openSubtasks}</div>
          </div>
        </div>
      </button>
    );
  }

  const permissionStatusLabel =
    notificationPermission === "loading"
      ? "Checking browser support..."
      : notificationPermission === "unsupported"
        ? "This browser does not support notifications."
        : notificationPermission;
  const pushStatusLabel =
    pushSubscriptionState === "loading"
      ? "Checking push support..."
      : pushSubscriptionState === "unsupported"
        ? "Push is unavailable until VAPID keys, service workers, and supported browser features are present."
        : pushSubscriptionState === "subscribed"
          ? "This device is subscribed for real push reminders."
          : "This device is ready to subscribe for push reminders.";
  const selectedProject = selectedProjectId ? projectSummaries.find((project) => project.id === selectedProjectId) || null : null;
  const projectOptions = useMemo(
    () =>
      Array.from(
        new Set([
          ...projects.map((project) => project.id),
          ...projectSummaries.map((project) => project.id),
          ...tasks.map((task) => task.projectId).filter(Boolean),
        ]),
      ),
    [projectSummaries, projects, tasks],
  );

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Tasks"
        title="Tasks and reminders"
        description="Quick Task is the default fast path. Projects stay available when the work needs more structure."
        actions={
          <div className="flex w-full flex-wrap gap-3 md:w-auto md:justify-end">
            <Button variant="outline" onClick={enableReminders}>
              {pushSubscriptionState === "subscribed" ? "Notifications enabled" : "Enable notifications"}
            </Button>
            {pushSubscriptionState === "subscribed" ? (
              <Button variant="outline" onClick={disablePushReminders}>
                Disable notifications
              </Button>
            ) : null}
            <Button onClick={runEisenhower} disabled={saving}>
              {saving ? "Working..." : "Run Eisenhower"}
            </Button>
          </div>
        }
      />

      {message ? <FeedbackMessage tone={messageTone} message={message} /> : null}
      {undoCompletion ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <span>{undoCompletion.task.title} completed.</span>
          <Button size="sm" variant="outline" onClick={() => void undoCompleteTask()}>
            <Undo2 className="mr-1 h-3.5 w-3.5" />
            Undo
          </Button>
        </div>
      ) : null}

      <section className="grid gap-4 lg:grid-cols-2">
        <button
          type="button"
          onClick={() => openComposer("quick_task")}
          className="rounded-3xl border border-primary/20 bg-primary/10 p-5 text-left transition hover:border-primary/30 hover:bg-primary/15"
        >
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-primary/15 p-3 text-primary">
              <Plus className="h-5 w-5" />
            </div>
            <div>
              <div className="text-lg font-semibold">Quick Task</div>
              <p className="text-sm text-muted-foreground">Fast reminders like call someone, text Cesar, or buy mulch.</p>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => openComposer("project")}
          className="rounded-3xl border border-border bg-card/90 p-5 text-left transition hover:border-primary/30 hover:bg-primary/5"
        >
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-primary/10 p-3 text-primary">
              <FolderKanban className="h-5 w-5" />
            </div>
            <div>
              <div className="text-lg font-semibold">Project</div>
              <p className="text-sm text-muted-foreground">For bigger work with notes, subtasks, and a longer runway.</p>
            </div>
          </div>
        </button>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {[
          { label: "Inbox", value: inboxTasks.length, detail: "No date yet" },
          { label: "Today", value: todayTasks.length, detail: "Due or scheduled today" },
          { label: "Upcoming", value: upcomingTasks.length, detail: "On the calendar" },
          { label: "Projects", value: projectTasks.length, detail: nextTasks.length ? `${nextTasks.length} ready next` : "Larger multi-step work" },
          { label: "Overdue", value: overdueTasks.length, detail: needsAttention.length ? `${needsAttention.length} need attention` : "Nothing slipping" },
        ].map((item) => (
          <Card key={item.label} className="rounded-3xl border-border bg-card/90">
            <CardHeader className="pb-3">
              <CardDescription>{item.label}</CardDescription>
              <CardTitle className="text-3xl">{item.value}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">{item.detail}</p>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "today", label: "Today", icon: CalendarClock },
            { id: "board", label: "Board", icon: Layers3 },
            { id: "projects", label: "Projects", icon: FolderKanban },
          ].map((view) => {
            const Icon = view.icon;
            const active = activeView === view.id;
            return (
              <button
                key={view.id}
                type="button"
                onClick={() => setViewWithContext(view.id as TaskView)}
                className={`inline-flex h-12 items-center gap-2 rounded-full border px-4 text-sm font-medium ${
                  active ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground"
                }`}
              >
                <Icon className="h-4 w-4" />
                {view.label}
              </button>
            );
          })}
        </div>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardContent className="space-y-4 pt-6">
            <div className="grid gap-3 lg:grid-cols-[1fr_auto_auto]">
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search tasks, projects, notes, or checklist items"
                className="h-11 text-base"
              />
              <select
                className="h-11 rounded-md border border-input bg-background px-3 text-sm"
                value={activeFilter}
                onChange={(event) => setActiveFilter(event.target.value as TaskFilterOption)}
              >
                <option value="all">All</option>
                <option value="tasks">Tasks</option>
                <option value="reminders">Reminders</option>
                <option value="projects">Projects</option>
                <option value="high_priority">High priority</option>
                <option value="overdue">Overdue</option>
                <option value="needs_review">Needs Eisenhower review</option>
              </select>
              <select
                className="h-11 rounded-md border border-input bg-background px-3 text-sm"
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value as TaskSortOption)}
              >
                <option value="manual">Manual</option>
                <option value="due">Due soonest</option>
                <option value="reminder">Reminder soonest</option>
                <option value="priority">Priority</option>
                <option value="updated">Recently updated</option>
              </select>
            </div>

            {activeView === "today" ? (
              <div className="space-y-6">
                {renderActiveTaskMode()}
                {renderTopFocusSection(topFocusTasks)}
                {renderDecisionSupport()}
                {!focusMode ? renderMomentumSection() : null}

                <section className="grid gap-6 xl:grid-cols-2">
                  {renderSection("Overdue", "Tasks and reminders that already slipped.", overdueTasks)}
                  {renderSection("Today", "What needs attention today.", todayTasks)}
                  {renderSection("Reminders soon", "Upcoming reminders in the next few hours.", remindersSoon)}
                  {renderSection("Next actions", "Useful follow-up items that are ready to move.", nextActionTasks)}
                </section>

                {focusMode ? null : (
                  <section className="grid gap-6 xl:grid-cols-2">
                    {renderSection("Upcoming", "What is already on deck.", upcomingTasks)}
                    {renderSection("Completed today", "Quick wins you already finished.", completedToday)}
                  </section>
                )}
              </div>
            ) : null}

            {activeView === "board" ? (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {(["status", "priority", "eisenhower"] as BoardGrouping[]).map((grouping) => (
                    <button
                      key={grouping}
                      type="button"
                      onClick={() => {
                        setBoardGrouping(grouping);
                        setBoardFocusKey("all");
                      }}
                      className={`rounded-full border px-4 py-2 text-sm font-medium ${
                        boardGrouping === grouping ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-background text-muted-foreground"
                      }`}
                    >
                      {grouping === "status" ? "Group by status" : grouping === "priority" ? "Group by priority" : "Group by Eisenhower"}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setBoardFocusKey("all")}
                    className={`rounded-full border px-4 py-2 text-sm font-medium ${boardFocusKey === "all" ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-background text-muted-foreground"}`}
                  >
                    All buckets
                  </button>
                  {(boardGrouping === "status"
                    ? ["inbox", "next", "scheduled", "done"]
                    : boardGrouping === "priority"
                      ? ["high", "medium", "low"]
                      : ["do", "schedule", "delegate", "eliminate"]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setBoardFocusKey(key)}
                      className={`rounded-full border px-4 py-2 text-sm font-medium ${boardFocusKey === key ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-background text-muted-foreground"}`}
                    >
                      {boardColumnLabel(boardGrouping, key)}
                    </button>
                  ))}
                </div>
                <div className="rounded-2xl border border-border bg-background px-4 py-3 text-sm text-muted-foreground">
                  Board is optimized for fast review. On desktop, scan across columns. On mobile, filter to one bucket or use the task menu to move items between groups.
                </div>
                <div className="flex snap-x gap-4 overflow-x-auto pb-2 xl:grid xl:overflow-visible" style={{ gridTemplateColumns: `repeat(${Math.max(boardColumns.length, 1)}, minmax(0, 1fr))` }}>
                  {boardColumns.map((column) => renderBoardColumn(column))}
                </div>
              </div>
            ) : null}

            {activeView === "projects" ? (
              projectSummaries.length > 0 ? (
                <div className="grid gap-4 xl:grid-cols-2">
                  {projectSummaries.map((project) => renderProjectCard(project))}
                </div>
              ) : (
                <EmptyState title="No projects yet" detail="Create a Project when the work needs notes, subtasks, or a longer runway." />
              )
            ) : null}
          </CardContent>
        </Card>

        {focusMode ? null : (
          <Card className="rounded-3xl border-border bg-card/90">
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <CardTitle className="text-xl">Push reminder readiness</CardTitle>
                  <CardDescription>Enable real push reminders after a tap, then let the deployed scheduler deliver notifications even when Jarbis is closed.</CardDescription>
                </div>
                <StatusBadge status={pushSubscriptionState === "loading" ? "pending" : pushSubscriptionState === "subscribed" ? "connected" : "not_connected"} />
              </div>
            </CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-3">
              <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
                In-app reminders are now actionable with do now, snooze, and reschedule.
              </div>
              <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
                Push subscription status: {pushStatusLabel}
              </div>
              <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
                Browser permission: {permissionStatusLabel}
              </div>
            </CardContent>
          </Card>
        )}
      </section>

      {selectedProject ? (
        <div className="fixed inset-0 z-30 flex items-end bg-black/35 sm:items-center sm:justify-center sm:p-6">
          <div className="safe-bottom-padding w-full rounded-t-3xl border border-border bg-card shadow-2xl sm:max-w-3xl sm:rounded-3xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <div className="text-sm font-medium text-muted-foreground">Project detail</div>
                <div className="text-lg font-semibold">{selectedProject.title}</div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProjectId(null)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-background"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[80dvh] space-y-4 overflow-y-auto px-5 py-5">
              <div className="grid gap-4 sm:grid-cols-4">
                <div className="rounded-2xl border border-border bg-background px-4 py-3">
                  <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Progress</div>
                  <div className="mt-2 text-lg font-semibold">{selectedProject.progress}%</div>
                </div>
                <div className="rounded-2xl border border-border bg-background px-4 py-3">
                  <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Open items</div>
                  <div className="mt-2 text-lg font-semibold">{selectedProject.openItems.length}</div>
                </div>
                <div className="rounded-2xl border border-border bg-background px-4 py-3">
                  <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Open subtasks</div>
                  <div className="mt-2 text-lg font-semibold">{selectedProject.openSubtasks}</div>
                </div>
                <div className="rounded-2xl border border-border bg-background px-4 py-3">
                  <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Eisenhower</div>
                  <div className="mt-2">
                    <span className={`rounded-full border px-2 py-1 text-xs font-medium ${eisenhowerCopy(selectedProject.eisenhower).className}`}>
                      {eisenhowerCopy(selectedProject.eisenhower).label}
                    </span>
                  </div>
                </div>
              </div>

              {selectedProject.items.map((item) => (
                <div key={item.id} className="rounded-2xl border border-border bg-background p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="font-medium">{item.title}</div>
                        <StatusBadge status={item.priority} />
                        <span className={`rounded-full border px-2 py-1 text-xs font-medium ${eisenhowerCopy(getEisenhowerQuadrant(item)).className}`}>
                          {eisenhowerCopy(getEisenhowerQuadrant(item)).label}
                        </span>
                      </div>
                      {item.description ? <p className="mt-2 text-sm text-muted-foreground">{item.description}</p> : null}
                      <div className="mt-2 flex flex-wrap gap-3 text-sm text-muted-foreground">
                        <span>Due: {formatDueLabel(item)}</span>
                        <span>Reminder: {item.reminderAt ? formatDateTime(item.reminderAt) : "Off"}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => void completeTask(item)}>
                        Complete
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => openComposer(item.taskType, item)}>
                        Edit
                      </Button>
                    </div>
                  </div>

                  {item.checklist.length > 0 ? (
                    <div className="mt-4 space-y-2">
                      {item.checklist.map((check) => (
                        <label key={check.id} className="flex items-center gap-3 rounded-xl border border-border px-3 py-2 text-sm">
                          <input
                            type="checkbox"
                            checked={check.completed}
                            onChange={() => void toggleChecklistItem(item, check.id)}
                            className="h-4 w-4"
                          />
                          <span className={check.completed ? "text-muted-foreground line-through" : "text-foreground"}>{check.title}</span>
                        </label>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {snoozePickerTaskId ? (
        <div className="fixed inset-0 z-35 flex items-end bg-black/35 sm:items-center sm:justify-center sm:p-6">
          <div className="safe-bottom-padding w-full rounded-t-3xl border border-border bg-card shadow-2xl sm:max-w-md sm:rounded-3xl">
            {(() => {
              const task = tasks.find((item) => item.id === snoozePickerTaskId) || null;
              if (!task) {
                return null;
              }

              return (
                <>
                  <div className="flex items-center justify-between border-b border-border px-5 py-4">
                    <div>
                      <div className="text-sm font-medium text-muted-foreground">Snooze reminder</div>
                      <div className="text-lg font-semibold">{task.title}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSnoozePickerTaskId(null)}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-background"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="space-y-3 px-5 py-5">
                    {[
                      { id: "15m", label: "Snooze 15 min" },
                      { id: "1h", label: "Snooze 1 hour" },
                      { id: "tomorrow_morning", label: "Tomorrow morning" },
                    ].map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => {
                          void snoozeTask(task, option.id as "15m" | "1h" | "tomorrow_morning");
                          setSnoozePickerTaskId(null);
                        }}
                        className="min-h-11 w-full rounded-2xl border border-border bg-background px-4 py-3 text-left text-sm font-medium text-foreground"
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      ) : null}

      {rescheduleTaskId ? (
        <div className="fixed inset-0 z-35 flex items-end bg-black/35 sm:items-center sm:justify-center sm:p-6">
          <div className="safe-bottom-padding w-full rounded-t-3xl border border-border bg-card shadow-2xl sm:max-w-lg sm:rounded-3xl">
            {(() => {
              const task = tasks.find((item) => item.id === rescheduleTaskId) || null;
              if (!task) {
                return null;
              }

              return (
                <>
                  <div className="flex items-center justify-between border-b border-border px-5 py-4">
                    <div>
                      <div className="text-sm font-medium text-muted-foreground">Reschedule</div>
                      <div className="text-lg font-semibold">{task.title}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRescheduleTaskId(null)}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-background"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="space-y-4 px-5 py-5">
                    <div className="text-sm text-muted-foreground">Pick a new time quickly, or open the full editor if you need more control.</div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {[
                        { id: "none", label: "No date" },
                        { id: "today", label: "Today" },
                        { id: "tomorrow", label: "Tomorrow" },
                        { id: "weekend", label: "This weekend" },
                        { id: "next_week", label: "Next week" },
                      ].map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => void applyQuickReschedule(task, preset.id as "none" | "today" | "tomorrow" | "weekend" | "next_week")}
                          className="min-h-11 rounded-2xl border border-border bg-background px-4 py-3 text-left text-sm font-medium text-foreground"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={() => {
                        setRescheduleTaskId(null);
                        openComposer(task.taskType, task);
                        setQuickOptionsExpanded(true);
                      }}
                    >
                      Open full editor
                    </Button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      ) : null}

      {quickMoveTaskId ? (
        <div className="fixed inset-0 z-35 flex items-end bg-black/35 sm:items-center sm:justify-center sm:p-6">
          <div className="safe-bottom-padding w-full rounded-t-3xl border border-border bg-card shadow-2xl sm:max-w-lg sm:rounded-3xl">
            {(() => {
              const task = tasks.find((item) => item.id === quickMoveTaskId) || null;
              if (!task) {
                return null;
              }

              return (
                <>
                  <div className="flex items-center justify-between border-b border-border px-5 py-4">
                    <div>
                      <div className="text-sm font-medium text-muted-foreground">Quick move</div>
                      <div className="text-lg font-semibold">{task.title}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setQuickMoveTaskId(null)}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-background"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="space-y-4 px-5 py-5">
                    <div className="space-y-2">
                      <div className="text-sm font-medium text-foreground">Eisenhower</div>
                      <div className="flex flex-wrap gap-2">
                        {(["do", "schedule", "delegate", "eliminate"] as EisenhowerQuadrant[]).map((quadrant) => (
                          <button
                            key={quadrant}
                            type="button"
                            onClick={() => {
                              void applyEisenhowerOverride(task, quadrant);
                              setQuickMoveTaskId(null);
                            }}
                            className={`rounded-full border px-4 py-2 text-sm font-medium ${getEisenhowerQuadrant(task) === quadrant ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-background text-muted-foreground"}`}
                          >
                            {eisenhowerCopy(quadrant).label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-sm font-medium text-foreground">Priority</div>
                      <div className="flex flex-wrap gap-2">
                        {(["high", "medium", "low"] as TaskPriority[]).map((priority) => (
                          <button
                            key={priority}
                            type="button"
                            onClick={() => {
                              void updateTaskPriority(task, priority);
                              setQuickMoveTaskId(null);
                            }}
                            className={`rounded-full border px-4 py-2 text-sm font-medium ${task.priority === priority ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-background text-muted-foreground"}`}
                          >
                            {priority === "high" ? "High" : priority === "medium" ? "Medium" : "Low"}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-sm font-medium text-foreground">Workflow</div>
                      <div className="flex flex-wrap gap-2">
                        {(["inbox", "next", "scheduled", "done"] as TaskStatus[]).map((status) => (
                          <button
                            key={status}
                            type="button"
                            onClick={() => {
                              void updateTaskWorkflow(task, status);
                              setQuickMoveTaskId(null);
                            }}
                            className={`rounded-full border px-4 py-2 text-sm font-medium ${task.status === status ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-background text-muted-foreground"}`}
                          >
                            {status === "next" ? "Next" : status === "scheduled" ? "Scheduled" : status === "done" ? "Done" : "Inbox"}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      ) : null}

      {composerMode ? (
        <div className="fixed inset-0 z-40 flex items-end bg-black/35 sm:items-center sm:justify-center sm:p-6">
          <div className="safe-bottom-padding w-full rounded-t-3xl border border-border bg-card shadow-2xl sm:max-w-2xl sm:rounded-3xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <div className="text-sm font-medium text-muted-foreground">{composerMode === "quick_task" ? "Quick capture" : "Project planning"}</div>
                <div className="text-lg font-semibold">{draft.id ? `Edit ${draft.taskType === "project" ? "project" : "task"}` : draft.taskType === "project" ? "New project" : "New quick task"}</div>
              </div>
              <button type="button" onClick={closeComposer} className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-background">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[82dvh] space-y-4 overflow-y-auto px-5 py-5">
              <div className="rounded-2xl border border-border bg-background px-4 py-3 text-sm text-muted-foreground">
                {taskSummaryCopy(draft.taskType)}
              </div>

              <label className="space-y-2 text-sm">
                <span className="font-medium">{draft.taskType === "project" ? "Project title" : "Task"}</span>
                <Input
                  ref={draft.taskType === "quick_task" ? titleInputRef : undefined}
                  value={draft.title}
                  onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
                  onKeyDown={(event) => {
                    if (draft.taskType === "quick_task" && event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      void saveTask();
                    }
                  }}
                  placeholder={draft.taskType === "project" ? "Spring yard cleanup" : "Text Cesar"}
                  className="h-12 text-base"
                />
              </label>

              {draft.taskType === "quick_task" && quickTaskParse?.detectedLabel ? (
                <div className="rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-muted-foreground">
                  Jarbis picked up <span className="font-medium text-foreground">{quickTaskParse.detectedLabel}</span>
                  {quickTaskParse.cleanTitle && quickTaskParse.cleanTitle !== draft.title.trim() ? ` and will save "${quickTaskParse.cleanTitle}".` : "."}
                </div>
              ) : null}

              {draft.taskType === "project" ? (
                <>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Notes</span>
                    <Textarea value={draft.description} onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))} placeholder="Scope, context, links, or planning notes." />
                  </label>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="space-y-2 text-sm">
                      <span className="font-medium">Target date and time</span>
                      <Input
                        type="datetime-local"
                        value={draft.dueAt}
                        onChange={(event) => setDraft((current) => ({ ...current, dueAt: event.target.value, scheduleTouched: true }))}
                        className="h-12 text-base"
                      />
                    </label>
                    <label className="space-y-2 text-sm">
                      <span className="font-medium">Priority</span>
                      <select className="h-12 w-full rounded-md border border-input bg-background px-3 text-sm" value={draft.priority} onChange={(event) => setDraft((current) => ({ ...current, priority: event.target.value as TaskPriority }))}>
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                      </select>
                    </label>
                    <label className="space-y-2 text-sm">
                      <span className="font-medium">Workflow</span>
                      <select className="h-12 w-full rounded-md border border-input bg-background px-3 text-sm" value={draft.status} onChange={(event) => setDraft((current) => ({ ...current, status: event.target.value as TaskStatus }))}>
                        <option value="inbox">Inbox</option>
                        <option value="next">Next</option>
                        <option value="scheduled">Scheduled</option>
                        <option value="done">Done</option>
                      </select>
                    </label>
                    <label className="space-y-2 text-sm">
                      <span className="font-medium">Category / area</span>
                      <Input value={draft.category} onChange={(event) => setDraft((current) => ({ ...current, category: event.target.value }))} placeholder="Home, Finance, Yard" className="h-12 text-base" />
                    </label>
                    <label className="space-y-2 text-sm">
                      <span className="font-medium">Project key</span>
                      <Input value={draft.projectId} onChange={(event) => setDraft((current) => ({ ...current, projectId: event.target.value }))} placeholder="spring-yard-cleanup" className="h-12 text-base" />
                    </label>
                  </div>

                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Checklist / subtasks</span>
                    <Textarea value={draft.checklistText} onChange={(event) => setDraft((current) => ({ ...current, checklistText: event.target.value }))} placeholder={"Book dumpster\nCompare mulch prices\nSchedule pickup help"} />
                  </label>
                </>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-2 text-sm">
                    <span className="font-medium">Due date</span>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { label: "No date", value: "none" as const },
                        { label: "Today", value: "today" as const },
                        { label: "Tomorrow", value: "tomorrow" as const },
                        { label: "This weekend", value: "weekend" as const },
                        { label: "Next week", value: "next_week" as const },
                      ].map((chip) => (
                        <button
                          key={chip.value}
                          type="button"
                          onClick={() =>
                            setDraft((current) => ({
                              ...current,
                              dueAt: quickDuePresetValue(chip.value),
                              scheduleTouched: true,
                            }))
                          }
                          className={`rounded-full border px-3 py-2 text-sm ${chip.value === "none" ? (!draft.dueAt ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-card") : draft.dueAt === quickDuePresetValue(chip.value) ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-card"}`}
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2 text-sm">
                    <span className="font-medium">Priority</span>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { label: "Low", value: "low" as const },
                        { label: "Medium", value: "medium" as const },
                        { label: "High", value: "high" as const },
                      ].map((chip) => (
                        <button
                          key={chip.value}
                          type="button"
                          onClick={() => setDraft((current) => ({ ...current, priority: chip.value }))}
                          className={`rounded-full border px-3 py-2 text-sm ${draft.priority === chip.value ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-card"}`}
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-border bg-background p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium">Reminder</div>
                    <p className="text-sm text-muted-foreground">If no time is chosen, Jarbis defaults to 9:00 AM local time.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((current) => ({
                        ...current,
                        reminderEnabled: !current.reminderEnabled,
                        reminderAt: current.reminderEnabled ? "" : current.reminderAt,
                        reminderTouched: true,
                        repeatReminder: current.reminderEnabled ? "none" : current.repeatReminder,
                      }))
                    }
                    className={`inline-flex h-11 items-center rounded-full border px-4 text-sm font-medium ${draft.reminderEnabled ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-card"}`}
                  >
                    {draft.reminderEnabled ? <BellRing className="mr-2 h-4 w-4" /> : <Bell className="mr-2 h-4 w-4" />}
                    {draft.reminderEnabled ? "Reminder on" : "Reminder off"}
                  </button>
                </div>

                <div className="mt-4 space-y-4">
                  <div className="space-y-2 text-sm">
                    <span className="font-medium">Reminder shortcuts</span>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setDraft((current) => ({ ...current, reminderEnabled: false, reminderAt: "", reminderTouched: true, repeatReminder: "none" }))}
                        className={`rounded-full border px-3 py-2 text-sm ${!draft.reminderEnabled ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-card"}`}
                      >
                        No reminder
                      </button>
                      {[
                        { label: "In 1 hour", value: "in_one_hour" as const },
                        { label: "Tonight", value: "tonight" as const },
                        { label: "Tomorrow at 9 AM", value: "tomorrow_morning" as const },
                        { label: "Next week", value: "next_week" as const },
                      ].map((chip) => (
                        <button
                          key={chip.value}
                          type="button"
                          onClick={() =>
                            setDraft((current) => ({
                              ...current,
                              reminderEnabled: true,
                              reminderPreset: chip.value,
                              reminderAt: reminderPresetValue(chip.value),
                              reminderTouched: true,
                            }))
                          }
                          className={`rounded-full border px-3 py-2 text-sm ${draft.reminderEnabled && draft.reminderAt === reminderPresetValue(chip.value) ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-card"}`}
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {draft.taskType === "quick_task" ? (
                    <button
                      type="button"
                      onClick={() => setQuickOptionsExpanded((value) => !value)}
                      className="inline-flex items-center gap-2 text-sm font-medium text-primary"
                    >
                      {quickOptionsExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      {quickOptionsExpanded ? "Hide more options" : "More options"}
                    </button>
                  ) : null}

                  {draft.reminderEnabled && (draft.taskType === "project" || quickOptionsExpanded) ? (
                    <div className="grid gap-4 sm:grid-cols-3">
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Reminder shortcut</span>
                        <select
                          className="h-12 w-full rounded-md border border-input bg-background px-3 text-sm"
                          value={draft.reminderPreset}
                          onChange={(event) => {
                            const preset = event.target.value as ReminderPreset;
                            setDraft((current) => ({
                              ...current,
                              reminderPreset: preset,
                              reminderTouched: true,
                              reminderAt: preset === "custom" ? current.reminderAt : defaultReminderFromPreset(preset),
                            }));
                          }}
                        >
                          <option value="custom">Custom</option>
                          <option value="in_one_hour">In 1 hour</option>
                          <option value="tonight">Tonight</option>
                          <option value="tomorrow_morning">Tomorrow morning</option>
                          <option value="next_week">Next week</option>
                        </select>
                      </label>
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Reminder time</span>
                        <Input
                          type="datetime-local"
                          value={draft.reminderAt}
                          onChange={(event) => setDraft((current) => ({ ...current, reminderAt: event.target.value, reminderPreset: "custom", reminderTouched: true }))}
                          className="h-12 text-base"
                        />
                      </label>
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Repeat until done</span>
                        <select className="h-12 w-full rounded-md border border-input bg-background px-3 text-sm" value={draft.repeatReminder} onChange={(event) => setDraft((current) => ({ ...current, repeatReminder: event.target.value as TaskRepeatReminder }))}>
                          <option value="none">None</option>
                          <option value="daily">Daily</option>
                          <option value="weekly">Weekly</option>
                        </select>
                      </label>
                    </div>
                  ) : null}

                  {draft.taskType === "quick_task" && quickOptionsExpanded ? (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Custom due date and time</span>
                        <Input
                          type="datetime-local"
                          value={draft.dueAt}
                          onChange={(event) => setDraft((current) => ({ ...current, dueAt: event.target.value, scheduleTouched: true }))}
                          className="h-12 text-base"
                        />
                      </label>
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Where it should live</span>
                        <select className="h-12 w-full rounded-md border border-input bg-background px-3 text-sm" value={draft.status} onChange={(event) => setDraft((current) => ({ ...current, status: event.target.value as TaskStatus }))}>
                          <option value="inbox">Inbox</option>
                          <option value="next">Next</option>
                          <option value="scheduled">Scheduled</option>
                          <option value="done">Done</option>
                        </select>
                      </label>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3 border-t border-border px-5 py-4 sm:flex-row sm:justify-end">
              <Button variant="outline" onClick={closeComposer} disabled={saving}>
                Cancel
              </Button>
              <Button onClick={saveTask} disabled={saving}>
                {saving ? "Saving..." : draft.id ? `Update ${draft.taskType === "project" ? "project" : "task"}` : `Create ${draft.taskType === "project" ? "project" : "task"}`}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
