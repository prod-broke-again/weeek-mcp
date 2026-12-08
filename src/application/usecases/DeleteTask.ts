import type { TaskRepository } from "../../domain/ports/TaskRepository.js";
import type { Config } from "../../infrastructure/config/Config.js";
import { assertTaskWritable } from "./writeHelpers.js";

export class DeleteTask {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly config: Config,
  ) {}

  async execute(input: { taskId: number }) {
    const task = await this.tasks.byId(input.taskId);
    assertTaskWritable(this.config, task);
    await this.tasks.delete(task.id);
    return {
      markdown: `Weeek task #${task.id} deleted: ${task.title}`,
      structured: {
        operation: "delete_task",
        taskId: task.id,
        status: "deleted",
      },
    };
  }
}
