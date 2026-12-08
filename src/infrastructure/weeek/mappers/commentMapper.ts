import type { TaskComment, TaskCommentsPage } from "../../../domain/task/Comment.js";

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export function mapTaskComment(dto: unknown): TaskComment {
  const r = asRecord(dto);
  return {
    id: Number(r.id),
    parentId: r.parentId === null || r.parentId === undefined ? null : Number(r.parentId),
    authorId: String(r.authorId ?? ""),
    markdown: typeof r.markdown === "string" ? r.markdown : "",
    createdAt: typeof r.createdAt === "string" ? r.createdAt : "",
    updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : "",
  };
}

export function mapTaskCommentsPage(
  taskId: number,
  envelope: unknown,
  limit: number,
  offset: number,
): TaskCommentsPage {
  const root = asRecord(envelope);
  const rawComments = Array.isArray(root.comments) ? root.comments : [];
  const comments = rawComments.map(mapTaskComment);
  const hasMore = Boolean(root.hasMore);

  return { taskId, comments, hasMore, limit, offset };
}
