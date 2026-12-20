"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const source = fs.readFileSync(path.join(__dirname, "../js/testnet-withdrawal.js"), "utf8");

assert.equal(/\balert\s*\(/.test(source), false, "native alert must not be used");
assert.match(source, /stage = "reconciliation";\s*if \(!result\.fee\)/,
  "prepared withdrawal must lock before checking a missing fee quote");
assert.match(source, /stage = "reconciliation";[\s\S]{0,120}pendingFee = validateFeeQuote/,
  "prepared withdrawal must lock before validating fee quote");
assert.match(source, /type !== "reward" && type !== "capital"/,
  "only supported withdrawal types may open");
assert.match(source, /font-family:inherit;font-size:15px;font-weight:700/,
  "notice button font declaration must be valid CSS");
assert.match(source, /paragraph\.textContent = clean\(message\)/,
  "notice content must be inserted as text");
assert.match(source, /var NETWORK = "testnet";/,
  "withdrawal UI remains Testnet-only");

console.log("PASS: Testnet withdrawal UI audit regression assertions");
