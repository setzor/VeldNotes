const FLAG_KEY = "veldnotes.perf";
const MAX_SAMPLES = 4000;
const DEV_PORT = "1420";

export interface PerfSample {
  label: string;
  ms: number;
  at: number;
}

export interface PerfSummary {
  label: string;
  n: number;
  min: number;
  median: number;
  p90: number;
  max: number;
}

let enabled = false;
let samples: PerfSample[] = [];

const NOOP = (): void => undefined;

function round(ms: number): number {
  return Math.round(ms * 100) / 100;
}

function storedFlag(): boolean {
  try {
    return localStorage.getItem(FLAG_KEY) === "1";
  } catch {
    return false;
  }
}

function detect(): boolean {
  if (new URLSearchParams(location.search).get("perf") === "1") return true;
  if (storedFlag()) return true;
  return (
    (location.hostname === "localhost" || location.hostname === "127.0.0.1") &&
    location.port === DEV_PORT
  );
}

export function setPerfEnabled(on: boolean): void {
  enabled = on;
}

export function perfEnabled(): boolean {
  return enabled;
}

export function record(label: string, ms: number): void {
  if (!enabled) return;
  if (samples.length >= MAX_SAMPLES) {
    samples = samples.slice(-Math.floor(MAX_SAMPLES / 2));
  }
  samples.push({ label, ms, at: performance.now() });
}

export function startTimer(label: string): () => void {
  if (!enabled) return NOOP;
  const started = performance.now();
  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    record(label, performance.now() - started);
  };
}

export async function time<T>(
  label: string,
  fn: () => T | Promise<T>,
): Promise<T> {
  const end = startTimer(label);
  try {
    return await fn();
  } finally {
    end();
  }
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil(p * sorted.length) - 1),
  );
  return sorted[index];
}

export function summary(): PerfSummary[] {
  const groups = new Map<string, number[]>();
  for (const sample of samples) {
    const values = groups.get(sample.label);
    if (values) values.push(sample.ms);
    else groups.set(sample.label, [sample.ms]);
  }
  return [...groups.entries()]
    .map(([label, values]) => {
      const sorted = [...values].sort((a, b) => a - b);
      return {
        label,
        n: sorted.length,
        min: round(sorted[0]),
        median: round(percentile(sorted, 0.5)),
        p90: round(percentile(sorted, 0.9)),
        max: round(sorted[sorted.length - 1]),
      };
    })
    .sort((a, b) => b.median - a.median);
}

export function report(): PerfSummary[] {
  const rows = summary();
  if (rows.length === 0) {
    console.info("perf: no samples yet");
    return rows;
  }
  console.table(rows);
  return rows;
}

export function reset(): void {
  samples = [];
}

export function initPerf(): boolean {
  setPerfEnabled(detect());
  if (!enabled) return false;
  const scope = window as unknown as Record<string, unknown>;
  scope.__veldperf = { report, summary, reset, record };
  return true;
}
