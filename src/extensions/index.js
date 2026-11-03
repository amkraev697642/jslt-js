// Opt-in pack of common, non-stock helpers some hosts register alongside the
// JSLT core (see plan §6/§10) — not part of stock JSLT, kept separate so core
// stays a faithful translation. Each is a plain object satisfying the
// Function contract (getName/getMinArguments/getMaxArguments/call), so they
// register directly via `withFunctions`/the `functions` compile option.

import { fromJS, toJS } from "../json/mapper.js";

function fn(name, min, max, impl) {
  return {
    getName: () => name,
    getMinArguments: () => min,
    getMaxArguments: () => max,
    call: (_input, args) => fromJS(impl(...args.map(toJS))),
  };
}

// Mirror the Java S3PJsltMapper custom functions (cm-emm-springboot); test/resources/function-parity.json is the shared contract.
// Java sums and rounds with BigDecimal.valueOf(double), i.e. exactly on the shortest decimal form, so do the same here.
function toDecimal(x) {
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(String(x));
  if (!m) return null;
  const frac = m[3] || "";
  let n = BigInt(m[2] + frac);
  let scale = frac.length - (m[4] ? Number(m[4]) : 0);
  if (scale < 0) { n *= 10n ** BigInt(-scale); scale = 0; }
  return { n: m[1] ? -n : n, scale };
}
const fromDecimal = (n, scale) => Number(n.toString() + "e-" + scale);
const isNum = (x) => typeof x === "number" && Number.isFinite(x);

// money(x): number rounded half-up to 2 decimals; null for a non-number
const money = fn("money", 1, 1, (x) => {
  if (!isNum(x)) return null;
  const { n, scale } = toDecimal(x);
  if (scale <= 2) return x;
  const div = 10n ** BigInt(scale - 2);
  const abs = n < 0n ? -n : n;
  let q = abs / div;
  if ((abs % div) * 2n >= div) q += 1n;
  return fromDecimal(n < 0n ? -q : q, 2);
});

// fullName(first, last): "LAST/FIRST" upper-cased from the trimmed strings; null when both are empty or not strings
const fullName = fn("fullName", 2, 2, (first, last) => {
  const s = (v) => (typeof v === "string" ? v.trim() : "");
  const nm = (s(last) + "/" + s(first)).toUpperCase();
  return nm === "/" ? null : nm;
});

const enumerate = fn("enumerate", 1, 1, (arr) => (Array.isArray(arr) ? arr : []).map((v, i) => ({ i, v })));

// range(n) = [0, 1, ..., n-1]; empty for a missing, non-number or non-positive n
const range = fn("range", 1, 1, (n) => (isNum(n) ? Array.from({ length: Math.max(0, Math.trunc(n)) }, (_, i) => i) : []));

// flattened(a, b, ...): concatenates the array arguments, one level deep (stock flatten() recurses and takes one argument); non-arrays are skipped
const flattened = fn("flattened", 1, 16, (...args) => {
  const out = [];
  for (const a of args) {
    if (!Array.isArray(a)) continue;
    for (const e of a) { if (Array.isArray(e)) out.push(...e); else out.push(e); }
  }
  return out;
});

// summed(array): sum of the numeric elements, null if not an array or none are numbers (stock sum() throws on a non-number)
const summed = fn("summed", 1, 1, (arr) => {
  if (!Array.isArray(arr)) return null;
  const nums = arr.filter(isNum).map(toDecimal);
  if (!nums.length) return null;
  const scale = Math.max(...nums.map((d) => d.scale));
  const total = nums.reduce((acc, d) => acc + d.n * 10n ** BigInt(scale - d.scale), 0n);
  return fromDecimal(total, scale);
});

// distinct(array): the elements without repeats (JSON equality), first occurrence kept; [] for a non-array
const distinct = fn("distinct", 1, 1, (arr) => {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  return arr.filter((v) => { const k = JSON.stringify(v); return seen.has(k) ? false : (seen.add(k), true); });
});

// minOf(array) / maxOf(array): smallest / largest element, nulls ignored; all numbers or all strings, else null (stock min()/max() take exactly two arguments)
function extreme(arr, sign) {
  const vals = Array.isArray(arr) ? arr.filter((v) => v !== null) : [];
  const same = vals.length && (vals.every(isNum) || vals.every((v) => typeof v === "string"));
  return same ? vals.reduce((a, b) => ((sign < 0 ? b < a : b > a) ? b : a)) : null;
}
const minOf = fn("minOf", 1, 1, (arr) => extreme(arr, -1));
const maxOf = fn("maxOf", 1, 1, (arr) => extreme(arr, 1));

// base64Decode(s): UTF-8 text from a Base64 string; null for a non-string, blank or invalid input
const base64Decode = fn("base64Decode", 1, 1, (s) => {
  if (typeof s !== "string" || s.trim() === "") return null;
  try {
    const bin = atob(s.trim());
    return new TextDecoder("utf-8").decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
});

export const extensions = [money, fullName, enumerate, range, flattened, summed, base64Decode, distinct, minOf, maxOf];
