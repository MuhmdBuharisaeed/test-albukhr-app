"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "js", "testnet-project-owner-admin.js"), "utf8");

for (const field of ["owner_pi_uid", "owner_testnet_pi_uid", "owner_wallet_address", "role_title"]) {
  assert.match(source, new RegExp('makeAutoField\\([^\\n]*"' + field + '"'), `${field} must be a read-only auto-filled field`);
}
assert.match(source, /function makeAutoField/);
assert.match(source, /input\.readOnly = true/);
assert.match(source, /data-owner-candidate-select/);
assert.match(source, /function updateIdentityFields/);
assert.match(source, /candidate\.testnet_pi_uid/);
assert.match(source, /candidate\.wallet_address/);
assert.match(source, /candidate\.role_title/);
assert.match(source, /OWNER_WITHDRAWAL_WALLET_REQUIRED/);
assert.match(source, /OWNER_ROLE_TITLE_UNAVAILABLE/);
assert.match(source, /MANUAL_PROFILE_REENTRY_REQUIRED/);
assert.match(source, /previousProfile\.owner_user_id/);
assert.match(source, /previousProfile\[item\[0\]\]/);
assert.match(source, /owner_user_id: ownerUserId/);
assert.match(source, /owner_pi_uid: clean\(candidate\.pi_uid\)/);
assert.doesNotMatch(source, /owner_wallet_address\s*:\s*fieldValue/, "The browser must not submit an editable wallet address");
const assignPayload = source.match(/await request\("POST",\{([\s\S]*?)\}\);/);
assert.ok(assignPayload, "Assignment request payload must remain present");
assert.doesNotMatch(assignPayload[1], /owner_wallet_address|role_title/, "Browser must not submit wallet or role title values");
assert.match(source, /owner's own withdrawal destination, not the Global Treasury wallet/i);
assert.match(source, /env\.getNetwork\(\) !== "testnet"/);
assert.match(source, /super_admin/);

console.log("PASS: Four protected owner identity fields are read-only and account-derived");
console.log("PASS: Owner selection is required and incomplete wallet/identity/role data blocks assignment");
console.log("PASS: Wallet and role title are not accepted from editable browser fields");
console.log("PASS: Ownership changes/reassignments prevent previous owner profile details from carrying over silently");
console.log("PASS: Existing Testnet and Super Admin enforcement remains in place");
