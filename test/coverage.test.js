import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compile, readTree, toJS, Coverage } from "../src/index.js";

const run = (jslt, source = "t.jslt", ...inputs) => {
  const c = new Coverage();
  const e = compile(jslt, source, { coverageListener:c });
  for (const input of inputs) e.applyInput(readTree(input));
  return c;
};
const hit = (c, kind, outcome) => c.getPoints().some((p) => p.kind === kind && p.outcome === outcome && !c.getUncovered().includes(p));
const declared = (c, kind, outcome) => c.getPoints().some((p) => p.kind === kind && p.outcome === outcome);

test("points are declared without running", () => {
  const c = run('if (.a) "x" else "y"');
  assert.ok(declared(c, "if", true) && declared(c, "if", false) && declared(c, "LiteralExpression", undefined));
  assert.equal(c.getUncovered().length, c.getPoints().length);
});

test("if outcomes, with and without else", () => {
  const c = run('if (.a) "x" else "y"', "t.jslt", '{"a":true}');
  assert.ok(hit(c, "if", true) && !hit(c, "if", false));
  const d = run("if (.a) 1", "t.jslt", '{"a":false}');
  assert.ok(hit(d, "if", false) && !hit(d, "if", true));
});

test("and/or short circuit and filter outcomes", () => {
  const a = run('{"v": (.a and .b)}', "t.jslt", '{"a":false,"b":true}');
  assert.ok(hit(a, "and", false) && !hit(a, "and", true));
  const o = run('{"v": (.a or .b)}', "t.jslt", '{"a":true,"b":false}');
  assert.ok(hit(o, "or", true) && !hit(o, "or", false));
  const f = run("[for (.items) . if (. > 1)]", "t.jslt", '{"items":[1,2]}');
  assert.ok(hit(f, "filter", true) && hit(f, "filter", false));
  const g = run("{for (.items) string(.) : . if (. > 1)}", "t.jslt", '{"items":[1,2]}');
  assert.ok(hit(g, "filter", true) && hit(g, "filter", false));
});

test("function bodies and imported modules are covered", () => {
  const c = run('def f(x) if ($x) "a" else "b"\nf(.a)', "t.jslt", '{"a":true}');
  assert.ok(hit(c, "if", true) && !hit(c, "if", false));

  const imported = new Coverage();
  const e = compile('import "index.jslt" as item\nitem:f(.a)', "main.jslt", {
    coverageListener: imported, resolver: { resolve: () => "def f(x) if ($x) 1 else 2" },
  });
  e.applyInput(readTree('{"a":false}'));
  assert.ok(imported.getPoints().some((p) => p.source === "index.jslt" && p.kind === "if" && p.outcome === false && !imported.getUncovered().includes(p)));
});

test("points know source, start and end", () => {
  const c = run('{\n  "a": if (.x) 1 else 2\n}');
  const cond = c.getPoints().find((p) => p.kind === "if" && p.outcome === true);
  assert.equal(cond.source, "t.jslt");
  assert.equal(cond.line, 2);
  const multi = run("if (.a)\n  1\nelse 2").getPoints().find((p) => p.kind === "IfExpression");
  assert.deepEqual([multi.line, multi.endLine], [1, 3]);
});

test("object keys stay literal and an object filter is not instrumented", () => {
  const c = new Coverage();
  const e = compile('{"a": 1, * - b : .}', "t.jslt", { coverageListener:c, objectFilter: ". != null" });
  assert.deepEqual(toJS(e.applyInput(readTree('{"b":2,"c":3}'))), { a: 1, c: 3 });
  assert.ok(c.getPoints().every((p) => p.source === "t.jslt"));
});

const ISSUE = '{\n  "output_key": if (.key == "value1") "output_value1" else "output_value2"\n}';

test("report: the example from schibsted/jslt#151", () => {
  const c = run(ISSUE, "issue151.jslt", '{"key":"value1"}');
  assert.equal(c.getSummary(), "4 of 5 positions, 1 of 2 branch outcomes covered");
  assert.equal(c.getBranchCoverage(), 0.5);
  assert.equal(c.getUncovered().length, 2);
  assert.equal(c.report(), "issue151.jslt: positions 4/5 (80%), branches 1/2 (50%)\n  2:21 if=false\n  2:60 LiteralExpression\n");
});

test("report: second input covers the rest, reset keeps points, equal points count once", () => {
  const c = new Coverage();
  const e = compile(ISSUE, "issue151.jslt", { coverageListener:c });
  e.applyInput(readTree('{"key":"value1"}'));
  e.applyInput(readTree('{"key":"other"}'));
  assert.equal(c.getBranchCoverage(), 1);
  assert.equal(c.getPositionCoverage(), 1);
  assert.equal(c.getUncovered().length, 0);

  const total = c.getPoints().length;
  c.reset();
  assert.equal(c.getUncovered().length, total);
  compile(ISSUE, "issue151.jslt", { coverageListener:c });
  assert.equal(c.getPoints().length, total);
});

test("report: sources are separate, none means full coverage", () => {
  const c = new Coverage();
  compile("if (.a) 1 else 2", "one.jslt", { coverageListener:c });
  compile("if (.b) 1 else 2", "two.jslt", { coverageListener:c });
  assert.match(c.report(), /one\.jslt: [\s\S]*two\.jslt: /);
  assert.equal(new Coverage().getBranchCoverage(), 1);
  assert.equal(new Coverage().report(), "");
});

const MODULE = "def f(x) if ($x) 1 else 2";
const MAIN = 'import "index.jslt" as item\nitem:f(.a)';
const resolver = { resolve: () => MODULE };

