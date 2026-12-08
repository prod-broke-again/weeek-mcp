import { describe, expect, it, vi } from "vitest";
import type { WeeekHttpClient } from "../WeeekHttpClient.js";
import { WeeekTaskRepository } from "./WeeekTaskRepository.js";

const taskDto = {
  id: 42,
  title: "Task",
  type: "action",
  priority: null,
  isCompleted: false,
  isDeleted: false,
  isPrivate: false,
  authorId: "u1",
  assignees: [],
  subscribers: [],
  tags: [],
  subTasks: [],
  locations: [],
  attachments: [],
  timeEntries: [],
  customFields: [],
};

const commentDto = {
  id: 99,
  parentId: null,
  authorId: "u1",
  markdown: "Hello **world**",
  createdAt: "2026-12-08T03:00:00Z",
  updatedAt: "2026-12-08T03:00:00Z",
};

describe("WeeekTaskRepository writes & comments", () => {
  it("uses the documented task mutation endpoints", async () => {
    const request = vi.fn(async (_path: string, options?: { envelopeKey?: string }) =>
      options?.envelopeKey ? taskDto : undefined,
    );
    const repository = new WeeekTaskRepository({ request } as unknown as WeeekHttpClient);

    await repository.create({
      title: "Task",
      locations: [{ projectId: 2, boardColumnId: 8 }],
    });
    await repository.update(42, { title: "Renamed" });
    await repository.setBoard(42, 3);
    await repository.setBoardColumn(42, 8);
    await repository.addLocation(42, { projectId: 2, boardColumnId: 8 });
    await repository.delete(42);

    expect(request).toHaveBeenNthCalledWith(
      1,
      "/tm/tasks",
      expect.objectContaining({ method: "POST", noRetry: true }),
    );
    expect(request).toHaveBeenNthCalledWith(
      2,
      "/tm/tasks/42",
      expect.objectContaining({ method: "PUT" }),
    );
    expect(request).toHaveBeenNthCalledWith(
      3,
      "/tm/tasks/42/board",
      expect.objectContaining({ method: "POST", body: { boardId: 3 } }),
    );
    expect(request).toHaveBeenNthCalledWith(
      4,
      "/tm/tasks/42/board-column",
      expect.objectContaining({ method: "POST", body: { boardColumnId: 8 } }),
    );
    expect(request).toHaveBeenNthCalledWith(
      5,
      "/tm/tasks/42/locations",
      expect.objectContaining({ method: "POST" }),
    );
    expect(request).toHaveBeenNthCalledWith(
      6,
      "/tm/tasks/42",
      expect.objectContaining({ method: "DELETE", noRetry: true }),
    );
  });

  it("uses the official Public API endpoints for task comments", async () => {
    const request = vi.fn(async (path: string, options?: { method?: string; envelopeKey?: string }) => {
      if (path === "/tm/tasks/42/comments" && (!options?.method || options.method === "GET")) {
        return { comments: [commentDto], hasMore: true };
      }
      if (path === "/tm/tasks/42/comments" && options?.method === "POST") {
        return commentDto;
      }
      return undefined;
    });
    const repository = new WeeekTaskRepository({ request } as unknown as WeeekHttpClient);

    const page = await repository.getComments(42, { limit: 20, offset: 10 });
    expect(request).toHaveBeenNthCalledWith(1, "/tm/tasks/42/comments", {
      query: { limit: 20, offset: 10 },
    });
    expect(page).toEqual({
      taskId: 42,
      hasMore: true,
      limit: 20,
      offset: 10,
      comments: [commentDto],
    });

    const created = await repository.createComment(42, { markdown: "Hello **world**" });
    expect(request).toHaveBeenNthCalledWith(
      2,
      "/tm/tasks/42/comments",
      expect.objectContaining({
        method: "POST",
        body: { markdown: "Hello **world**" },
        envelopeKey: "comment",
        noRetry: true,
      }),
    );
    expect(created).toEqual(commentDto);

    await repository.deleteComment(42, 99);
    expect(request).toHaveBeenNthCalledWith(
      3,
      "/tm/tasks/42/comments/99",
      expect.objectContaining({ method: "DELETE", noRetry: true }),
    );
  });
});
