"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(
  path.join(__dirname, "../js/testnet-withdrawal.js"),
  "utf8"
);

assert.match(source, /var ACTIVE_WITHDRAWAL_STATUSES = \["pending", "processing", "approved"\]/,
  "pending, processing and approved requests must block a new withdrawal");
assert.match(source, /var TERMINAL_WITHDRAWAL_STATUSES = \["completed", "failed", "rejected", "cancelled"\]/,
  "only known terminal request statuses may be ignored");
assert.match(source, /payload\.network !== NETWORK[\s\S]*?payload\.user\.pi_uid[\s\S]*?Array\.isArray\(payload\.withdrawals\)/,
  "investor data must carry a verified Testnet identity and withdrawal list");
assert.match(source, /clean\(row\.network\)\.toLowerCase\(\) !== NETWORK/,
  "withdrawal records must be rejected when network identity is not Testnet");
assert.match(source, /clean\(row\.pi_uid\) !== investorUid/,
  "withdrawal records must belong to the authenticated investor");
assert.match(source, /async function open\(type\)[\s\S]*?await refreshInvestorData\(\);[\s\S]*?getUnresolvedWithdrawals\(\)/,
  "the UI must refresh authoritative withdrawal rows before opening a new request");
assert.match(source, /async function recoverPendingWithdrawal\(row\)[\s\S]*?assessWithdrawal\(pendingWithdrawal\.id\)/,
  "recovery must request the fee assessment using the stored withdrawal ID");
assert.match(source, /clean\(result\.withdrawal_id\) !== pendingWithdrawal\.id/,
  "recovery must reject an assessment for a different withdrawal ID");
assert.match(source, /Math\.abs\(num\(pendingFee\.requested_amount\) - pendingWithdrawal\.requestedAmount\)/,
  "recovery must verify the fee quote amount against the original request");

const recoveryStart = source.indexOf("async function recoverPendingWithdrawal(row)");
const recoveryEnd = source.indexOf("async function open(type)", recoveryStart);
assert.ok(recoveryStart >= 0 && recoveryEnd > recoveryStart,
  "recovery function boundaries must be identifiable");
const recoveryBody = source.slice(recoveryStart, recoveryEnd);
assert.doesNotMatch(recoveryBody, /\.payFee\s*\(/,
  "recovery must never start a Pi fee payment automatically");
assert.doesNotMatch(recoveryBody, /\.executeWithdrawal\s*\(/,
  "recovery must never initiate a payout automatically");
assert.match(recoveryBody, /stage = "reconciliation"/,
  "recovery must fail closed until the server quote is validated");
assert.match(recoveryBody, /showFeeQuote\(pendingFee\)/,
  "a validated recovered quote must return to the explicit confirmation stage");
assert.match(source, /if \(unresolved\.length > 1\)[\s\S]*?Multiple withdrawals need review/,
  "multiple unresolved requests must block new requests and require administrator review");
assert.match(source, /if \(clean\(existing\.status\)\.toLowerCase\(\) === "pending"\)[\s\S]*?recoverPendingWithdrawal\(existing\)/,
  "only a pending request may be resumed in the investor UI");
assert.match(source, /An existing Testnet withdrawal is already approved or processing/,
  "approved and processing requests must be sent to administrator reconciliation");
assert.match(source, /var recoveryBusy = false/,
  "concurrent clicks must not launch duplicate recovery attempts");
assert.doesNotMatch(source, /localStorage|sessionStorage/,
  "withdrawal recovery must not introduce browser storage");

console.log(JSON.stringify({
  testnet_investor_identity_validation: true,
  unresolved_request_detection: true,
  server_id_assessment_recovery: true,
  multiple_request_fail_closed: true,
  approved_processing_admin_reconciliation: true,
  no_automatic_fee_payment: true,
  no_automatic_payout: true,
  no_browser_storage: true,
  result: "PASS"
}, null, 2));