test("coverage grows as the tests of a suite run", () => {
  const c = new Coverage();
  const e = compile('{"size": if (.n < 10) "small" else if (.n < 100) "medium" else "large"}', "size.jslt", { coverageListener:c });
  const seen = ['{"n":5}', '{"n":50}', '{"n":500}'].map((input) => (e.applyInput(readTree(input)), c.getBranchCoverage()));
  assert.deepEqual(seen, [0.25, 0.75, 1]);
  assert.equal(c.getUncovered().length, 0);
});

test("imports: a root lists its imports, a shared module is one source, a diamond keeps every edge", () => {
  const c = new Coverage();
  const compileRoot = (text, name) => compile(text, name, { coverageListener:c, resolver });
  compileRoot(MAIN, "a.jslt").applyInput(readTree('{"a":true}'));
  compileRoot(MAIN, "b.jslt").applyInput(readTree('{"a":false}'));
  assert.deepEqual([...c.getImports()], [["a.jslt", ["index.jslt"]], ["b.jslt", ["index.jslt"]]]);
  assert.equal(c.report().split("index.jslt:").length - 1, 1);
  assert.ok(c.report().includes("  imports index.jslt\n"));
  assert.equal(c.getBranchCoverage(), 1);

  const files = { "common.jslt": MODULE, "mid.jslt": 'import "common.jslt" as c\ndef g(x) c:f($x)' };
  const d = new Coverage();
  compile('import "common.jslt" as c\nimport "mid.jslt" as m\nc:f(.a) + m:g(.a)', "root.jslt", { coverageListener:d, resolver: { resolve: (n) => files[n] } });
  assert.deepEqual([...d.getImports()], [["mid.jslt", ["common.jslt"]], ["root.jslt", ["common.jslt", "mid.jslt"]]]);
  assert.equal(d.report().split("common.jslt:").length - 1, 1);
});

test("toJson: the portable dump of points, hits, imports and optional texts", () => {
  const c = new Coverage();
  compile(MAIN, "main.jslt", { coverageListener:c, resolver }).applyInput(readTree('{"a":true}'));
  const dump = JSON.parse(c.toJson({ "main.jslt": MAIN, "index.jslt": MODULE }));

  assert.deepEqual(Object.keys(dump), ["sources", "imports", "points"]);
  assert.deepEqual(dump.imports, { "main.jslt": ["index.jslt"] });
  assert.deepEqual(dump.points.find((p) => p.source === "main.jslt" && p.kind === "FunctionExpression"),
    { source: "main.jslt", line: 2, column: 1, endLine: 2, endColumn: 10, kind: "FunctionExpression", outcome: null, hit: true });
  const missed = dump.points.filter((p) => !p.hit).map((p) => `${p.source} ${p.kind}=${p.outcome}`);
  assert.deepEqual(missed, ["index.jslt if=false", "index.jslt LiteralExpression=null"]);
  assert.equal(dump.points.length, c.getPoints().length);
  assert.deepEqual(Object.keys(JSON.parse(c.toJson())), ["imports", "points"]);
});

// the examples are JSLT too: they run on any engine, with the same results (the Java library checks the same sample files)
const EXAMPLES = new URL("../examples/", import.meta.url);
const FIXTURES = new URL("./resources/coverage/", import.meta.url);
const read = (dir, name) => readFileSync(new URL(name, dir), "utf8");
const example = (name) => read(EXAMPLES, name);
const fixture = (name) => read(FIXTURES, name);
const exampleJslt = (name) => compile(example(name), name, { resolver: { resolve: example } });

// the public demo program (examples/coverage-demo), run here with coverage
const demo = (name) => example("coverage-demo/" + name);
function demoDump() {
  const c = new Coverage();
  compile(demo("main.jslt"), "main.jslt", { coverageListener: c, resolver: { resolve: demo } }).applyInput(readTree(demo("input.json")));
  return JSON.parse(c.toJson({ "main.jslt": demo("main.jslt"), "index.jslt": demo("index.jslt") }));
}

test("coverage-demo: running the demo with coverage gives the expected dump", () => {
  assert.deepEqual(demoDump(), JSON.parse(fixture("coverage-sample.json")));
});

test("coverage-ranges.jslt: the demo dump gives the expected ranges, points of other sources and texts are ignored", () => {
  const dump = demoDump();
  const ranges = exampleJslt("coverage-ranges.jslt");
  const apply = (source, text) => toJS(ranges.applyInput(readTree(JSON.stringify({ source, text, points: dump.points }))));

  assert.deepEqual(apply("main.jslt", dump.sources["main.jslt"]), JSON.parse(fixture("coverage-sample-ranges.json")));
  assert.deepEqual(apply("main.jslt", "1"), []); // a text the points are not from
  assert.deepEqual(apply("other.jslt", dump.sources["main.jslt"]), []);
});

test("coverage-html.jslt: a linked page per source, nested colours, escaped text", () => {
  const pages = toJS(exampleJslt("coverage-html.jslt").applyInput(readTree(JSON.stringify(demoDump()))));

  assert.deepEqual(Object.keys(pages), ["index.jslt.html", "main.jslt.html"]);
  for (const name of Object.keys(pages)) assert.equal(pages[name], fixture("coverage-sample/" + name));
  assert.ok(pages["main.jslt.html"].includes('<nav><a href="index.jslt.html">index.jslt</a> <b>main.jslt</b></nav>'));
  assert.ok(pages["main.jslt.html"].includes("imports <a href=\"index.jslt.html\">index.jslt</a>"));
  assert.ok(pages["main.jslt.html"].includes("&quot;&lt;b&gt;&amp;&quot;") && !pages["main.jslt.html"].includes("<b>&"));
  assert.ok(pages["index.jslt.html"].includes('<span class="cov-miss" title="LiteralExpression: 0 of 1 positions'));
});
