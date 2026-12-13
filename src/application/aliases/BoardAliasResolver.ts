import { DomainError } from "../../domain/shared/errors.js";
import type { BoardAlias, Config, SemanticStage } from "../../infrastructure/config/Config.js";
import { SemanticStageSchema } from "../../infrastructure/config/Config.js";

export type BoardSelector = string | number;

export interface ResolvedBoard {
  boardId: number;
  /** Configured alias key, when the board came from WEEEK_BOARD_ALIASES. */
  alias?: string;
  name?: string;
  /** Entry projectId, falling back to WEEEK_DEFAULT_PROJECT_ID. */
  projectId?: number;
  stages: Partial<Record<SemanticStage, number>>;
}

/**
 * Resolves board aliases / numeric board ids and their semantic stages.
 * Pure config lookup: no Weeek API calls.
 */
export class BoardAliasResolver {
  constructor(private readonly config: Config) {}

  private get aliases(): Record<string, BoardAlias> {
    return this.config.boardAliases ?? {};
  }

  /** All configured aliases, in configuration order. */
  list(): ResolvedBoard[] {
    return Object.entries(this.aliases).map(([alias, entry]) => this.toResolved(alias, entry));
  }

  /** Configured aliases whose resolved project matches `projectId`. */
  listForProject(projectId: number): ResolvedBoard[] {
    return this.list().filter((board) => board.projectId === projectId);
  }

  /** Resolve an alias, a numeric id (number or numeric string), or a configured board id. */
  resolve(selector: BoardSelector): ResolvedBoard {
    if (typeof selector === "number") return this.resolveNumeric(selector);

    const raw = selector.trim();
    if (/^\d+$/.test(raw)) {
      const boardId = Number(raw);
      if (Number.isInteger(boardId) && boardId > 0) return this.resolveNumeric(boardId);
    }

    const key = raw.toLowerCase();
    const entry = this.aliases[key];
    if (!entry) {
      const known = Object.keys(this.aliases);
      const hint = known.length
        ? `Configured board aliases: ${known.join(", ")}.`
        : "No board aliases configured — set WEEEK_BOARD_ALIASES (or WEEEK_BOARD_ALIASES_FILE).";
      throw new DomainError("VALIDATION", `Unknown board alias "${selector}". ${hint}`);
    }
    return this.toResolved(key, entry);
  }

  requireStage(board: ResolvedBoard, stage: SemanticStage): number {
    const columnId = board.stages[stage];
    if (columnId !== undefined) return columnId;
    throw new DomainError("VALIDATION", this.stageErrorMessage(board, stage));
  }

  /** Configured stages for a board, omitting unset ones. */
  availableStages(board: ResolvedBoard): Array<{ stage: SemanticStage; columnId: number }> {
    const out: Array<{ stage: SemanticStage; columnId: number }> = [];
    for (const stage of SemanticStageSchema.options) {
      const columnId = board.stages[stage];
      if (columnId !== undefined) out.push({ stage, columnId });
    }
    return out;
  }

  boardLabel(board: ResolvedBoard): string {
    return board.alias
      ? `Board alias "${board.alias}" (board #${board.boardId})`
      : `Board #${board.boardId}`;
  }

  describeStages(board: ResolvedBoard): string {
    const stages = this.availableStages(board);
    return stages.length
      ? stages.map((s) => `${s.stage} (#${s.columnId})`).join(", ")
      : "(none)";
  }

  /** Compact one-line description for weeek_context. */
  describe(board: ResolvedBoard): string {
    const name = board.name ? ` "${board.name}"` : "";
    const project = board.projectId !== undefined ? ` (project #${board.projectId})` : "";
    return `\`${board.alias ?? board.boardId}\` → board #${board.boardId}${name}${project}, stages: ${this.describeStages(board)}`;
  }

  stageErrorMessage(board: ResolvedBoard, stage: SemanticStage): string {
    return `${this.boardLabel(board)} has no stage "${stage}" configured. Available stages: ${this.describeStages(board)}. Configure stages in WEEEK_BOARD_ALIASES.`;
  }

  private resolveNumeric(boardId: number): ResolvedBoard {
    for (const [alias, entry] of Object.entries(this.aliases)) {
      if (entry.boardId === boardId) return this.toResolved(alias, entry);
    }
    return { boardId, projectId: this.config.defaultProjectId, stages: {} };
  }

  private toResolved(alias: string, entry: BoardAlias): ResolvedBoard {
    return {
      boardId: entry.boardId,
      alias,
      name: entry.name,
      projectId: entry.projectId ?? this.config.defaultProjectId,
      stages: entry.stages,
    };
  }
}
