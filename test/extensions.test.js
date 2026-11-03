import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { compile, fromJS, toJS } from "../src/index.js";
import { extensions } from "../src/extensions/index.js";

// function-parity.json is shared with the Java S3PJsltMapper in cm-emm-springboot (SB/TED/src/test/resources/s3p); keep the two copies identical.
const { cases } = JSON.parse(readFileSync(new URL("./resources/function-parity.json", import.meta.url), "utf8"));

for (const { expr, expected } of cases) {
  test(`extension pack: ${expr}`, () => {
    const got = toJS(compile(expr, "parity.jslt", { functions: extensions }).applyInput(fromJS(null)));
    assert.deepEqual(got, expected);
  });
}
