// Undo/redo stack over document snapshots (req. 22/156: at least 50 steps).
import { modelDoc, validateDocument } from '../engines/document-engine.js';

export class History {
  constructor(limit = 60) {
    this.limit = Math.max(50, limit);
    this.stack = [];
    this.index = -1;
  }
  reset(doc) {
    this.stack = [modelDoc(doc)];
    this.index = 0;
  }
  push(doc) {
    const snap = modelDoc(doc);
    if (this.index < this.stack.length - 1) this.stack = this.stack.slice(0, this.index + 1);
    this.stack.push(snap);
    if (this.stack.length > this.limit) this.stack.shift();
    this.index = this.stack.length - 1;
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
