// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import {
  attachSubtitleEditing,
  DEFAULT_SUBTITLE,
  loadSubtitleFor,
  saveSubtitleFor,
} from "./subtitle";

describe("subtitle persistence", () => {
  it("saves on input so edits survive closing the app while focused", () => {
    localStorage.clear();
    const el = document.createElement("div");
    el.contentEditable = "true";
    document.body.appendChild(el);
    attachSubtitleEditing(el, () => "default");

    el.textContent = "my cozy days";
    el.dispatchEvent(new Event("input"));

    expect(loadSubtitleFor("default")).toBe("my cozy days");
  });

  it("saves on blur as well", () => {
    localStorage.clear();
    const el = document.createElement("div");
    document.body.appendChild(el);
    attachSubtitleEditing(el, () => "default");

    el.textContent = "  evening notes  ";
    el.dispatchEvent(new FocusEvent("blur"));

    expect(loadSubtitleFor("default")).toBe("evening notes");
  });

  it("falls back to the default for unknown notebooks", () => {
    localStorage.clear();
    expect(loadSubtitleFor("nope")).toBe(DEFAULT_SUBTITLE);
    expect(loadSubtitleFor(undefined)).toBe(DEFAULT_SUBTITLE);
  });

  it("roundtrips a saved subtitle", () => {
    localStorage.clear();
    saveSubtitleFor("nb-1", "work log");
    expect(loadSubtitleFor("nb-1")).toBe("work log");
  });
});
