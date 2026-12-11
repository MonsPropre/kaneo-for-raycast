import {
  Action,
  ActionPanel,
  Icon,
  LaunchType,
  Widget,
  getPreferenceValues,
  launchCommand,
  openExtensionPreferences,
} from "@raycast/api";
import { useCachedPromise } from "@raycast/utils";
import { KaneoAPI } from "../api/kaneo";
import {
  compareDueDate,
  comparePriority,
  dueDateColor,
  formatShortDate,
  priorityColor,
} from "../lib/task-helpers";

const api = new KaneoAPI();

const formatPriority = (p: string) => (p.charAt(0).toUpperCase() + p.slice(1)).replaceAll("-", " ");

const matchesError = (error: Error | undefined, ...needles: string[]) =>
  !!error && needles.some((n) => error.message.includes(n));

export default function MyTasks() {
  const { workspaceId } = getPreferenceValues<Preferences.Widgets.MyTasks>();

  const {
    data: assigned = [],
    isLoading,
    error,
    revalidate,
  } = useCachedPromise((ws: string) => api.getAssignedTasks(ws), [workspaceId], {
    keepPreviousData: true,
    onError: () => { },
  });

  const tasks = [...assigned].sort((a, b) => compareDueDate(a, b) || comparePriority(a, b));
  const visible = tasks.slice(0, 12);

  const isUnauthorized = matchesError(error, "Unauthorized", "401");
  const isRateLimited = matchesError(error, "429", "Rate limit");
  const emptyState = error ? (
    <Widget.EmptyState
      title={isUnauthorized ? "Authentication failed" : isRateLimited ? "Too many requests" : "Couldn't load tasks"}
      subtitle={
        isUnauthorized
          ? "Check your API token in the settings"
          : isRateLimited
            ? "Kaneo rate limit reached, try again in a moment"
            : "Check your connection and reload"
      }
    />
  ) : (
    <Widget.EmptyState title="No assigned tasks" subtitle="You're up to date" />
  );

  return (
    <Widget.List
      isLoading={isLoading}
      layout={Widget.List.Layout.Rows}
      actions={
        <ActionPanel>
          <Action
            title="Open My Tasks"
            icon={Icon.List}
            onAction={() => launchCommand({ name: "my-tasks", type: LaunchType.UserInitiated })}
          />
          <Action title="Reload Tasks" icon={Icon.ArrowClockwise} onAction={revalidate} />
          {error && <Action title="Open Extension Preferences" icon={Icon.Gear} onAction={openExtensionPreferences} />}
        </ActionPanel>
      }
    >
      {emptyState}
      {visible.map((task) => {
        const priority = task.priority || "no-priority";
        const dueDate = task.dueDate;

        return (
          <Widget.List.Item
            key={task.id}
            id={task.id}
            title={task.title}
            subtitle={task.projectName}
            icon={Icon.Circle}
            accessories={[
              ...(dueDate
                ? [
                  {
                    text: { value: formatShortDate(dueDate), color: dueDateColor(dueDate) },
                    tooltip: "Due Date",
                  },
                ]
                : []),
              { icon: { source: Icon.Flag, tintColor: priorityColor[priority] }, tooltip: formatPriority(priority) },
            ]}
            actions={
              <ActionPanel>
                <Action
                  title="Open Task"
                  icon={Icon.Binoculars}
                  onAction={() =>
                    launchCommand({
                      name: "my-tasks",
                      type: LaunchType.UserInitiated,
                      context: { taskId: task.id, projectId: task.projectId },
                    })
                  }
                />
              </ActionPanel>
            }
          />
        );
      })}
    </Widget.List>
  );
}
