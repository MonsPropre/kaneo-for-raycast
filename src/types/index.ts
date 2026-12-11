interface Session {
  session: {
    id: string;
    token: string;
    userId: string;
    createdAt: Date;
    updatedAt: Date;
    expiresAt: Date;
  };
  user?: {
    id: string;
    name: string;
    image: string;
    createdAt: Date;
    updatedAt: Date;
    isAnonymous: boolean;
  };
  expires?: string;
}

interface Project {
  id: number;
  name: string;
  description: string;
  statistics: {
    completionPercentage: number;
    totalTasks: number;
    dueDate: string;
  };
  tasks: Task[];
}

interface Task {
  id: string;
  title: string;
  number: number;
  description: string;
  status: string;
  priority: string;
  dueDate: string | null;
  position: number;
  createdAt: string;
  userId: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
  assigneeImage: string | null;
  projectId: string;
  parentTasks?: Task[];
  subTasks?: Task[];
}

interface TaskRelation {
  id: string;
  sourceTaskId: string;
  targetTaskId: string;
  relationType: string;
  createdAt: string;
  sourceTask: Task;
  targetTask: Task;
}

interface AssignedTask {
  id: string;
  projectId: string;
  number: number;
  title: string;
  status: string;
  statusName: string;
  statusIcon: string;
  priority: string;
  dueDate: string | null;
  projectName: string;
  projectSlug: string;
  projectIcon: string;
  labels: Array<{ id: string; name: string; color: string }>;
}

interface AssignedTasksResponse {
  tasks: AssignedTask[];
  total: number;
}

interface Column {
  isFinal: boolean;
  id: string;
  name: string;
  tasks: Task[];
}

interface ProjectColumn {
  id: string;
  projectId: string;
  name: string;
  slug: string;
  position: number;
  icon: string | null;
  color: string | null;
  isFinal: boolean;
  createdAt: string;
  updatedAt: string;
}

interface ProjectDetail extends Project {
  columns?: Column[];
  data?: {
    columns: Column[];
  };
}

interface UserDetail {
  id: string;
  name: string;
  email: string;
  image: string | null;
}

interface Member {
  organizationId: string;
  userId: string;
  role: string;
  createdAt: string;
  id: string;
  user: UserDetail;
}

interface Users {
  members: Member[];
  total: number;
}

interface Notification {
  id: string;
  userId: string;
  title: string;
  content: string;
  type: string;
  isRead: boolean;
  resourceId: string;
  resourceType: string;
  createdAt: string;
}

interface CreateTaskFormValues {
  title: string;
  description: string;
  status: string;
  priority: string;
  dueDate: Date | null;
  projectId: string;
}

interface CreateProjectFormValues {
  name: string;
  slug: string;
}

type CustomFieldType = "text" | "number" | "date" | "checkbox" | "dropdown" | "multiselect" | (string & {});

interface CustomFieldDefinition {
  id: string;
  projectId: string;
  name: string;
  type: CustomFieldType;
  required: boolean;
  defaultValue?: unknown;
  options?: string[] | null;
  position?: number;
}

interface CustomFieldValue {
  id?: string;
  taskId: string;
  fieldId: string;
  value: unknown;
  field?: CustomFieldDefinition;
}

interface CustomFieldFilterValues {
  fieldId: string;
  values: unknown[];
}

export type {
  Session,
  Project,
  Task,
  TaskRelation,
  ProjectDetail,
  Users,
  Member,
  UserDetail,
  Column,
  ProjectColumn,
  Notification,
  CreateTaskFormValues,
  CreateProjectFormValues,
  CustomFieldDefinition,
  CustomFieldValue,
  CustomFieldFilterValues,
  CustomFieldType,
  AssignedTask,
  AssignedTasksResponse,
};
