type Handler = (data?: unknown) => void;

class EventBus {
  private handlers = new Map<string, Set<Handler>>();
  private latest = new Map<string, unknown>();

  on(event: string, fn: Handler): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(fn);
    return () => this.off(event, fn);
  }

  off(event: string, fn: Handler): void {
    this.handlers.get(event)?.delete(fn);
  }

  /** Last payload sent for an event, for UI that mounts after it fired. */
  last<T>(event: string, fallback: T): T {
    return this.latest.has(event) ? (this.latest.get(event) as T) : fallback;
  }

  emit(event: string, data?: unknown): void {
    this.latest.set(event, data);
    this.handlers.get(event)?.forEach((fn) => fn(data));
  }
}

export const bus = new EventBus();
