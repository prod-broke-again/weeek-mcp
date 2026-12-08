import type { TaskRepository } from "../../domain/ports/TaskRepository.js";
import type { NameResolver } from "../enrichment/NameResolver.js";
import { commentsToStructured, presentComments } from "../presenters/CommentPresenter.js";

export class GetTaskComments {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly names: NameResolver,
  ) {}

  async execute(input: { taskId: number; limit?: number; offset?: number }) {
    const page = await this.tasks.getComments(input.taskId, {
      limit: input.limit,
      offset: input.offset,
    });
    const users = await this.names.resolveUsers(page.comments.map((c) => c.authorId));
    return {
      markdown: presentComments(page, users),
      structured: commentsToStructured(page, users),
    };
  }
}
