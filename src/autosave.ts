type SaveFn = (content: string) => Promise<unknown>;

/** Produces the document to save. Keeping it a function means typing only
 * queues work: the document is serialized once, when the save actually runs. */
export type ContentSource = () => string;

export type SaveStatus = "idle" | "saving" | "saved" | "error";

export class Autosave {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private pending: ContentSource | null = null;
  private chain: Promise<unknown> = Promise.resolve();
  private lastSaved: string | null = null;
  private readonly delayMs: number;

  constructor(
    private readonly save: SaveFn,
    private readonly onStatus: (status: SaveStatus) => void,
    delayMs = 600,
  ) {
    this.delayMs = delayMs;
  }

  get dirty(): boolean {
    return this.pending !== null;
  }

  markLoaded(content: string): void {
    this.lastSaved = content;
  }

  update(source: ContentSource): void {
    this.pending = source;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), this.delayMs);
    this.onStatus("saving");
  }

  private flush(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const source = this.pending;
    if (!source) {
      this.onStatus("saved");
      return;
    }
    this.pending = null;
    this.onStatus("saving");
    this.chain = this.chain.then(async () => {
      const content = source();
      if (this.lastSaved !== null && this.lastSaved === content) {
        this.onStatus(this.dirty ? "saving" : "saved");
        return;
      }
      try {
        await this.save(content);
        this.lastSaved = content;
        this.onStatus(this.dirty ? "saving" : "saved");
      } catch {
        this.pending = source;
        this.onStatus("error");
      }
    });
  }

  /**
   * Save any pending content immediately. Returns true when everything is
   * saved; false when a save failed and unsaved content is still pending,
   * so callers can refuse to discard the dirty editor.
   */
  async flushNow(): Promise<boolean> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.dirty) this.flush();
    await this.chain;
    if (this.dirty) {
      this.flush();
      await this.chain;
    }
    return !this.dirty;
  }

  /** Drop any pending unsaved content so a canceled edit is never written. */
  cancel(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.pending = null;
    this.onStatus("idle");
  }
}
