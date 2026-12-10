type WatchDocument<T> = (
  id: string,
  change: (value: T | null) => void,
  unavailable: () => void,
) => () => void;

type Options<T> = Readonly<{
  discover: (signal: AbortSignal) => Promise<readonly string[]>;
  watch: WatchDocument<T>;
  update: (documents: T[]) => void;
  error?: (error: Error) => void;
  intervalMs?: number;
}>;

/**
 * An ID must be returned by authenticated discovery before it is watched.
 * Permission loss clears the local view before any later callback can refill it.
 */
export function watchDiscoveredTables<T>(options: Options<T>): () => void {
  const entries = new Map<string, {
    stop: () => void;
    started: boolean;
    value: T | null;
  }>();
  const controller = new AbortController();
  let scheduled: ReturnType<typeof setTimeout> | undefined;
  let discovering = false;
  let recovering = false;
  let last: T[] | undefined;

  const publish = () => {
    if (controller.signal.aborted) return;
    if (!last && Array.from(entries.values()).some(entry => !entry.started)) return;
    const documents = [...entries.values()].flatMap(entry => entry.value === null ? [] : [entry.value]);
    if (last?.length === documents.length && last.every((entry, index) => entry === documents[index])) return;
    last = documents;
    options.update(documents);
  };

  function drop(id: string) {
    const entry = entries.get(id);
    entries.delete(id);
    entry?.stop();
  }

  async function refresh() {
    if (controller.signal.aborted || discovering) return;
    discovering = true;
    try {
      const next = new Set(await options.discover(controller.signal));
      if (controller.signal.aborted) return;
      if (recovering) {
        // A successful empty discovery must clear the consumer's prior error.
        recovering = false;
        last = undefined;
      }

      let removed = false;
      for (const id of entries.keys()) {
        if (!next.has(id)) {
          drop(id);
          removed = true;
        }
      }
      if (removed) publish();

      for (const id of next) {
        if (entries.has(id)) continue;
        const entry = { stop: () => undefined as void, started: false, value: null as T | null };
        entries.set(id, entry);
        entry.stop = options.watch(id, (value) => {
          if (entries.get(id) !== entry) return;
          entry.started = true;
          entry.value = value;
          publish();
        }, () => {
          if (entries.get(id) !== entry) return;
          drop(id);
          publish();
        });
        if (entries.get(id) !== entry) entry.stop();
      }
      publish();
    } catch (cause) {
      if (controller.signal.aborted) return;
      for (const id of entries.keys()) drop(id);
      publish();
      recovering = true;
      options.error?.(cause instanceof Error ? cause : new Error("Não foi possível listar as mesas."));
    } finally {
      discovering = false;
      if (!controller.signal.aborted) scheduled = setTimeout(() => void refresh(), options.intervalMs ?? 6000);
    }
  }

  void refresh();
  return () => {
    controller.abort();
    clearTimeout(scheduled);
    for (const id of entries.keys()) drop(id);
  };
}