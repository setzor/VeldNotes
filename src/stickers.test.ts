// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import {
  closeStickerPicker,
  installStickerPicker,
  STICKER_PACKS,
  toggleStickerPicker,
} from "./stickers";

describe("sticker picker", () => {
  it("is built on first open instead of at install", () => {
    installStickerPicker(() => null);
    expect(document.querySelector("#sticker-popover")).toBeNull();

    toggleStickerPicker();
    const popover = document.querySelector<HTMLElement>("#sticker-popover");
    expect(popover).not.toBeNull();
    expect(popover!.hidden).toBe(false);
    expect(popover!.querySelectorAll(".sticker-tab").length).toBe(
      STICKER_PACKS.length,
    );
    expect(popover!.querySelectorAll(".sticker-choice").length).toBe(
      STICKER_PACKS[0].stickers.length,
    );

    closeStickerPicker();
    expect(popover!.hidden).toBe(true);

    toggleStickerPicker();
    expect(popover!.hidden).toBe(false);
    expect(document.querySelectorAll("#sticker-popover").length).toBe(1);
  });
});
