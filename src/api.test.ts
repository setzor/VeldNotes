// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ next: null as unknown }));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(async () => state.next),
  isTauri: () => false,
  convertFileSrc: (path: string) => path,
}));

import { mediaDataUrl, readMedia } from "./api";

const PNG = [137, 80, 78, 71];

beforeEach(() => {
  state.next = null;
});

describe("readMedia", () => {
  it("accepts raw bytes as an ArrayBuffer", async () => {
    state.next = new Uint8Array(PNG).buffer;
    const { data, mime } = await readMedia("default", "../media/abc.png");
    expect(Array.from(data)).toEqual(PNG);
    expect(data).toBeInstanceOf(Uint8Array);
    expect(mime).toBe("image/png");
  });

  it("accepts a plain byte array from the IPC fallback", async () => {
    state.next = PNG;
    const { data } = await readMedia("default", "../media/abc.png");
    expect(Array.from(data)).toEqual(PNG);
  });

  it("keeps a typed array as it arrived", async () => {
    const bytes = new Uint8Array(PNG);
    state.next = bytes;
    const { data } = await readMedia("default", "../media/abc.png");
    expect(data).toBe(bytes);
  });

  it("derives the mime type from the stored extension", async () => {
    state.next = PNG;
    const cases: [string, string][] = [
      ["../media/hash.png", "image/png"],
      ["../media/hash.JPG", "image/jpeg"],
      ["../media/hash.jpeg", "image/jpeg"],
      ["../media/hash.gif", "image/gif"],
      ["../media/hash.webp", "image/webp"],
      ["../media/hash.bmp", "image/bmp"],
      ["../media/hash.svg", "image/svg+xml"],
      ["../media/hash.bin", "application/octet-stream"],
      ["../media/noextension", "application/octet-stream"],
    ];
    for (const [reference, expected] of cases) {
      const { mime } = await readMedia("default", reference);
      expect(mime).toBe(expected);
    }
  });
});

describe("mediaDataUrl", () => {
  it("encodes bytes as a base64 data URL", () => {
    expect(mediaDataUrl(new Uint8Array(PNG), "image/png")).toBe(
      "data:image/png;base64,iVBORw==",
    );
  });

  it("encodes payloads larger than one chunk", () => {
    const bytes = new Uint8Array(0x8000 + 3);
    bytes[0] = 65;
    bytes[bytes.length - 1] = 66;
    const url = mediaDataUrl(bytes, "image/png");
    const base64 = url.slice("data:image/png;base64,".length);
    const decoded = atob(base64);
    expect(decoded.length).toBe(bytes.length);
    expect(decoded.charCodeAt(0)).toBe(65);
    expect(decoded.charCodeAt(decoded.length - 1)).toBe(66);
  });
});
