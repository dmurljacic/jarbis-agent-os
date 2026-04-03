import { HomeDashboard } from "@/components/home/home-dashboard";
import { getCalendarViewData } from "@/lib/server/calendar";
import { queueDueTaskPushProcessing } from "@/lib/server/push";
import { getHomeSnapshot, listTasks } from "@/lib/server/store";

export const dynamic = "force-dynamic";

function todayDate() {
  return new Date().toISOString().slice(0, 10);
}

function describeTaskDate(value: string) {
  if (!value) {
    return "No date yet";
  }

  return value.includes("T") ? value.replace("T", " at ") : value;
}

export default async function Page() {
  queueDueTaskPushProcessing();
  const today = todayDate();
  const nowIso = new Date().toISOString().slice(0, 16);
  const [snapshot, tasks, calendarData] = await Promise.all([
    getHomeSnapshot(),
    listTasks(),
    getCalendarViewData({ from: today, to: today }),
  ]);

  const openTasks = tasks.filter((task) => task.status !== "done");
  const todayTasks = openTasks
    .filter((task) => {
      const deadline = task.dueAt || task.reminderAt || task.dueDate;
      return Boolean(deadline && deadline.slice(0, 10) === today);
    })
    .slice(0, 6)
    .map((task) => ({
      id: task.id,
      title: task.title,
      detail: task.reminderAt
        ? `Reminder ${describeTaskDate(task.reminderAt)}`
        : task.dueAt
          ? `Due ${describeTaskDate(task.dueAt)}`
          : "Scheduled for today",
    }));

  const overdueTasks = openTasks
    .filter((task) => {
      const deadline = task.dueAt || task.reminderAt || (task.dueDate ? `${task.dueDate}T23:59` : "");
      return Boolean(deadline && deadline < nowIso);
    })
    .slice(0, 6)
    .map((task) => ({
      id: task.id,
      title: task.title,
      detail: task.reminderAt
        ? `Reminder was ${describeTaskDate(task.reminderAt)}`
        : task.dueAt
          ? `Due was ${describeTaskDate(task.dueAt)}`
          : task.dueDate
            ? `Due was ${task.dueDate}`
            : "Needs attention",
    }));

  const todayEvents = calendarData.items
    .filter((item) => item.start.slice(0, 10) === today)
    .slice(0, 6)
    .map((item) => ({
      id: item.id,
      title: item.title,
      detail: item.allDay ? "All day" : item.start.replace("T", " at "),
      calendarLabel: item.calendarLabel,
      calendarColor: item.calendarColor,
    }));

  return <HomeDashboard snapshot={snapshot} focusData={{ todayTasks, overdueTasks, todayEvents }} />;
}
