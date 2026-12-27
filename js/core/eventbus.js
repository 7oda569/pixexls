// EventBus — the only way engines talk to the UI (requirement 201: event bus).
export class EventBus {
  constructor() { this.map = new Map(); }
  on(event, fn) {
    if (!this.map.has(event)) this.map.set(event, new Set());
    this.map.get(event).add(fn);
    return () => this.off(event, fn);
  }
  off(event, fn) { this.map.get(event)?.delete(fn); }
  emit(event, data) {
    const set = this.map.get(event);
    if (!set) return;
    for (const fn of [...set]) {
      try { fn(data); } catch (err) { console.error('[bus]', event, err); }
    }
  }
}
