import { TasksPageClient } from "@/components/tasks/tasks-page-client";
import { queueDueTaskPushProcessing } from "@/lib/server/push";
import { listProjects, listTasks } from "@/lib/server/store";

export const dynamic = "force-dynamic";

export default async function TasksPage() {
  queueDueTaskPushProcessing();
  const [tasks, projects] = await Promise.all([listTasks(), listProjects()]);
  return <TasksPageClient initialTasks={tasks} projects={projects} />;
}
