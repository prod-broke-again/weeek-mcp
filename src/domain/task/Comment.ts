import type { UserId } from "../shared/types.js";

export interface CommentImage {
  id: string;
  name: string;
  url: string;
  size: number | null;
}

export interface TaskComment {
  id: number;
  parentId: number | null;
  authorId: UserId;
  markdown: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaskCommentsFilter {
  limit?: number;
  offset?: number;
}

export interface TaskCommentsPage {
  taskId: number;
  comments: TaskComment[];
  hasMore: boolean;
  limit: number;
  offset: number;
}

export interface CreateCommentInput {
  markdown: string;
  parentId?: number | null;
}
