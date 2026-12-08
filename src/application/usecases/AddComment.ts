import type { TaskRepository } from "../../domain/ports/TaskRepository.js";
import type { NameResolver } from "../enrichment/NameResolver.js";
import type { Config } from "../../infrastructure/config/Config.js";
import { assertTaskWritable } from "./writeHelpers.js";

export interface AddCommentInput {
  taskId: number;
  markdown: string;
  parentId?: number | null;
}

export class AddComment {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly names: NameResolver,
    private readonly config: Config,
  ) {}

  async execute(input: AddCommentInput) {
    const task = await this.tasks.byId(input.taskId);
    assertTaskWritable(this.config, task);

    const comment = await this.tasks.createComment(task.id, {
      markdown: input.markdown,
      ...(input.parentId !== undefined ? { parentId: input.parentId } : {}),
    });
    const users = await this.names.resolveUsers([comment.authorId]);
    const authorName = users[comment.authorId] ?? (comment.authorId || "unknown");

    return {
      markdown: [
        `Comment #${comment.id} added to Weeek task #${task.id} (${task.title})`,
        `- Author: ${authorName}`,
        ...(comment.parentId !== null ? [`- Reply to: #${comment.parentId}`] : []),
        `- Created: ${comment.createdAt || "—"}`,
      ].join("\n"),
      structured: {
        operation: "add_comment",
        taskId: task.id,
        status: "created",
        comment: {
          id: comment.id,
          parentId: comment.parentId,
          authorId: comment.authorId,
          authorName,
          markdown: comment.markdown,
          createdAt: comment.createdAt,
          updatedAt: comment.updatedAt,
        },
      },
    };
  }
}
