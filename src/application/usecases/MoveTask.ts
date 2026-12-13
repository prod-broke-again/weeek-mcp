import { DomainError } from "../../domain/shared/errors.js";
import type { DirectoryRepository } from "../../domain/ports/DirectoryRepository.js";
import type { ProjectRepository } from "../../domain/ports/ProjectRepository.js";
import type { TaskRepository } from "../../domain/ports/TaskRepository.js";
import type { Config, SemanticStage } from "../../infrastructure/config/Config.js";
import { assertProjectWritable, resolveProjectId } from "../../infrastructure/config/Config.js";
import {
  assertTaskWritable,
  describeColumn,
  formatTaskWriteResult,
} from "./writeHelpers.js";
import { BoardAliasResolver, type ResolvedBoard } from "../aliases/BoardAliasResolver.js";

export interface MoveTaskInput {
  taskId: number;
  project?: number | string;
  boardId?: number;
  boardColumnId?: number;
  /** Board alias from WEEEK_BOARD_ALIASES or numeric board id. */
  board?: number | string;
  /** Semantic target stage; resolved to a column id on the target board. */
  stage?: SemanticStage;
}

export class MoveTask {
  private readonly boardAliases: BoardAliasResolver;

  constructor(
    private readonly tasks: TaskRepository,
    private readonly projects: ProjectRepository,
    private readonly directory: DirectoryRepository,
    private readonly config: Config,
    boardAliases?: BoardAliasResolver,
  ) {
    this.boardAliases = boardAliases ?? new BoardAliasResolver(config);
  }

  async execute(input: MoveTaskInput) {
    if (
      input.project === undefined &&
      input.board === undefined &&
      input.boardId === undefined &&
      input.boardColumnId === undefined &&
      input.stage === undefined
    ) {
      throw new DomainError(
        "VALIDATION",
        "Provide project, board, boardId, boardColumnId, or stage.",
      );
    }
    if (input.boardColumnId !== undefined && input.stage !== undefined) {
      throw new DomainError("VALIDATION", "Provide either boardColumnId or stage, not both.");
    }

    const task = await this.tasks.byId(input.taskId);
    assertTaskWritable(this.config, task);

    const targetBoard =
      input.board !== undefined ? this.boardAliases.resolve(input.board) : undefined;
    if (
      input.boardId !== undefined &&
      targetBoard !== undefined &&
      input.boardId !== targetBoard.boardId
    ) {
      throw new DomainError(
        "VALIDATION",
        `boardId ${input.boardId} does not match board alias "${targetBoard.alias}" (#${targetBoard.boardId}).`,
      );
    }
    const boardId = input.boardId ?? targetBoard?.boardId;

    let stageBoard: ResolvedBoard | undefined;
    let boardColumnId = input.boardColumnId;
    if (input.stage !== undefined) {
      const currentBoardId =
        boardId ?? task.locations.find((location) => location.boardId !== null)?.boardId ?? undefined;
      if (currentBoardId === undefined) {
        throw new DomainError(
          "VALIDATION",
          `Task ${task.id} is not on a board; pass board or boardId together with stage.`,
        );
      }
      stageBoard = targetBoard ?? this.boardAliases.resolve(currentBoardId);
      boardColumnId = this.boardAliases.requireStage(stageBoard, input.stage);
    }

    let projectId: number | undefined;
    if (input.project !== undefined) projectId = resolveProjectId(this.config, input.project);
    else if (targetBoard?.projectId !== undefined) projectId = targetBoard.projectId;
    else if (stageBoard?.projectId !== undefined) projectId = stageBoard.projectId;
    else projectId = resolveProjectId(this.config, undefined) ?? task.locations[0]?.projectId;
    if (projectId === undefined) {
      throw new DomainError("VALIDATION", "Cannot infer target project; pass project explicitly.");
    }
    assertProjectWritable(this.config, projectId);

    const names = await describeColumn(this.projects, projectId, boardColumnId);
    if (boardId !== undefined) {
      const board = (await this.projects.boards(projectId)).find((item) => item.id === boardId);
      if (!board) {
        throw new DomainError(
          "VALIDATION",
          `Board ${boardId} does not belong to project ${projectId}.`,
        );
      }
      if (names.boardName && names.boardName !== board.name) {
        throw new DomainError(
          "VALIDATION",
          `Column ${boardColumnId} does not belong to board ${boardId}.`,
        );
      }
    }

    const alreadyLocated = task.locations.some((location) => location.projectId === projectId);
    if (input.project !== undefined || (targetBoard !== undefined && !alreadyLocated)) {
      await this.tasks.addLocation(task.id, {
        projectId,
        ...(boardColumnId !== undefined ? { boardColumnId } : {}),
      });
    }
    if (boardId !== undefined) {
      await this.tasks.setBoard(task.id, boardId);
    }
    if (boardColumnId !== undefined) {
      await this.tasks.setBoardColumn(task.id, boardColumnId);
    }

    const moved = await this.tasks.byId(task.id);
    return formatTaskWriteResult("moved", moved, this.directory);
  }
}
