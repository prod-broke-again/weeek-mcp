import type { TaskRepository } from "../../domain/ports/TaskRepository.js";
import type { NameResolver } from "../enrichment/NameResolver.js";
import { presentTaskDetail, taskToStructured } from "../presenters/TaskPresenter.js";
import { presentComments, commentsToStructured } from "../presenters/CommentPresenter.js";
import type { Logger } from "../../domain/ports/Logger.js";
import type { TaskCommentsPage } from "../../domain/task/Comment.js";

export class GetTask {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly names: NameResolver,
    private readonly logger: Logger,
  ) {}

  async execute(input: { taskId: number }) {
    const task = await this.tasks.byId(input.taskId);
    const projectIds = task.locations.map((l) => l.projectId);
    const boardIds = task.locations.map((l) => l.boardId).filter((id): id is number => id !== null);
    const columnIds = task.locations
      .map((l) => l.boardColumnId)
      .filter((id): id is number => id !== null);

    let commentsPage: TaskCommentsPage | null = null;
    let commentsError = false;
    try {
      commentsPage = await this.tasks.getComments(input.taskId);
    } catch (err) {
      commentsError = true;
      this.logger.warn("failed to enrich task with comments", { err: String(err) });
    }

    const commentAuthorIds = commentsPage ? commentsPage.comments.map((c) => c.authorId) : [];

    const [users, tags, projects] = await Promise.all([
      this.names.resolveUsers([
        ...task.assignees,
        ...task.subscribers,
        task.authorId,
        ...commentAuthorIds,
      ]),
      this.names.resolveTags(task.tags),
      this.names.resolveProjects(projectIds),
    ]);

    const boards: Record<number, string> = {};
    const columns: Record<number, string> = {};
    for (const loc of task.locations) {
      Object.assign(boards, await this.names.resolveBoards(loc.projectId, boardIds));
    }
    Object.assign(columns, await this.names.resolveColumns(boardIds, columnIds));

    const maps = { users, tags, projects, boards, columns };
    let markdown = presentTaskDetail(task, maps);
    const structured: Record<string, unknown> = taskToStructured(task, maps);

    if (commentsPage) {
      const commentsStructured = commentsToStructured(commentsPage, users);
      markdown += `\n\n${presentComments(commentsPage, users)}`;
      structured.comments = commentsStructured.comments;
      structured.commentsHasMore = commentsPage.hasMore;
    } else if (commentsError) {
      markdown += "\n\n_Comments failed to load. Try `weeek_get_task_comments`._";
      structured.comments = null;
    }

    return { markdown, structured };
  }
}
