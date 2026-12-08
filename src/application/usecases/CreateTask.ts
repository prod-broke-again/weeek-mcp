import { DomainError } from "../../domain/shared/errors.js";
import type { Config } from "../../infrastructure/config/Config.js";
import type { DirectoryRepository } from "../../domain/ports/DirectoryRepository.js";
import type { ProjectRepository } from "../../domain/ports/ProjectRepository.js";
import type { TaskRepository } from "../../domain/ports/TaskRepository.js";
import type { Priority, TagId, TaskId, TaskType, UserId } from "../../domain/shared/types.js";
import type { UpdateTaskInput } from "../../domain/task/write.js";
import {
  assertDateModes,
  describeColumn,
  formatTaskWriteResult,
  requireProjectId,
} from "./writeHelpers.js";

export interface CreateTaskUseCaseInput {
  title: string;
  description?: string | null;
  project?: number | string;
  boardColumnId?: number;
  day?: string | null;
  startDate?: string | null;
  dueDate?: string | null;
  startDateTime?: string | null;
  dueDateTime?: string | null;
  priority?: Priority;
  type?: TaskType;
  assigneeUserId?: UserId | null;
  parentId?: TaskId | null;
  tags?: TagId[];
  customFields?: Record<string, unknown>;
}

export class CreateTask {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly projects: ProjectRepository,
    private readonly directory: DirectoryRepository,
    private readonly config: Config,
  ) {}

  async execute(input: CreateTaskUseCaseInput) {
    assertDateModes(input);
    const projectId = requireProjectId(this.config, input.project);
    await describeColumn(this.projects, projectId, input.boardColumnId);

    const postCreateUpdate: UpdateTaskInput = {};
    for (const key of [
      "startDate",
      "dueDate",
      "startDateTime",
      "dueDateTime",
      "tags",
    ] as const) {
      const value = input[key];
      if (value !== undefined) postCreateUpdate[key] = value as never;
    }

    const created = await this.tasks.create({
      title: input.title,
      description: input.description,
      day: input.day,
      parentId: input.parentId,
      userId: input.assigneeUserId,
      locations: [{ projectId, boardColumnId: input.boardColumnId ?? null }],
      type: input.type,
      priority: input.priority,
      customFields: input.customFields,
    });

    let task = created;
    if (Object.keys(postCreateUpdate).length > 0) {
      try {
        task = await this.tasks.update(created.id, postCreateUpdate);
      } catch (error) {
        throw new DomainError(
          "UPSTREAM",
          `Task #${created.id} was created, but its dates/tags could not be applied. Review the task before retrying.`,
          { cause: error, details: { taskId: created.id, partialWrite: true } },
        );
      }
    }

    return formatTaskWriteResult("created", task, this.directory);
  }
}
