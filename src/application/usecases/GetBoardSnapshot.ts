import type { ProjectRepository } from "../../domain/ports/ProjectRepository.js";
import type { TaskRepository } from "../../domain/ports/TaskRepository.js";
import type { Config, QueueStage, SemanticStage } from "../../infrastructure/config/Config.js";
import { assertProjectAllowed, resolveProjectId } from "../../infrastructure/config/Config.js";
import type { NameResolver } from "../enrichment/NameResolver.js";
import { presentTaskCompact } from "../presenters/TaskPresenter.js";
import { DomainError } from "../../domain/shared/errors.js";
import { BoardAliasResolver } from "../aliases/BoardAliasResolver.js";

export class GetBoardSnapshot {
  private readonly boardAliases: BoardAliasResolver;

  constructor(
    private readonly projects: ProjectRepository,
    private readonly tasks: TaskRepository,
    private readonly config: Config,
    private readonly names: NameResolver,
    boardAliases?: BoardAliasResolver,
  ) {
    this.boardAliases = boardAliases ?? new BoardAliasResolver(config);
  }

  async execute(input: {
    projectId?: number | string;
    boardId?: number;
    board?: number | string;
    stage?: QueueStage;
    perColumn?: number;
    includeCompleted?: boolean;
  }) {
    if (input.boardId === undefined && input.board === undefined) {
      throw new DomainError("VALIDATION", "Provide boardId or board alias (board).");
    }

    const resolvedBoard =
      input.board !== undefined ? this.boardAliases.resolve(input.board) : undefined;
    if (
      input.boardId !== undefined &&
      resolvedBoard !== undefined &&
      input.boardId !== resolvedBoard.boardId
    ) {
      throw new DomainError(
        "VALIDATION",
        `boardId ${input.boardId} does not match board alias "${resolvedBoard.alias}" (#${resolvedBoard.boardId}).`,
      );
    }
    const boardId = input.boardId ?? resolvedBoard?.boardId;
    if (boardId === undefined) {
      throw new DomainError("VALIDATION", "Provide boardId or board alias (board).");
    }

    const explicitProject =
      input.projectId !== undefined ? resolveProjectId(this.config, input.projectId) : undefined;
    const projectId =
      explicitProject ?? resolvedBoard?.projectId ?? resolveProjectId(this.config, undefined);
    if (projectId === undefined) {
      throw new DomainError(
        "VALIDATION",
        "projectId is required (or set WEEEK_DEFAULT_PROJECT_ID / projectId in the board alias)",
      );
    }
    assertProjectAllowed(this.config, projectId);

    const boards = await this.projects.boards(projectId);
    const board = boards.find((b) => b.id === boardId);
    if (!board) {
      throw new DomainError("NOT_FOUND", `Board ${boardId} not found in project ${projectId}`);
    }

    const allColumns = await this.projects.columns(board.id, projectId);
    let columns = allColumns;
    let stageLabel: QueueStage | undefined;

    if (input.stage !== undefined) {
      const stageBoard = resolvedBoard ?? this.boardAliases.resolve(boardId);
      const wanted: SemanticStage[] =
        input.stage === "active" ? ["todo", "in_progress"] : [input.stage];
      const matching = this.boardAliases
        .availableStages(stageBoard)
        .filter((item) => wanted.includes(item.stage));
      if (matching.length === 0) {
        const requirement =
          input.stage === "active"
            ? 'has neither "todo" nor "in_progress" configured ("active" needs at least one of them)'
            : `has no stage "${input.stage}" configured`;
        throw new DomainError(
          "VALIDATION",
          `${this.boardAliases.boardLabel(stageBoard)} ${requirement}. Available stages: ${this.boardAliases.describeStages(stageBoard)}. Configure stages in WEEEK_BOARD_ALIASES.`,
        );
      }
      const stageColumnIds = new Set(matching.map((item) => item.columnId));
      columns = allColumns.filter((column) => stageColumnIds.has(column.id));
      stageLabel = input.stage;
    }

    const limit = input.perColumn ?? 20;
    const [users, tags] = await Promise.all([
      this.names.resolveUsers([]),
      this.names.resolveTags([]),
    ]);

    const sections: string[] = [
      `# Board #${board.id}: ${board.name}${stageLabel ? ` — stage ${stageLabel}` : ""}`,
      "",
    ];
    const structuredColumns: Array<Record<string, unknown>> = [];

    for (const col of columns) {
      const page = await this.tasks.find({
        projectId,
        boardId: board.id,
        boardColumnId: col.id,
        completed: input.includeCompleted ? undefined : false,
        perPage: limit,
        offset: 0,
      });
      const moreUsers = await this.names.resolveUsers(
        page.items.flatMap((t) => [...t.assignees, t.authorId]),
      );
      Object.assign(users, moreUsers);
      const moreTags = await this.names.resolveTags(page.items.flatMap((t) => t.tags));
      Object.assign(tags, moreTags);

      sections.push(`## ${col.name} (#${col.id}) — ${page.items.length}${page.hasMore ? "+" : ""}`);
      if (page.items.length === 0) sections.push("_empty_");
      else for (const t of page.items) sections.push(presentTaskCompact(t, { users, tags }));
      sections.push("");

      structuredColumns.push({
        id: col.id,
        name: col.name,
        hasMore: page.hasMore,
        tasks: page.items.map((t) => ({
          id: t.id,
          title: t.title,
          isCompleted: t.isCompleted,
          priority: t.priority,
          dueDate: t.dueDate,
        })),
      });
    }

    return {
      markdown: sections.join("\n"),
      structured: {
        board,
        ...(stageLabel !== undefined ? { stage: stageLabel } : {}),
        columns: structuredColumns,
      },
    };
  }
}
