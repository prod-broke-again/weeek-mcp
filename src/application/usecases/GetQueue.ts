import { DomainError } from "../../domain/shared/errors.js";
import type { Task, TaskPage } from "../../domain/task/entities.js";
import type { TaskRepository } from "../../domain/ports/TaskRepository.js";
import type { Config, QueueStage, SemanticStage } from "../../infrastructure/config/Config.js";
import { assertProjectAllowed } from "../../infrastructure/config/Config.js";
import type { NameResolver } from "../enrichment/NameResolver.js";
import type { BoardAliasResolver, ResolvedBoard } from "../aliases/BoardAliasResolver.js";

const PRIORITY: Record<number, string> = {
  0: "low",
  1: "medium",
  2: "high",
  3: "hold",
};

const ACTIVE_STAGES: SemanticStage[] = ["todo", "in_progress"];
const TASKS_PER_COLUMN = 100;

export interface GetQueueInput {
  board?: string | number;
  stage?: QueueStage;
  completed?: boolean;
}

interface QueueTarget {
  board: ResolvedBoard;
  stage: SemanticStage;
  columnId: number;
}

/**
 * One-call queue lookup: resolves board aliases and semantic stages, then
 * queries only the target columns in parallel.
 */
export class GetQueue {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly config: Config,
    private readonly names: NameResolver,
    private readonly boardAliases: BoardAliasResolver,
  ) {}

  async execute(input: GetQueueInput) {
    const stage = input.stage ?? "todo";
    const completed = input.completed ?? false;
    const selector = input.board ?? "all";

    const targets = this.resolveTargets(selector, stage);
    const pages = await Promise.all(
      targets.map(async (target) => ({
        target,
        page: await this.tasks.find({
          ...(target.board.projectId !== undefined ? { projectId: target.board.projectId } : {}),
          boardId: target.board.boardId,
          boardColumnId: target.columnId,
          completed,
          perPage: TASKS_PER_COLUMN,
          offset: 0,
        }),
      })),
    );

    const [users, tags] = await Promise.all([
      this.names.resolveUsers(pages.flatMap((p) => p.page.items.flatMap((t) => t.assignees))),
      this.names.resolveTags(pages.flatMap((p) => p.page.items.flatMap((t) => t.tags))),
    ]);

    const rows = pages.flatMap(({ target, page }) =>
      page.items.map((task) => ({ task, target })),
    );
    const tasks = rows.map(({ task, target }) => ({
      id: task.id,
      title: task.title,
      board: this.boardName(target.board),
      stage: target.stage,
      priority: this.priorityName(task),
      tags: task.tags.map((id) => tags[id] ?? String(id)),
      assignees: task.assignees.map((id) => users[id] ?? id),
    }));
    const boardsQueried = new Set(targets.map((t) => t.board.boardId)).size;

    return {
      markdown: this.markdown(stage, completed, pages, users, tags),
      structured: {
        stage,
        completed,
        boardsQueried,
        count: tasks.length,
        tasks,
      },
    };
  }

  private resolveTargets(selector: string | number, stage: QueueStage): QueueTarget[] {
    if (typeof selector === "string" && selector.trim().toLowerCase() === "all") {
      const configured = this.boardAliases.list();
      if (configured.length === 0) {
        throw new DomainError(
          "VALIDATION",
          "No board aliases configured. Set WEEEK_BOARD_ALIASES (or WEEEK_BOARD_ALIASES_FILE) to use board=all.",
        );
      }
      const targets: QueueTarget[] = [];
      for (const board of configured) {
        if (!this.isReadable(board)) continue;
        // Boards without the requested stage are silently skipped in `all` mode.
        targets.push(...this.boardTargets(board, stage));
      }
      return targets;
    }

    const board = this.boardAliases.resolve(selector);
    this.assertBoardReadable(board);
    const targets = this.boardTargets(board, stage);
    if (targets.length === 0) {
      throw new DomainError("VALIDATION", this.missingStageMessage(board, stage));
    }
    return targets;
  }

  private boardTargets(board: ResolvedBoard, stage: QueueStage): QueueTarget[] {
    const wanted: SemanticStage[] = stage === "active" ? ACTIVE_STAGES : [stage];
    const targets: QueueTarget[] = [];
    for (const name of wanted) {
      const columnId = board.stages[name];
      if (columnId !== undefined) targets.push({ board, stage: name, columnId });
    }
    return targets;
  }

  private missingStageMessage(board: ResolvedBoard, stage: QueueStage): string {
    const requirement =
      stage === "active"
        ? 'has neither "todo" nor "in_progress" configured ("active" needs at least one of them)'
        : `has no stage "${stage}" configured`;
    return `${this.boardAliases.boardLabel(board)} ${requirement}. Available stages: ${this.boardAliases.describeStages(board)}. Configure stages in WEEEK_BOARD_ALIASES.`;
  }

  private isReadable(board: ResolvedBoard): boolean {
    if (this.config.readOnlyProjects.length === 0) return true;
    return board.projectId !== undefined && this.config.readOnlyProjects.includes(board.projectId);
  }

  private assertBoardReadable(board: ResolvedBoard): void {
    if (board.projectId === undefined) {
      if (this.config.readOnlyProjects.length > 0) {
        throw new DomainError(
          "VALIDATION",
          `${this.boardAliases.boardLabel(board)} has no projectId, so it cannot be checked against WEEEK_READ_ONLY_PROJECTS.`,
        );
      }
      return;
    }
    assertProjectAllowed(this.config, board.projectId);
  }

  private boardName(board: ResolvedBoard): string {
    return board.alias ?? board.name ?? `#${board.boardId}`;
  }

  private priorityName(task: Task): string | null {
    if (task.priority === null) return null;
    return PRIORITY[task.priority] ?? String(task.priority);
  }

  private markdown(
    stage: QueueStage,
    completed: boolean,
    pages: Array<{ target: QueueTarget; page: TaskPage }>,
    users: Record<string, string>,
    tags: Record<number, string>,
  ): string {
    const lines: string[] = [
      `# Queue: ${stage} (${completed ? "completed" : "open"})`,
      `Boards queried: ${new Set(pages.map((p) => p.target.board.boardId)).size}`,
      "",
    ];
    if (pages.length === 0) {
      lines.push("_No configured boards have this stage for the current read whitelist._");
      return lines.join("\n");
    }
    for (const { target, page } of pages) {
      lines.push(
        `## ${this.boardName(target.board)} — ${target.stage} (#${target.columnId}) — ${page.items.length}${page.hasMore ? "+" : ""}`,
      );
      if (page.items.length === 0) lines.push("_empty_");
      else for (const task of page.items) lines.push(this.taskLine(task, users, tags));
      lines.push("");
    }
    return lines.join("\n").trimEnd();
  }

  private taskLine(
    task: Task,
    users: Record<string, string>,
    tags: Record<number, string>,
  ): string {
    const assignees = task.assignees.map((id) => users[id] ?? id).join(", ") || "—";
    const tagNames = task.tags.map((id) => tags[id] ?? String(id)).join(", ") || "—";
    const priority = this.priorityName(task) ?? "—";
    return `- #${task.id} [${priority}] ${task.title} | assignees: ${assignees} | tags: ${tagNames}`;
  }
}
