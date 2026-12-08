import type { TaskRepository } from "../../domain/ports/TaskRepository.js";
import type { Config } from "../../infrastructure/config/Config.js";
import { assertTaskWritable } from "./writeHelpers.js";

export class DeleteComment {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly config: Config,
  ) {}

  async execute(input: { taskId: number; commentId: number }) {
    const task = await this.tasks.byId(input.taskId);
    assertTaskWritable(this.config, task);
    await this.tasks.deleteComment(task.id, input.commentId);
    return {
      markdown: `Comment #${input.commentId} on Weeek task #${task.id} deleted.`,
      structured: {
        operation: "delete_comment",
        taskId: task.id,
        commentId: input.commentId,
        status: "deleted",
      },
    };
  }
}
