import { DomainError } from "../../domain/shared/errors.js";
import type { DirectoryRepository } from "../../domain/ports/DirectoryRepository.js";
import type { ProjectRepository } from "../../domain/ports/ProjectRepository.js";
import type { TaskRepository } from "../../domain/ports/TaskRepository.js";
import type { Config } from "../../infrastructure/config/Config.js";
import { assertProjectWritable, resolveProjectId } from "../../infrastructure/config/Config.js";
import {
  assertTaskWritable,
  describeColumn,
  formatTaskWriteResult,
} from "./writeHelpers.js";

export interface MoveTaskInput {
  taskId: number;
  project?: number | string;
  boardId?: number;
  boardColumnId?: number;
}

export class MoveTask {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly projects: ProjectRepository,
    private readonly directory: DirectoryRepository,
    private readonly config: Config,
  ) {}

  async execute(input: MoveTaskInput) {
    if (
      input.project === undefined &&
      input.boardId === undefined &&
      input.boardColumnId === undefined
    ) {
      throw new DomainError("VALIDATION", "Provide project, boardId, or boardColumnId.");
    }
    const task = await this.tasks.byId(input.taskId);
    assertTaskWritable(this.config, task);

    const projectId =
      resolveProjectId(this.config, input.project) ?? task.locations[0]?.projectId;
    if (projectId === undefined) {
      throw new DomainError("VALIDATION", "Cannot infer target project; pass project explicitly.");
    }
    assertProjectWritable(this.config, projectId);

    const names = await describeColumn(this.projects, projectId, input.boardColumnId);
    if (input.boardId !== undefined) {
      const board = (await this.projects.boards(projectId)).find(
        (item) => item.id === input.boardId,
      );
      if (!board) {
        throw new DomainError(
          "VALIDATION",
          `Board ${input.boardId} does not belong to project ${projectId}.`,
        );
      }
      if (names.boardName && names.boardName !== board.name) {
        throw new DomainError(
          "VALIDATION",
          `Column ${input.boardColumnId} does not belong to board ${input.boardId}.`,
        );
      }
    }

    if (input.project !== undefined) {
      await this.tasks.addLocation(task.id, {
        projectId,
        ...(input.boardColumnId !== undefined ? { boardColumnId: input.boardColumnId } : {}),
      });
    }
    if (input.boardId !== undefined) {
      await this.tasks.setBoard(task.id, input.boardId);
    }
    if (input.boardColumnId !== undefined) {
      await this.tasks.setBoardColumn(task.id, input.boardColumnId);
    }

    const moved = await this.tasks.byId(task.id);
    return formatTaskWriteResult("moved", moved, this.directory);
  }
}
