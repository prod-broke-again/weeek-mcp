import type {
  BoardColumnId,
  Priority,
  ProjectId,
  TagId,
  TaskId,
  TaskType,
  UserId,
} from "../shared/types.js";

export interface CreateTaskLocation {
  projectId: ProjectId;
  boardColumnId: BoardColumnId | null;
}

export interface CreateTaskInput {
  title: string;
  description?: string | null;
  day?: string | null;
  parentId?: TaskId | null;
  userId?: UserId | null;
  locations: CreateTaskLocation[];
  type?: TaskType;
  priority?: Priority;
  customFields?: Record<string, unknown>;
}

export interface UpdateTaskInput {
  title?: string | null;
  description?: string | null;
  priority?: Priority;
  type?: TaskType | null;
  startDate?: string | null;
  dueDate?: string | null;
  startDateTime?: string | null;
  dueDateTime?: string | null;
  duration?: number | null;
  tags?: TagId[];
  customFields?: Record<string, unknown>;
}

export interface AddTaskLocationInput {
  projectId: ProjectId;
  boardColumnId?: BoardColumnId | null;
  after?: TaskId;
  before?: TaskId;
}
