import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadConfig } from "./Config.js";
import { DomainError } from "../../domain/shared/errors.js";

const base = { WEEEK_API_TOKEN: "tok" };

describe("loadConfig board aliases", () => {
  it("parses inline JSON and lowercases alias keys", () => {
    const cfg = loadConfig({
      ...base,
      WEEEK_DEFAULT_PROJECT_ID: "4",
      WEEEK_BOARD_ALIASES: JSON.stringify({
        Site: {
          boardId: 101,
          name: "Site board",
          stages: { todo: 201, in_progress: 202, review: 203, done: 204 },
        },
      }),
    });

    expect(cfg.boardAliases).toEqual({
      site: {
        boardId: 101,
        name: "Site board",
        stages: { todo: 201, in_progress: 202, review: 203, done: 204 },
      },
    });
  });

  it("parses aliases from a file when inline is empty", () => {
    const dir = mkdtempSync(join(tmpdir(), "weeek-board-aliases-"));
    try {
      const file = join(dir, "aliases.json");
      writeFileSync(
        file,
        JSON.stringify({
          ecd: { boardId: 5, projectId: 7, stages: { review: 9 } },
        }),
      );

      const cfg = loadConfig({ ...base, WEEEK_BOARD_ALIASES_FILE: file });
      expect(cfg.boardAliases).toEqual({
        ecd: { boardId: 5, projectId: 7, stages: { review: 9 } },
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("prefers inline JSON over the file", () => {
    const dir = mkdtempSync(join(tmpdir(), "weeek-board-aliases-"));
    try {
      const file = join(dir, "aliases.json");
      writeFileSync(file, JSON.stringify({ fromFile: { boardId: 5, stages: {} } }));

      const cfg = loadConfig({
        ...base,
        WEEEK_BOARD_ALIASES_FILE: file,
        WEEEK_BOARD_ALIASES: JSON.stringify({ fromEnv: { boardId: 6, stages: {} } }),
      });

      expect(Object.keys(cfg.boardAliases ?? {})).toEqual(["fromenv"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("treats missing aliases as empty", () => {
    expect(loadConfig(base).boardAliases).toEqual({});
  });

  it("rejects malformed JSON with a CONFIG DomainError", () => {
    try {
      loadConfig({ ...base, WEEEK_BOARD_ALIASES: "{oops" });
      throw new Error("expected loadConfig to throw");
    } catch (err) {
      expect(err).toBeInstanceOf(DomainError);
      expect((err as DomainError).code).toBe("CONFIG");
      expect((err as Error).message).toMatch(/Invalid JSON in WEEEK_BOARD_ALIASES/);
    }
  });

  it("rejects schema violations with a clear message", () => {
    expect(() =>
      loadConfig({
        ...base,
        WEEEK_BOARD_ALIASES: JSON.stringify({ site: { boardId: 1, stages: { todo: "x" } } }),
      }),
    ).toThrow(/Invalid board aliases in WEEEK_BOARD_ALIASES/);

    expect(() =>
      loadConfig({
        ...base,
        WEEEK_BOARD_ALIASES: JSON.stringify({ site: { boardId: 1, stages: { blocked: 2 } } }),
      }),
    ).toThrow(/Invalid board aliases in WEEEK_BOARD_ALIASES/);

    expect(() =>
      loadConfig({ ...base, WEEEK_BOARD_ALIASES: JSON.stringify({ site: { stages: {} } }) }),
    ).toThrow(/Invalid board aliases in WEEEK_BOARD_ALIASES/);
  });

  it("reports unreadable alias files", () => {
    expect(() =>
      loadConfig({ ...base, WEEEK_BOARD_ALIASES_FILE: join(tmpdir(), "definitely-missing.json") }),
    ).toThrow(/Cannot read WEEEK_BOARD_ALIASES_FILE/);
  });
});
