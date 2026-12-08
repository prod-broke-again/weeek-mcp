import { DomainError } from "../../domain/shared/errors.js";
import type { DirectoryRepository } from "../../domain/ports/DirectoryRepository.js";
import type { TaskRepository } from "../../domain/ports/TaskRepository.js";
import type { UpdateTaskInput } from "../../domain/task/write.js";
import type { Config } from "../../infrastructure/config/Config.js";
import {
  assertDateModes,
  assertTaskWritable,
  formatTaskWriteResult,
} from "./writeHelpers.js";

export interface UpdateTaskUseCaseInput extends UpdateTaskInput {
  taskId: number;
}

export class UpdateTask {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly directory: DirectoryRepository,
    private readonly config: Config,
  ) {}

  async execute(input: UpdateTaskUseCaseInput) {
    assertDateModes(input);
    const { taskId, ...changes } = input;
    if (Object.keys(changes).length === 0) {
      throw new DomainError("VALIDATION", "At least one task field must be provided.");
    }
    const existing = await this.tasks.byId(taskId);
    assertTaskWritable(this.config, existing);

    const updated = await this.tasks.update(taskId, changes);
    return formatTaskWriteResult("updated", updated, this.directory);
  }
}
