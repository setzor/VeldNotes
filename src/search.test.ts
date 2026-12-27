// @vitest-environment happy-dom
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  searchEntries: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(async () => ({})),
  isTauri: () => false,
  convertFileSrc: (path: string) => path,
}));

vi.mock("./api", () => ({
  searchEntries: mocks.searchEntries,
}));

import { installSearch, openSearch, closeSearch, isSearchOpen } from "./search";

const onResultClick = vi.fn();

beforeAll(() => {
  installSearch({
    getNotebookId: () => "default",
    onResultClick,
  });
});

beforeEach(() => {
  mocks.searchEntries.mockReset();
  onResultClick.mockReset();
  closeSearch();
});

function typeQuery(q: string): void {
  const input = document.querySelector<HTMLInputElement>("#search-input")!;
  input.value = q;
  input.dispatchEvent(new Event("input"));
}

describe("search overlay", () => {
  it("opens and closes", () => {
    expect(isSearchOpen()).toBe(false);
    openSearch();
    expect(isSearchOpen()).toBe(true);
    closeSearch();
    expect(isSearchOpen()).toBe(false);
  });

  it("shows hint when query is empty", () => {
    openSearch();
    const hint = document.querySelector<HTMLElement>("#search-hint")!;
    expect(hint.hidden).toBe(false);
  });

  it("shows no results message for empty response", async () => {
    mocks.searchEntries.mockResolvedValue([]);
    openSearch();
    typeQuery("nonexistent");
    await vi.waitFor(() => {
      const status = document.querySelector(".search-status");
      expect(status?.textContent).toContain("No notes found");
    });
  });

  it("renders matching results with date and snippet", async () => {
    mocks.searchEntries.mockResolvedValue([
      { date: "2024-01-05", snippet: "hello world today" },
      { date: "2024-01-06", snippet: "another world entry" },
    ]);
    openSearch();
    typeQuery("world");
    await vi.waitFor(() => {
      const results = document.querySelectorAll(".search-result");
      expect(results.length).toBe(2);
    });
    const count = document.querySelector(".search-count");
    expect(count?.textContent).toBe("2 notes found");
  });

  it("highlights the matched term in snippets", async () => {
    mocks.searchEntries.mockResolvedValue([
      { date: "2024-01-05", snippet: "hello world today" },
    ]);
    openSearch();
    typeQuery("world");
    await vi.waitFor(() => {
      const mark = document.querySelector(".search-result-snippet mark");
      expect(mark?.textContent).toBe("world");
    });
  });

  it("calls onResultClick when a result is clicked", async () => {
    mocks.searchEntries.mockResolvedValue([
      { date: "2024-01-05", snippet: "hello world" },
    ]);
    openSearch();
    typeQuery("hello");
    await vi.waitFor(() => {
      const btn = document.querySelector<HTMLButtonElement>(".search-result");
      expect(btn).not.toBeNull();
    });
    const btn = document.querySelector<HTMLButtonElement>(".search-result")!;
    btn.click();
    expect(onResultClick).toHaveBeenCalledWith("2024-01-05");
    expect(isSearchOpen()).toBe(false);
  });

  it("shows error status on search failure", async () => {
    mocks.searchEntries.mockRejectedValue(new Error("boom"));
    openSearch();
    typeQuery("test");
    await vi.waitFor(() => {
      const status = document.querySelector(".search-error");
      expect(status?.textContent).toBe("Search failed");
    });
  });

  it("debounces rapid input", async () => {
    mocks.searchEntries.mockResolvedValue([]);
    openSearch();
    typeQuery("a");
    typeQuery("ab");
    typeQuery("abc");
    // Only the final query should trigger a search after the debounce.
    await vi.waitFor(
      () => {
        expect(mocks.searchEntries).toHaveBeenCalledTimes(1);
      },
      { timeout: 500 },
    );
    expect(mocks.searchEntries).toHaveBeenCalledWith("default", "abc");
  });
});
