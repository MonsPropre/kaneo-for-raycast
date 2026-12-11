import {
  ActionPanel,
  Action,
  Icon,
  List,
  getPreferenceValues,
  openExtensionPreferences,
  showToast,
  Toast,
  type LaunchProps,
} from "@raycast/api";
import { usePromise, useCachedPromise, showFailureToast } from "@raycast/utils";
import { ChangeStatus, CopyTaskTitle, Revalidate } from "./shortcut";
import type { AssignedTask } from "./types";
import { KaneoAPI } from "./api/kaneo";
import { TaskDetailView } from "./components/TaskDetailView";
import {
  formatShortDate,
  priorityColor,
  columnPriorities,
  comparePriority,
  compareDueDate,
  dueDateColor,
  statusKey,
  rankIn,
} from "./lib/task-helpers";

type ColumnStatus = { id: string; name: string; isDone: boolean };

type MyTask = {
  task: AssignedTask;
  columnStatuses: ColumnStatus[];
};

const STATUS_ORDER = ["backlog", "to-do", "in-progress", "in-review"];

const capitalize = (str: string) => str.charAt(0).toUpperCase() + str.slice(1);

const api = new KaneoAPI();

async function loadColumnsByProject(projectIds: string[]): Promise<Record<string, ColumnStatus[]>> {
  const entries = await Promise.all(
    projectIds.map(async (projectId) => {
      try {
        const columns = await api.getColumns(projectId);
        const statuses = columns.map((c) => ({ id: c.slug, name: c.name, isDone: c.isFinal }));
        return [projectId, statuses] as const;
      } catch (error) {
        console.error(`Kaneo: could not load columns for project ${projectId}:`, error);
        return [projectId, [] as ColumnStatus[]] as const;
      }
    }),
  );
  return Object.fromEntries(entries);
}

type TaskLaunchContext = {
  taskId?: string;
  projectId?: string;
};

async function performTaskUpdate(
  loadingTitle: string,
  successTitle: string,
  successMessage: string,
  failureTitle: string,
  request: () => Promise<unknown>,
  onSuccess?: () => Promise<void>,
) {
  await showToast({ style: Toast.Style.Animated, title: loadingTitle });
  try {
    await request();
    showToast(Toast.Style.Success, successTitle, successMessage);
    if (onSuccess) await onSuccess();
  } catch (error) {
    await showFailureToast(error, {
      title: failureTitle,
      message: error instanceof Error ? error.message : "Unknown error",
    });
  }
}

function createTaskUpdateHandlers(onSuccess?: () => Promise<void>) {
  return {
    updateTaskStatus: (taskId: string, newStatus: string, taskTitle: string) =>
      performTaskUpdate(
        "Updating task status...",
        "Task status updated",
        `"${taskTitle}" moved to ${newStatus}`,
        "Failed to update task status",
        () => api.updateTaskStatus(taskId, newStatus),
        onSuccess,
      ),
    updateTaskPriority: (taskId: string, newPriority: string, taskTitle: string) =>
      performTaskUpdate(
        "Updating task priority...",
        "Task priority updated",
        `"${taskTitle}" set to ${newPriority}`,
        "Failed to update task priority",
        () => api.updateTaskPriority(taskId, newPriority),
        onSuccess,
      ),
  };
}

function LaunchedTaskDetail({ taskId, projectId }: { taskId: string; projectId: string }) {
  const { data: columnsByProject = {} } = useCachedPromise((id: string) => loadColumnsByProject([id]), [projectId], {
    keepPreviousData: true,
  });
  const { updateTaskStatus, updateTaskPriority } = createTaskUpdateHandlers();

  return (
    <TaskDetailView
      taskId={taskId}
      projectId={projectId}
      columnStatuses={columnsByProject[projectId] ?? []}
      columnPriorities={columnPriorities}
      onStatusUpdate={updateTaskStatus}
      onPriorityUpdate={updateTaskPriority}
    />
  );
}

export default function Command(props: LaunchProps<{ launchContext?: TaskLaunchContext }>) {
  const { taskId, projectId } = props.launchContext ?? {};
  if (taskId && projectId) {
    return <LaunchedTaskDetail taskId={taskId} projectId={projectId} />;
  }
  return <MyTasksList />;
}

