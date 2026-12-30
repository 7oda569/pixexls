// Undo/redo stack over document snapshots (req. 22/156: at least 50 steps).
import { modelDoc, validateDocument } from '../engines/document-engine.js';

export class History {
  constructor(limit = 60) {
    this.limit = Math.max(50, limit);
    this.stack = [];
    this.labels = [];
    this.times = [];
    this.index = -1;
  }
  reset(doc, label = 'start') {
    this.stack = [modelDoc(doc)];
    this.labels = [label];
    this.times = [Date.now()];
    this.index = 0;
  }
  push(doc, label = 'edit') {
    const snap = modelDoc(doc);
    if (this.index < this.stack.length - 1) {
      this.stack = this.stack.slice(0, this.index + 1);
      this.labels = this.labels.slice(0, this.index + 1);
    }
    this.stack.push(snap);
    this.labels.push(label);
    this.times.push(Date.now());
    if (this.stack.length > this.limit) {
      this.stack.shift();
      this.labels.shift();
      this.times.shift();
    }
    this.index = this.stack.length - 1;
  }
  // Jump straight to a step, like clicking a row in a history panel.
  jumpTo(index) {
    const at = Math.round(Number(index));
    if (!Number.isFinite(at) || at < 0 || at >= this.stack.length) return null;
    this.index = at;
    return validateDocument(this.stack[at]);
  }
  list() {
    return this.stack.map((_, i) => ({ index: i, label: this.labels[i] || 'edit', time: this.times[i] || 0, active: i === this.index }));
  }
  undo() {
    if (this.index <= 0) return null;
    this.index -= 1;
    return validateDocument(this.stack[this.index]);
  }
  redo() {
    if (this.index >= this.stack.length - 1) return null;
    this.index += 1;
    return validateDocument(this.stack[this.index]);
  }
  replaceTop(doc) {
    if (this.index < 0) { this.reset(doc); return; }
    this.stack[this.index] = modelDoc(doc);
  }
  canUndo() { return this.index > 0; }
  canRedo() { return this.index < this.stack.length - 1; }
  get depth() { return this.stack.length; }
}
