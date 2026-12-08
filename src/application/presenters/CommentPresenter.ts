import type { TaskComment, TaskCommentsPage } from "../../domain/task/Comment.js";
import { wrapUntrusted } from "./untrusted.js";

export function presentComments(
  page: TaskCommentsPage,
  users: Record<string, string> = {},
): string {
  if (page.comments.length === 0) {
    return `No comments on task #${page.taskId}.`;
  }

  const blocks = page.comments.map((c) => presentOneComment(c, users));
  const rangeLabel = page.offset > 0
    ? `${page.offset + 1}–${page.offset + page.comments.length}${page.hasMore ? "+" : ""}`
    : `${page.comments.length}${page.hasMore ? "+" : ""}`;

  const lines = [
    `# Comments on task #${page.taskId} (${rangeLabel})`,
    "",
    ...blocks,
  ];
  if (page.hasMore) {
    lines.push(
      `_More comments available. Call \`weeek_get_task_comments\` with \`offset: ${page.offset + page.comments.length}\` and \`limit: ${page.limit}\`._`,
    );
  }
  return lines.join("\n");
}

export function presentOneComment(
  c: TaskComment,
  users: Record<string, string> = {},
): string {
  const authorName = users[c.authorId] ?? (c.authorId || "unknown");
  const when = c.createdAt || "—";
  const edited = c.updatedAt && c.createdAt && c.updatedAt !== c.createdAt ? " (edited)" : "";
  const reply = c.parentId !== null ? ` · reply to #${c.parentId}` : "";
  const lines = [
    `### #${c.id} — ${authorName}${reply} · ${when}${edited}`,
  ];
  if (c.markdown) {
    lines.push(wrapUntrusted(`comment-${c.id}`, c.markdown));
  }
  lines.push("");
  return lines.join("\n");
}

export function commentsToStructured(
  page: TaskCommentsPage,
  users: Record<string, string> = {},
): Record<string, unknown> {
  return {
    taskId: page.taskId,
    count: page.comments.length,
    hasMore: page.hasMore,
    limit: page.limit,
    offset: page.offset,
    comments: page.comments.map((c) => ({
      id: c.id,
      parentId: c.parentId,
      authorId: c.authorId,
      authorName: users[c.authorId] ?? (c.authorId || "unknown"),
      markdown: c.markdown,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    })),
  };
}
