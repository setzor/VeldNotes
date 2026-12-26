import { describe, expect, it, beforeEach } from "vitest";
import {
  perfEnabled,
  record,
  report,
  reset,
  setPerfEnabled,
  startTimer,
  summary,
  time,
} from "./perf";

beforeEach(() => {
  setPerfEnabled(false);
  reset();
});

describe("perf gating", () => {
  it("records nothing while disabled", () => {
    record("boot", 5);
    expect(summary()).toEqual([]);
    expect(perfEnabled()).toBe(false);
  });

  it("records samples once enabled", () => {
    setPerfEnabled(true);
    record("boot", 5);
    expect(perfEnabled()).toBe(true);
    expect(summary()).toEqual([
      { label: "boot", n: 1, min: 5, median: 5, p90: 5, max: 5 },
    ]);
  });

  it("startTimer reports a duration and only once", () => {
    setPerfEnabled(true);
    const end = startTimer("edit.serialize");
    end();
    end();
    const rows = summary();
    expect(rows).toHaveLength(1);
    expect(rows[0].label).toBe("edit.serialize");
    expect(rows[0].n).toBe(1);
  });

  it("time() records even when the callback throws", async () => {
    setPerfEnabled(true);
    await expect(
      time("date.get", () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(summary().map((r) => r.label)).toEqual(["date.get"]);
  });
});

describe("perf aggregation", () => {
  it("summarises count, spread and percentiles per label", () => {
    setPerfEnabled(true);
    for (const ms of [1, 2, 3, 4, 10]) {
      record("save.write", ms);
    }
    record("boot.total", 100);
    const rows = summary();
    expect(rows[0].label).toBe("boot.total");
    const write = rows[1];
    expect(write).toEqual({
      label: "save.write",
      n: 5,
      min: 1,
      median: 3,
      p90: 10,
      max: 10,
    });
  });

  it("reset() drops collected samples", () => {
    setPerfEnabled(true);
    record("boot", 5);
    reset();
    expect(summary()).toEqual([]);
  });

  it("report() is safe with no samples", () => {
    setPerfEnabled(true);
    expect(report()).toEqual([]);
  });
});
