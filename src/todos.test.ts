// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ invoke: vi.fn() }));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: mocks.invoke,
  isTauri: () => false,
  convertFileSrc: (path: string) => path,
}));

import { refreshTodos } from "./todos";

const commands = (): string[] =>
  mocks.invoke.mock.calls.map((call) => String(call[0]));

beforeEach(() => {
  mocks.invoke.mockReset();
  mocks.invoke.mockImplementation(async (cmd: string) => {
    if (cmd === "today_date") return "2026-12-26";
    if (cmd === "list_todos") return [];
    return null;
  });
});

describe("refreshTodos", () => {
  it("asks Rust for today when the caller does not know it", async () => {
    await refreshTodos();
    expect(commands()).toEqual(["today_date", "list_todos"]);
  });

  it("skips the today_date round trip when the date is supplied", async () => {
    await refreshTodos("2026-12-26");
    expect(commands()).toEqual(["list_todos"]);
  });
});
