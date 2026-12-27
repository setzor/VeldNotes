// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

describe("cover dot picker", () => {
  it("selects the cover it was given", async () => {
    const { renderCoverChoices } = await import("./shelf");
    const host = document.createElement("div");
    const returned = renderCoverChoices(host, { selected: "dusk" });
    const active = Array.from(host.querySelectorAll<HTMLElement>(".cover-dot")).filter((d) =>
      d.classList.contains("active"),
    );
    expect(returned).toBe("dusk");
    expect(active.map((d) => d.title)).toEqual(["Dusk"]);
  });

  it("reports a click to the caller so its value cannot go stale", async () => {
    const { renderCoverChoices } = await import("./shelf");
    const host = document.createElement("div");
    const onChange = vi.fn();
    const atRender = renderCoverChoices(host, { selected: "kraft", onChange });

    const dots = Array.from(host.querySelectorAll<HTMLElement>(".cover-dot"));
    const ember = dots.find((d) => d.title === "Ember")!;
    ember.click();

    expect(onChange).toHaveBeenCalledWith("ember");
    const active = dots.filter((d) => d.classList.contains("active"));
    expect(active.map((d) => d.title)).toEqual(["Ember"]);
    expect(atRender).toBe("kraft");
  });

  it("falls back to the default cover for an unknown stored value", async () => {
    const { coverColors, DEFAULT_COVER, renderCoverChoices } = await import(
      "./shelf"
    );
    const host = document.createElement("div");
    const returned = renderCoverChoices(host, { selected: "purple" });
    const active = Array.from(host.querySelectorAll<HTMLElement>(".cover-dot")).filter(
      (d) => d.classList.contains("active"),
    );
    expect(returned).toBe(DEFAULT_COVER);
    expect(active.map((d) => d.title)).toEqual(["Kraft"]);
    expect(coverColors("purple")).toEqual(coverColors(DEFAULT_COVER));
  });
});
