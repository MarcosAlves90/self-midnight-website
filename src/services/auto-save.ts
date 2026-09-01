"use client";

/**
 * AutoSaveService — redesigned for lightweight, non-blocking scheduling
 * - schedule(): returns immediately (< 1ms), never blocks
 * - execute(): async work happens in background via setTimeout
 * - No requestIdleCallback or await in sync paths
 */

export type AutoSaveHandler<T> = (data: T) => Promise<unknown>;

export interface AutoSaveOptions {
  debounceMs?: number;
  onSuccess?: (result?: unknown) => void;
  onError?: (err: unknown) => void;
}

export class AutoSaveService<
  T extends Record<string, unknown> = Record<string, unknown>,
> {
  private handler: AutoSaveHandler<T>;
  private debounceMs: number;
  private timeoutId: ReturnType<typeof setTimeout> | null = null;
  private inFlight = false;
  private inFlightPromise: Promise<void> | null = null;
  private pendingObj: T | null = null;
  private opts: AutoSaveOptions;

  constructor(handler: AutoSaveHandler<T>, opts?: AutoSaveOptions) {
    this.handler = handler;
    this.debounceMs = opts?.debounceMs ?? 3000;
    this.opts = opts ?? {};
  }

  /**
   * Schedule a save — returns immediately, never blocks
   * Only stores the pending object; actual execution happens later in background
   */
  schedule(data: T) {
    // Merge new data with existing pending data to avoid losing updates
    this.pendingObj = this.mergeData(this.pendingObj, data);

    // Clear previous debounce timeout
    if (this.timeoutId) clearTimeout(this.timeoutId);

    // Schedule execution after debounce delay (simple setTimeout)
    this.timeoutId = setTimeout(() => {
      this.timeoutId = null;
      void this.executeInBackground();
    }, this.debounceMs);
  }

  /**
   * Internal: execute save in background (non-blocking)
   * Runs async work without awaiting in sync context
   */
  private executeInBackground(): Promise<void> {
    // If already executing or nothing to save, skip
    if (this.inFlight || !this.pendingObj) return Promise.resolve();

    const toSave = { ...this.pendingObj };
    this.pendingObj = null;
    this.inFlight = true;

    const execution = (async () => {
      try {
        // Pequeno atraso para garantir que não estamos bloqueando a thread principal de UI
        await new Promise((resolve) => setTimeout(resolve, 0));
        const result = await this.handler(toSave);
        this.opts.onSuccess?.(result);
      } catch (err) {
        // Se falhar, tentamos reintegrar o que não foi salvo ao pendingObj
        // para que a próxima tentativa inclua esses dados.
        this.mergePending(toSave);
        this.opts.onError?.(err);
      } finally {
        this.inFlight = false;
        this.inFlightPromise = null;

        // If new pending data arrived during save, schedule another one
        if (this.pendingObj && !this.timeoutId) {
          this.timeoutId = setTimeout(() => {
            this.timeoutId = null;
            void this.executeInBackground();
          }, this.debounceMs);
        }
      }
    })();

    this.inFlightPromise = execution;
    return execution;
  }

  private mergePending(data: T) {
    this.pendingObj = this.pendingObj
      ? this.mergeData(data, this.pendingObj)
      : { ...data };
  }

  private mergeData(base: T | null, updates: T): T {
    if (!base) return { ...updates };

    const merged = { ...base };
    Object.keys(updates).forEach((key) => {
      const val = updates[key];
      const existing = merged[key];

      if (
        (key === "identity" || key === "status") &&
        typeof val === "object" &&
        val !== null &&
        typeof existing === "object" &&
        existing !== null
      ) {
        merged[key as keyof T] = {
          ...(existing as Record<string, unknown>),
          ...(val as Record<string, unknown>),
        } as T[keyof T];
      } else {
        merged[key as keyof T] = val as T[keyof T];
      }
    });
    return merged;
  }

  /**
   * Force flush pending saves (best effort)
   */
  async flush() {
    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }

    // Wait for an active save before flushing newer pending data.
    if (this.inFlightPromise) await this.inFlightPromise;

    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }

    // Execute once more if pending. executeInBackground also preserves the
    // pending data when the handler fails, allowing the normal retry schedule.
    if (this.pendingObj) await this.executeInBackground();
  }

  get isInFlight() {
    return this.inFlight;
  }
}
