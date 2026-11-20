// A place in JSLT source that coverage is reported for: an expression position (outcome undefined) or a condition outcome.
export class CoveragePoint {
  constructor(source, line, column, endLine, endColumn, kind, outcome) {
    this.source = source;
    this.line = line;
    this.column = column;
    this.endLine = endLine; // of the last character
    this.endColumn = endColumn;
    this.kind = kind;
    this.outcome = outcome;
  }

  // equal points share one key
  key() {
    return [this.source, this.line, this.column, this.endLine, this.endColumn, this.kind, this.outcome].join("\0");
  }

  toString() {
    return `${this.source == null ? "" : this.source + ":"}${this.line}:${this.column} ${this.kind}${this.outcome === undefined ? "" : "=" + this.outcome}`;
  }
}
