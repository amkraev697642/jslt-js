// A coverage listener: any object with declare(point) -> id and hit(id), optionally imported(parent, child); this one counts, reports and dumps JSON.
// Use one Coverage for all expressions of a run and compile them before applying.

export class Coverage {
  constructor() {
    this.points = [];
    this.ids = new Map();
    this.hits = [];
    this.imports = new Map();
  }

  declare(point) {
    const key = point.key();
    let id = this.ids.get(key);
    if (id === undefined) {
      id = this.points.length;
      this.points.push(point);
      this.ids.set(key, id);
    }
    return id;
  }

  hit(id) { this.hits[id] = true; }

  // an import edge, once per import statement while compiling; child is the path as written
  imported(parent, child) {
    const key = String(parent ?? null);
    if (!this.imports.has(key)) this.imports.set(key, new Set());
    this.imports.get(key).add(child);
  }

  // source -> sorted direct imports
  getImports() { return new Map([...this.imports].sort(byName).map(([k, v]) => [k, [...v].sort()])); }

  getPoints() { return [...this.points]; }

  getUncovered() { return this.points.filter((_, ix) => !this.hits[ix]); }

  // fraction of condition outcomes (true/false of each if, filter, and, or) hit; 1 if none
  getBranchCoverage() { return this.ratio(true); }

  // fraction of expression positions hit; 1 if none
  getPositionCoverage() { return this.ratio(false); }

  // like "45 of 55 positions, 3 of 6 branch outcomes covered"
  getSummary() { return summary(this.count(this.points.keys())); }

  // forget the hits, keep the declared points
  reset() { this.hits = []; }

  // per source: "order.jslt: positions 4/5 (80%), branches 1/2 (50%)", its imports, then the missed points by line and column
  report() {
    const imports = this.getImports();
    let out = "";
    for (const [source, ids] of this.bySource()) {
      const ordered = [...ids].sort((a, b) => this.points[a].line - this.points[b].line || this.points[a].column - this.points[b].column);
      const n = this.count(ordered);
      out += `${source}: positions ${n[0]}/${n[1]}${percent(n[0], n[1])}, branches ${n[2]}/${n[3]}${percent(n[2], n[3])}\n`;
      if (imports.has(source)) out += `  imports ${imports.get(source).join(", ")}\n`;
      for (const ix of ordered) if (!this.hits[ix]) out += `  ${this.line(ix)}\n`;
    }
    return out;
  }

  // The portable dump, the same in the Java library: {sources?, imports, points}. sources is name -> text (a Map or an object), which the parser does not keep.
  toJson(sources) {
    const out = {};
    if (sources) out.sources = Object.fromEntries([...(sources instanceof Map ? sources : Object.entries(sources))].sort(byName));
    out.imports = Object.fromEntries(this.getImports());
    out.points = this.points.map((p, ix) => ({
      source: p.source ?? null, line: p.line, column: p.column, endLine: p.endLine, endColumn: p.endColumn,
      kind: p.kind, outcome: p.outcome ?? null, hit: !!this.hits[ix],
    })).sort(byPosition); // sorted, so the same run gives the same dump here and in the Java library
    return JSON.stringify(out);
  }

  bySource() {
    const by = new Map();
    this.points.forEach((p, ix) => {
      const name = String(p.source ?? null);
      if (!by.has(name)) by.set(name, []);
      by.get(name).push(ix);
    });
    return [...by].sort(byName);
  }

  line(ix) {
    const p = this.points[ix];
    return `${p.line}:${p.column} ${p.kind}${p.outcome === undefined ? "" : "=" + p.outcome}`;
  }

  // [positions hit, total, branches hit, total]
  count(ids) {
    const n = [0, 0, 0, 0];
    for (const ix of ids) {
      const kind = this.points[ix].outcome === undefined ? 0 : 2;
      n[kind + 1]++;
      if (this.hits[ix]) n[kind]++;
    }
    return n;
  }

  ratio(branches) {
    const n = this.count(this.points.keys());
    const [hit, total] = branches ? [n[2], n[3]] : [n[0], n[1]];
    return total === 0 ? 1 : hit / total;
  }
}

const byName = (a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);

// source, line, column, end line, end column, kind, then no outcome before false before true
const outcomeRank = (p) => (p.outcome === null ? 0 : p.outcome ? 2 : 1);
const byPosition = (a, b) => {
  const s = String(a.source), t = String(b.source), k = a.kind, l = b.kind;
  return (s < t ? -1 : s > t ? 1 : 0) || a.line - b.line || a.column - b.column || a.endLine - b.endLine || a.endColumn - b.endColumn
    || (k < l ? -1 : k > l ? 1 : 0) || outcomeRank(a) - outcomeRank(b);
};

function summary(n) {
  return `${n[0]} of ${n[1]} positions, ${n[2]} of ${n[3]} branch outcomes covered`;
}

function percent(hit, total) {
  return total === 0 ? "" : ` (${Math.floor((100 * hit) / total)}%)`;
}