function MyTasksList() {
  const { workspaceId, sort, webInstanceUrl } = getPreferenceValues<Preferences>();

  const {
    isLoading: tasksLoading,
    data: assigned = [],
    error,
    revalidate: revalidateTasks,
  } = usePromise((ws: string) => api.getAssignedTasks(ws), [workspaceId]);

  const projectIdsKey = [...new Set(assigned.map((t) => t.projectId))].sort().join(",");

  const {
    isLoading: columnsLoading,
    data: columnsByProject = {},
    revalidate: revalidateColumns,
  } = useCachedPromise((ids: string) => loadColumnsByProject(ids.split(",")), [projectIdsKey], {
    execute: projectIdsKey.length > 0,
    keepPreviousData: true,
  });

  const isLoading = tasksLoading || columnsLoading;

  const revalidate = async () => {
    await revalidateTasks();
    await revalidateColumns();
  };

  const openTaskUrl = (projectId: string, taskId: string) => {
    const webUrl = new URL(webInstanceUrl);
    webUrl.pathname = `/dashboard/workspace/${workspaceId}/project/${projectId}/board`;
    webUrl.searchParams.set("taskId", taskId);
    return webUrl.toString();
  };

  const { updateTaskStatus, updateTaskPriority } = createTaskUpdateHandlers(revalidate);

  if (error) {
    const isUnauthorized = error.message.includes("Unauthorized") || error.message.includes("401");

    return (
      <List>
        <List.EmptyView
          icon={Icon.ExclamationMark}
          title={isUnauthorized ? "Authentication Failed" : "Error Loading Tasks"}
          description={
            isUnauthorized
              ? "Your API token appears to be invalid or expired.\nPlease check your extension settings."
              : `Failed to load tasks: ${error.message}`
          }
          actions={
            <ActionPanel>
              <Action title="Open Raycast Preferences" onAction={openExtensionPreferences} />
              <Action.CopyToClipboard title="Copy Error Message" content={error.message} />
            </ActionPanel>
          }
        />
      </List>
    );
  }

  const mine: MyTask[] = [];
  for (const task of assigned) {
    const columnStatuses = columnsByProject[task.projectId] ?? [];
    const isDone = columnStatuses.find((c) => c.id === task.status)?.isDone ?? false;
    if (isDone) continue;
    mine.push({ task, columnStatuses });
  }

  // Group by status, then order the groups by the canonical Kaneo status order.
  const groups = new Map<string, { name: string; items: MyTask[] }>();
  for (const entry of mine) {
    const group = groups.get(entry.task.status);
    if (group) {
      group.items.push(entry);
    } else {
      groups.set(entry.task.status, { name: entry.task.statusName, items: [entry] });
    }
  }

  const orderedGroups = [...groups.entries()].sort(([a], [b]) => rankIn(STATUS_ORDER, a) - rankIn(STATUS_ORDER, b));

  const compareMyTasks = sort === "priority" ? comparePriority : compareDueDate;
  const sortMyTasks = (items: MyTask[]): MyTask[] => [...items].sort((a, b) => compareMyTasks(a.task, b.task));

  return (
    <List isLoading={isLoading} searchBarPlaceholder="Search my tasks...">
      <List.EmptyView
        icon={Icon.CheckCircle}
        title="No open tasks assigned to you"
        description="Tasks assigned to you across all projects will appear here."
      />
      {orderedGroups.map(([statusId, group]) => (
        <List.Section key={statusId} title={group.name} subtitle={`${group.items.length}`}>
          {sortMyTasks(group.items).map((entry) => {
            const item = entry.task;
            const priorityRaw = item.priority || "no-priority";

            return (
              <List.Item
                key={item.id}
                icon={Icon.Circle}
                title={item.title}
                subtitle={item.projectName}
                keywords={[item.projectName]}
                accessories={[
                  ...(item.dueDate
                    ? [
                      {
                        tag: { value: formatShortDate(item.dueDate), color: dueDateColor(item.dueDate) },
                        tooltip: "Due Date",
                      },
                    ]
                    : []),
                  {
                    tag: { value: capitalize(priorityRaw).replaceAll("-", " "), color: priorityColor[priorityRaw] },
                    tooltip: "Priority",
                  },
                ]}
                actions={
                  <ActionPanel>
                    <Action.Push
                      title="Open Task"
                      icon={Icon.Binoculars}
                      target={
                        <TaskDetailView
                          taskId={item.id}
                          projectId={item.projectId}
                          columnStatuses={entry.columnStatuses}
                          columnPriorities={columnPriorities}
                          onStatusUpdate={updateTaskStatus}
                          onPriorityUpdate={updateTaskPriority}
                        />
                      }
                      onPop={revalidate}
                    />

                    <Action.OpenInBrowser title="Open in Kaneo Web" url={openTaskUrl(item.projectId, item.id)} />

                    <Action.CopyToClipboard title="Copy Task Title" content={item.title} shortcut={CopyTaskTitle} />

                    {entry.columnStatuses.length > 0 && (
                      <ActionPanel.Submenu title="Change Status…" icon={Icon.List} shortcut={ChangeStatus}>
                        {entry.columnStatuses
                          .filter((status) => status.id !== item.status)
                          .map((status) => (
                            <Action
                              key={status.id}
                              icon={status.isDone ? Icon.CircleProgress100 : Icon.Circle}
                              shortcut={
                                statusKey[status.id]
                                  ? {
                                    Windows: { modifiers: ["ctrl", "shift"], key: statusKey[status.id] },
                                    macOS: { modifiers: ["cmd", "shift"], key: statusKey[status.id] },
                                  }
                                  : undefined
                              }
                              title={status.name}
                              onAction={() => updateTaskStatus(item.id, status.id, item.title)}
                            />
                          ))}
                      </ActionPanel.Submenu>
                    )}

                    <Action
                      title="Revalidate"
                      icon={Icon.RotateAntiClockwise}
                      shortcut={Revalidate}
                      onAction={() => revalidate()}
                    />
                  </ActionPanel>
                }
              />
            );
          })}
        </List.Section>
      ))}
    </List>
  );
}
