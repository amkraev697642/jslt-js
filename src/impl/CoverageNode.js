// Wraps an expression to report to a coverage listener. Only created when one is given.

import { AbstractNode } from "./AbstractNode.js";
import { isTrue } from "./NodeUtils.js";
import { CoveragePoint } from "../CoveragePoint.js";

export class CoverageNode extends AbstractNode {
  constructor(inner, listener, point, whenFalse, location) {
    super(location);
    this.inner = inner;
    this.listener = listener;
    this.point = listener.declare(point);
    this.whenFalse = whenFalse == null ? -1 : listener.declare(whenFalse);
  }

  static position(inner, listener, loc, endLine, endColumn) {
    return new CoverageNode(inner, listener, makePoint(loc, endLine, endColumn, inner.constructor.name), null, loc);
  }

  static condition(inner, listener, kind, loc, endLine, endColumn) {
    return new CoverageNode(inner, listener, makePoint(loc, endLine, endColumn, kind, true),
      makePoint(loc, endLine, endColumn, kind, false), loc);
  }

  apply(scope, input) {
    if (this.whenFalse < 0) {
      this.listener.hit(this.point);
      return this.inner.apply(scope, input);
    }
    const value = this.inner.apply(scope, input);
    this.listener.hit(isTrue(value) ? this.point : this.whenFalse);
    return value;
  }

  computeMatchContexts(parent) { this.inner.computeMatchContexts(parent); }

  prepare(ctx) { this.inner.prepare(ctx); }

  // stays in the tree, so the wrapped node's own optimizations are kept
  optimize() {
    this.inner = this.inner.optimize();
    return this;
  }

  getChildren() { return [this.inner]; }

  toString() { return String(this.inner); }
}

function makePoint(loc, endLine, endColumn, kind, outcome) {
  return new CoveragePoint(loc.source, loc.line, loc.column, endLine, endColumn, kind, outcome);
}
