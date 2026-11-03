import { test } from "node:test";
import assert from "node:assert/strict";

import { compile, fromJS, toJS, TrueJsonFilter, JsltJsonFilter } from "../src/index.js";
import { extensions } from "../src/extensions/index.js";

const run = (src, options) => toJS(compile(src, "t.jslt", options).applyInput(fromJS({})));
const SRC = '{"a": null, "b": {}, "c": [], "d": 1}';

test("default object filter omits null, {} and []", () => {
  assert.deepEqual(run(SRC), { d: 1 });
});

test("TrueJsonFilter keeps every key", () => {
  assert.deepEqual(run(SRC, { objectFilter: new TrueJsonFilter() }), { a: null, b: {}, c: [], d: 1 });
});

test('a string objectFilter is a JSLT expression: "true" equals TrueJsonFilter', () => {
  assert.deepEqual(run(SRC, { objectFilter: "true" }), { a: null, b: {}, c: [], d: 1 });
});

test("a string objectFilter can be any predicate over the value", () => {
  assert.deepEqual(run(SRC, { objectFilter: ". != null" }), { b: {}, c: [], d: 1 });
});

test("a string objectFilter sees the compile functions", () => {
  assert.deepEqual(run('{"a": 0, "b": 2}', { objectFilter: "size(range(.)) > 0", functions: extensions }), { b: 2 });
});

test("JsltJsonFilter wraps a compiled expression", () => {
  const filter = new JsltJsonFilter(compile(". == 1", "f.jslt"));
  assert.deepEqual(run('{"a": 1, "b": 2}', { objectFilter: filter }), { a: 1 });
});
