'use strict';

// Static UI contract test. No Pi SDK, API, wallet or browser storage is used.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'js/testnet-withdrawal-readiness-payout-test-admin.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'admin-dashboard.html'), 'utf8');
const checks = [];
function check(label, fn) { fn(); checks.push(label); }

check('Readiness test UI is added to existing admin dashboard after Pi SDK and Admin Auth', () => {
  const sdk = html.indexOf('https://sdk.minepi.com/pi-sdk.js');
  const auth = html.indexOf('js/testnet-admin-auth.js');
  const testUi = html.indexOf('js/testnet-withdrawal-readiness-payout-test-admin.js');
  assert.ok(sdk >= 0 && auth > sdk && testUi > auth);
});
check('UI is guarded to the Testnet host and Super Admin role', () => {
  assert.match(ui, /test\.albukhr\.com/);
  assert.match(ui, /env\.isTestnet\(\)/);
  assert.match(ui, /super_admin/);
  assert.match(ui, /x-testnet-admin-session/);
  assert.match(ui, /metadata\.readiness_test !== true/);
  assert.match(ui, /readiness_test: true/);
});
check('Wallet is explicitly displayed and confirmed before the one-time preparation', () => {
  assert.match(ui, /Pi Testnet receiving wallet/);
  assert.match(ui, /Prepare the ONE-TIME Testnet readiness run/);
  assert.match(ui, /walletInput\.readOnly = true/);
});
check('Fee and payout amounts are fixed and payout requires a final destination confirmation', () => {
  assert.match(ui, /var AMOUNT = 5\.0/);
  assert.match(ui, /var FEE = 0\.01/);
  assert.match(ui, /FINAL PAYOUT CONFIRMATION/);
  assert.match(ui, /send exactly 5\.00 Pi/i);
});
check('Reconciliation is explicitly read-only and cannot call the payout endpoint', () => {
  const reconcile = ui.slice(ui.indexOf('async function reconcilePayout()'));
  assert.match(reconcile, /apiRequest\('reconcile'/);
  assert.doesNotMatch(reconcile, /apiRequest\('payout'/);
  assert.match(ui, /This action will not send a payment/);
  for (const field of ['RunId','FeeTxid','PayoutTxid','Memo']) assert.ok(ui.includes(field), 'missing evidence field ' + field);
});
check('No investor switch, staking route, Mainnet URL or persistent browser storage is touched', () => {
  assert.doesNotMatch(ui, /localStorage|sessionStorage/);
  assert.doesNotMatch(ui, /mainnet/i);
  assert.doesNotMatch(ui, /\/withdrawal\/(?:prepare|execute)/);
  assert.match(ui, /will not enable Global Withdrawals/);
});

console.log(JSON.stringify({
  suite: 'testnet-withdrawal-readiness-stellar-test-ui-smoke',
  result: 'PASS', assertions: checks.length, checks,
  actual_pi_sdk_calls: false, actual_api_calls: false, payment_submitted: false
}, null, 2));
