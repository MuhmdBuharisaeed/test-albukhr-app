'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'js', 'testnet-withdrawal.js'), 'utf8');
const client = fs.readFileSync(path.join(root, 'js', 'testnet-global-treasury-payment-client.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'project.html'), 'utf8');

assert(!/FEE_RATE|MIN_FEE|function\s+feeFor|amount\s*\*\s*0\.01/.test(ui),
  'UI must not calculate the outflow fee locally');
assert(ui.includes('getTreasuryClient().prepareWithdrawal'), 'UI must request official fee quote');
assert(ui.includes('client.payFee'), 'UI must use official Pi U2A fee-payment client');
assert(ui.includes('client.executeWithdrawal'), 'UI must delegate payout to server');
assert(ui.includes('sender_total_debit'), 'UI must validate total sender debit');
assert(ui.includes('fee_policy_version'), 'UI must identify fee policy version');
assert(!ui.includes('WITHDRAWAL_FLOW_ENABLED'), 'Old client-side feature flag must be removed');
assert(!ui.includes('ALBukhrTestnetGlobalTreasuryWithdrawalEnabled'), 'No local flag may unlock withdrawals');
assert(ui.includes('refreshWithdrawalControl'), 'UI must refresh server-authoritative status');
assert(ui.includes('withdrawalEnabled = false'), 'UI must default to locked');
assert(ui.includes('TESTNET_WITHDRAWAL_STATUS_UNAVAILABLE'), 'Status errors must fail closed');
assert(client.includes('getWithdrawalStatus'), 'Treasury client must expose status lookup');
assert(client.includes('/staking/withdrawal/status'), 'Status lookup must use existing /staking API mount');
assert(client.includes('X-Testnet-Session'), 'Status lookup must send Testnet session header');

const clientTag = 'src="js/testnet-global-treasury-payment-client.js?v=20261215-server-status1"';
const uiTag = 'src="js/testnet-withdrawal.js?v=20261221-withdrawal-recovery1"';
assert(html.includes(clientTag), 'project page must load versioned Treasury client');
assert(html.includes(uiTag), 'project page must load current versioned withdrawal UI');
assert(html.indexOf(clientTag) < html.indexOf(uiTag), 'Treasury client must load before withdrawal UI');
assert(html.includes('withdrawal-testnet-lock-note'), 'Page must explain server lock status');

const elements = {
  withdrawRewardsBtn: {
    disabled: false, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; },
    removeAttribute(k) { delete this.attrs[k]; }, addEventListener() {}, querySelector() { return { textContent: '' }; }
  },
  withdrawCapitalBtn: {
    disabled: false, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; },
    removeAttribute(k) { delete this.attrs[k]; }, addEventListener() {}, querySelector() { return { textContent: '' }; }
  }
};
const lockNote = { textContent: '' };
const document = {
  readyState: 'complete', hidden: false,
  getElementById(id) { return elements[id] || null; },
  querySelector(selector) { return selector === '.withdrawal-testnet-lock-note' ? lockNote : null; },
  addEventListener() {}
};
const window = {
  document,
  location: { hostname: 'test.albukhr.com', search: '' },
  setTimeout() { throw new Error('timer must not be used by smoke test'); },
  addEventListener() {}, dispatchEvent() {},
  ALBukhrEnvironment: { isKnown: () => true, isTestnet: () => true, getNetwork: () => 'testnet' }
};
const sandbox = { window, document, console: { error() {} }, URLSearchParams, Date, Number, String, Math, Array, Object, Error, CustomEvent: function () {} };
vm.runInNewContext(ui, sandbox, { filename: 'testnet-withdrawal.js' });
assert.strictEqual(window.AlbukhrTestnetWithdrawal.enabled, false,
  'Withdrawal UI must remain disabled when no authenticated server status is available');
assert.strictEqual(elements.withdrawRewardsBtn.disabled, true, 'Reward button must default disabled');
assert.strictEqual(elements.withdrawCapitalBtn.disabled, true, 'Capital button must default disabled');
assert.match(lockNote.textContent, /could not be verified|remain locked/i,
  'Page must explain fail-closed status');

const validQuote = {
  id: 'fee-1', network: 'testnet', source_type: 'staker_withdrawal', source_id: 'withdrawal-1',
  requested_amount: 10, recipient_amount: 10, fee_amount: 0.02,
  sender_total_debit: 10.02, fee_status: 'payment_pending', fee_policy_version: 1,
  fee_basis: 'complete_tier_fee'
};
assert.strictEqual(window.AlbukhrTestnetWithdrawal.validateFeeQuote(validQuote, 'withdrawal-1').fee_amount, 0.02);
assert.throws(
  () => window.AlbukhrTestnetWithdrawal.validateFeeQuote({ ...validQuote, sender_total_debit: 10.01 }, 'withdrawal-1'),
  /TESTNET_FEE_QUOTE_INVALID/
);
assert.strictEqual(window.AlbukhrTestnetWithdrawal.feeBasisDescription('complete_tier_fee'),
  'Fee assessed for each complete 5 Pi tier.');

console.log(JSON.stringify({
  server_authoritative_status: true,
  fail_closed_on_missing_status: true,
  reward_and_capital_buttons_default_locked: true,
  fee_quote_integrity: true,
  payment_and_payout_server_delegation: true,
  real_pi_payment_or_stellar_payout: false,
  result: 'PASS'
}, null, 2));
