import { describe, expect, it, vi } from "vitest";
import { GetQueue } from "./GetQueue.js";
import { BoardAliasResolver } from "../aliases/BoardAliasResolver.js";
import type { Task, TaskFilter } from "../../domain/task/entities.js";
import type { TaskRepository } from "../../domain/ports/TaskRepository.js";
import type { NameResolver } from "../enrichment/NameResolver.js";
import type { Config } from "../../infrastructure/config/Config.js";

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 1,
    parentId: null,
    title: "Task",
    description: "secret description",
    type: "action",
    priority: null,
    isCompleted: false,
    isDeleted: false,
    isPrivate: false,
    authorId: "u-author",
    assignees: [],
    subscribers: [],
    tags: [],
    subTaskIds: [],
    locations: [{ projectId: 1, boardId: 10, boardColumnId: 101 }],
    startDate: null,
    dueDate: null,
    startDateTime: null,
    dueDateTime: null,
    createdAt: "",
    updatedAt: "",
    completedAt: null,
    durationMinutes: null,
    overdue: 0,
    attachments: [],
    timeEntries: [],
    customFields: [],
    ...overrides,
  } as Task;
}

function baseConfig(overrides: Partial<Config> = {}): Config {
  return {
    defaultProjectId: 1,
    readOnlyProjects: [],
    writeProjects: [],
    boardAliases: {
      site: {
        boardId: 10,
        name: "Site board",
        projectId: 1,
        stages: { todo: 101, in_progress: 102, done: 104 },
      },
      ecd: {
        boardId: 20,
        projectId: 2,
        stages: { todo: 201, review: 203 },
      },
    },
    ...overrides,
  } as unknown as Config;
}

function tasksRepo(byColumn: Record<number, Task[]>) {
  const find = vi.fn(async (filter: TaskFilter) => ({
    items: byColumn[filter.boardColumnId ?? -1] ?? [],
    hasMore: false,
    offset: 0,
    perPage: filter.perPage ?? 50,
  }));
  return { repo: { find } as unknown as TaskRepository, find };
}

const names = {
  resolveUsers: vi.fn(async (ids: string[]) =>
    Object.fromEntries(ids.map((id) => [id, `user:${id}`])),
  ),
  resolveTags: vi.fn(async (ids: number[]) =>
    Object.fromEntries(ids.map((id) => [id, `tag:${id}`])),
  ),
} as unknown as NameResolver;

describe("GetQueue", () => {
  it("queries only the requested stage columns across all configured boards", async () => {
    const { repo, find } = tasksRepo({
      101: [
        makeTask({
          id: 7,
          title: "Site todo",
          priority: 2,
          tags: [5],
          assignees: ["u-1"],
        }),
      ],
      201: [makeTask({ id: 8, title: "ECD todo", locations: [{ projectId: 2, boardId: 20, boardColumnId: 201 }] })],
    });
    const queue = new GetQueue(repo, baseConfig(), names, new BoardAliasResolver(baseConfig()));

    const result = await queue.execute({});

    expect(find).toHaveBeenCalledTimes(2);
    expect(find.mock.calls.map(([filter]) => filter.boardColumnId)).toEqual([101, 201]);
    expect(result.structured).toEqual({
      stage: "todo",
      completed: false,
      boardsQueried: 2,
      count: 2,
      tasks: [
        {
          id: 7,
          title: "Site todo",
          board: "site",
          stage: "todo",
          priority: "high",
          tags: ["tag:5"],
          assignees: ["user:u-1"],
        },
        {
          id: 8,
          title: "ECD todo",
          board: "ecd",
          stage: "todo",
          priority: null,
          tags: [],
          assignees: [],
        },
      ],
    });
    expect(result.markdown).not.toContain("secret description");
  });

  it("expands active into todo + in_progress and skips boards where neither exists", async () => {
    const { repo, find } = tasksRepo({ 101: [makeTask({ id: 1 })], 102: [] });
    const queue = new GetQueue(repo, baseConfig(), names, new BoardAliasResolver(baseConfig()));

    const result = await queue.execute({ stage: "active" });

    // site has both; ecd has todo, so it contributes its todo column only.
    expect(find.mock.calls.map(([filter]) => filter.boardColumnId)).toEqual([101, 102, 201]);
    expect(result.structured.stage).toBe("active");
    expect(result.structured.boardsQueried).toBe(2);
    expect(result.structured.tasks[0]?.stage).toBe("todo");
  });

  it("resolves a numeric board id to its configured alias", async () => {
    const { repo, find } = tasksRepo({ 203: [makeTask({ id: 3 })] });
    const queue = new GetQueue(repo, baseConfig(), names, new BoardAliasResolver(baseConfig()));

    const result = await queue.execute({ board: 20, stage: "review" });

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: 2, boardId: 20, boardColumnId: 203 }),
    );
    expect(result.structured.tasks[0]?.board).toBe("ecd");
    expect(result.structured.tasks[0]?.stage).toBe("review");
  });

  it("throws for a specific board without the requested stage and lists available stages", async () => {
    const { repo, find } = tasksRepo({});
    const queue = new GetQueue(repo, baseConfig(), names, new BoardAliasResolver(baseConfig()));

    await expect(queue.execute({ board: "site", stage: "review" })).rejects.toThrow(
      /Board alias "site" \(board #10\) has no stage "review" configured\. Available stages: todo \(#101\), in_progress \(#102\), done \(#104\)\./,
    );
    expect(find).not.toHaveBeenCalled();
  });

  it("throws when active has neither todo nor in_progress on a specific board", async () => {
    const { repo } = tasksRepo({});
    const queue = new GetQueue(repo, baseConfig(), names, new BoardAliasResolver(baseConfig()));

    await expect(queue.execute({ board: "ecd", stage: "done" })).rejects.toThrow(
      /Available stages: todo \(#201\), review \(#203\)/,
    );
  });

  it("throws for unknown aliases when aliases are configured", async () => {
    const { repo } = tasksRepo({});
    const queue = new GetQueue(repo, baseConfig(), names, new BoardAliasResolver(baseConfig()));

    await expect(queue.execute({ board: "nope" })).rejects.toThrow(
      /Unknown board alias "nope"\. Configured board aliases: site, ecd\./,
    );
  });

  it("throws for board=all when no aliases are configured", async () => {
    const { repo } = tasksRepo({});
    const config = baseConfig({ boardAliases: undefined });
    const queue = new GetQueue(repo, config, names, new BoardAliasResolver(config));

    await expect(queue.execute({})).rejects.toThrow(/No board aliases configured/);
  });

  it("respects WEEEK_READ_ONLY_PROJECTS in all mode and for specific boards", async () => {
    const config = baseConfig({ readOnlyProjects: [1] });
    const { repo, find } = tasksRepo({ 101: [], 201: [] });
    const queue = new GetQueue(repo, config, names, new BoardAliasResolver(config));

    await queue.execute({});
    expect(find.mock.calls.map(([filter]) => filter.boardId)).toEqual([10]);

    await expect(queue.execute({ board: "ecd" })).rejects.toThrow(
      /outside WEEEK_READ_ONLY_PROJECTS/,
    );
  });

  it("forwards the completed flag to task queries", async () => {
    const { repo, find } = tasksRepo({ 101: [] });
    const queue = new GetQueue(repo, baseConfig(), names, new BoardAliasResolver(baseConfig()));

    await queue.execute({ board: "site", completed: true });

    expect(find).toHaveBeenCalledWith(expect.objectContaining({ completed: true }));
  });
});
