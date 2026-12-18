# Changelog

## 0.5.1

- Regular expressions accept Java inline flags at the start of the pattern: `(?i)`, `(?m)`, `(?s)` (and `u`, which JS implies), alone or combined, as in `test($s, "(?i)^passenger_[0-9]+$")`. They become `RegExp` flags; a flag group in the middle of a pattern, or `(?x)`, is still a syntax error.

## 0.5.0

- Code coverage support added: `compile(..., { coverageListener: new Coverage() })`, then `report()`, `getSummary()`, `getUncovered()`, `getImports()` or `toJson()`. `Coverage` and `CoveragePoint` are exported. Listeners may also implement `imported(parent, child)` to support nested includes. `toJson()` is a portable dump. `examples/coverage-ranges.jslt` and `examples/coverage-html.jslt` turn a dump into highlighted ranges and into linked HTML pages; they are plain JSLT, so they run on original java jstl library too.

## 0.4.0

- Extension pack: added `distinct`, `minOf` and `maxOf` (array forms; stock `min`/`max` stay two-argument), with parity cases in `test/resources/function-parity.json`.

## 0.3.1

- `JsltJsonFilter` is exported, and `compile()` accepts a string `objectFilter` (a JSLT expression), matching Java's `Parser.withObjectFilter(String)`. Fixed `JsltJsonFilter` calling `apply(value)` instead of `applyInput(value)`, which would have failed on first use.
- Browser bundle (`globalThis.JSLT`) and `dist/jslt.cjs` now also expose `Function`, `JsonFilter`, `DefaultJsonFilter`, `TrueJsonFilter` and `JsltJsonFilter` (previously only `compile`, `fromJS`, `toJS`, `readTree`, `JsltException`, `extensions`).
- Extension pack now mirrors the Java host's custom functions and is tested against a shared fixture (`test/resources/function-parity.json`): added `range`, `flattened` (stock `flatten` recurses; this concatenates one level), `summed` (stock `sum` throws on a non-number; this skips them) and `base64Decode`; `money` now rounds half-up to 2 decimals instead of passing the value through; `fullName` now returns `LAST/FIRST` upper-cased instead of joining with a space; `enumerate` returns `[]` for a non-array.

## 0.3.0

- Version aligned with the editor tooling (`jslt-editor`, `jslt-language-server`, `vscode-jslt`, `jslt.tmbundle`, `jslt-playground`), which now live in their own repositories. README and package links updated. No engine changes.

## 0.1.8

- **Browser / CDN fix:** remove the static `node:crypto` import from `cryptoGlobal.js`.
  That import made ESM browser loads (and `esm.sh/jslt-js@…?bundle`) fail with
  `Failed to fetch dynamically imported module` (`/node/crypto.mjs`). UUID now uses
  `globalThis.crypto.randomUUID`, with a sync `process.getBuiltinModule("crypto")`
  fallback on Node 22+.
- Advertise the classic-script browser build: `unpkg` / `jsdelivr` → `dist/jslt-bundle.js`,
  `exports["./bundle"]`, and `browser` → `./src/index.js` (ESM, now safe without `node:crypto`).

## 0.1.0

Initial public release. JavaScript (ESM) port of [JSLT](https://github.com/schibsted/jslt), zero
runtime dependencies, isomorphic (browser + Node.js). Passes the upstream conformance suite with
0 skips — see `test/resources/SOURCE.md` for the pinned upstream commit.
