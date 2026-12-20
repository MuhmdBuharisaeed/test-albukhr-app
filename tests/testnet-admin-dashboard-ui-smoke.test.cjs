'use strict';

// ALBUKHR Testnet Admin Dashboard UI regression.
// Static-only checks: no browser, network, API, Supabase or database access.

const fs = require('node:fs');
const assert = require('node:assert/strict');

const html = fs.readFileSync('admin-dashboard.html', 'utf8');
const css = fs.readFileSync('css/testnet-admin-dashboard-ux.css', 'utf8');
const withdrawalEvidenceUi = fs.readFileSync('js/testnet-withdrawal-readiness-evidence-admin.js', 'utf8');
const withdrawalPayoutUi = fs.readFileSync('js/testnet-withdrawal-readiness-payout-test-admin.js', 'utf8');
const treasuryUi = fs.readFileSync('js/testnet-treasury-admin.js', 'utf8');
const accordionUi = fs.readFileSync('js/testnet-admin-dashboard-accordions.js', 'utf8');

const requiredIds = [
  'logoutButton', 'adminEmail', 'adminRoles', 'approvedCount', 'readyCount',
  'pendingCount', 'verifiedTotal', 'ownershipManagementLink',
  'ownerApplicationsReviewLink', 'ownershipStatus', 'refreshButton',
  'projectLiquidityTitle', 'pageStatus', 'projectRows', 'emptyState',
  'verificationQueueSummary', 'paymentQueue', 'verifyPaymentButton', 'rulesTitle'
];

for (const id of requiredIds) {
  assert.match(
    html,
    new RegExp(`\\bid="${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`),
    `Required dashboard DOM ID must remain: ${id}`
  );
}

const idMatches = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
assert.equal(idMatches.length, new Set(idMatches).size, 'Dashboard HTML must not contain duplicate IDs');

// Existing scripts stay in their original order; Treasury is additive and
// loads after the payout modules but before the accordion controller.
const expectedScripts = [
  'js/core/environment-core.js?v=20260923-admin-owner1',
  'https://sdk.minepi.com/pi-sdk.js',
  'js/testnet-admin-auth.js?v=20260923-admin-owner1',
  'js/testnet-admin-owner-applications-link.js?v=20261030-phase4',
  'js/testnet-liquidity.js?v=20261026-auto-verify2',
  'js/testnet-liquidity-payment.js?v=20261102-admin-cancel1',
  'js/testnet-admin-dashboard.js?v=20261103-project-target1',
  'js/testnet-project-staking-stage-admin.js?v=20261104-stage-admin-v2',
  'js/testnet-project-staking-risk-admin.js?v=20261104-universal-risk-v1',
  'js/testnet-global-transaction-control-admin.js?v=20261106-global-controls-v1',
  'js/testnet-withdrawal-readiness-evidence-admin.js?v=20261215-withdrawal-evidence-v1',
  'js/testnet-withdrawal-readiness-payout-test-admin.js?v=20261216-stellar-readiness-test-v1',
  'js/testnet-treasury-admin.js?v=20261220-treasury-monitor-v1',
  'js/testnet-admin-dashboard-accordions.js?v=20261217-accordion-v1'
];
const actualScripts = [...html.matchAll(/<script\s+src="([^"]+)"\s*><\/script>/g)].map(match => match[1]);
assert.deepEqual(actualScripts, expectedScripts, 'Dashboard scripts, order and cache-busters must match the approved sequence');

const globalControlsIndex = actualScripts.indexOf('js/testnet-global-transaction-control-admin.js?v=20261106-global-controls-v1');
const withdrawalEvidenceIndex = actualScripts.indexOf('js/testnet-withdrawal-readiness-evidence-admin.js?v=20261215-withdrawal-evidence-v1');
const withdrawalPayoutIndex = actualScripts.indexOf('js/testnet-withdrawal-readiness-payout-test-admin.js?v=20261216-stellar-readiness-test-v1');
const treasuryIndex = actualScripts.indexOf('js/testnet-treasury-admin.js?v=20261220-treasury-monitor-v1');
const accordionIndex = actualScripts.indexOf('js/testnet-admin-dashboard-accordions.js?v=20261217-accordion-v1');
assert.ok(withdrawalEvidenceIndex > globalControlsIndex, 'Withdrawal evidence UI must load after Global Transaction Controls');
assert.ok(withdrawalPayoutIndex > withdrawalEvidenceIndex, 'Stellar readiness UI must load after the evidence gate');
assert.ok(treasuryIndex > withdrawalPayoutIndex, 'Treasury UI must load after existing withdrawal modules');
assert.ok(accordionIndex > treasuryIndex, 'Accordion controller must load after Treasury UI');

assert.match(treasuryUi, /test-albukhr-api\.onrender\.com\/admin\/treasury/);
assert.match(treasuryUi, /env\.isTestnet\(\)/);
assert.match(treasuryUi, /env\.getNetwork\(\)/);
assert.match(treasuryUi, /getSessionToken/);
assert.match(treasuryUi, /x-testnet-admin-session/);
assert.match(treasuryUi, /method:\s*'GET'/);
assert.match(treasuryUi, /WALLET BALANCE/);
assert.match(treasuryUi, /ALBUKHR TREASURY/);
assert.match(treasuryUi, /UNMATCHED/);
assert.doesNotMatch(treasuryUi, /supabase\.from|supabase\.rpc|localStorage|sessionStorage|Keypair\.fromSecret/,
  'Treasury UI must not write directly to Supabase, browser storage, or sign wallet transactions');

// Withdrawal evidence still uses the protected Testnet API and Super Admin gate.
assert.match(withdrawalEvidenceUi, /test\.albukhr\.com/);
assert.match(withdrawalEvidenceUi, /env\.isTestnet\(\)/);
assert.match(withdrawalEvidenceUi, /super_admin/);
for (const endpoint of ['/admin/withdrawal-readiness/status', '/admin/withdrawal-readiness/certify', '/admin/withdrawal-readiness/enablement']) {
  assert.ok(withdrawalEvidenceUi.includes(endpoint), `Withdrawal readiness endpoint must remain wired: ${endpoint}`);
}
assert.doesNotMatch(withdrawalEvidenceUi, /supabase\.from|supabase\.rpc|localStorage|sessionStorage/,
  'Evidence UI must not write directly to Supabase or browser storage');

// The one-time Stellar readiness test stays Testnet-gated and separately scoped.
assert.match(withdrawalPayoutUi, /test\.albukhr\.com/);
assert.match(withdrawalPayoutUi, /env\.isTestnet\(\)/);
assert.match(withdrawalPayoutUi, /sandbox:\s*true/);
assert.match(withdrawalPayoutUi, /withdrawal-readiness-test/);

// Accordion contract: visual-only, Testnet-only, accessible, and API-free.
assert.match(accordionUi, /test\.albukhr\.com/);
assert.match(accordionUi, /env\.isKnown\(\)/);
assert.match(accordionUi, /env\.isTestnet\(\)/);
assert.match(accordionUi, /env\.getNetwork\(\) === NETWORK/);
assert.match(accordionUi, /Project Ownership & Team Identity/);
assert.match(accordionUi, /Approved Project Liquidity/);
assert.match(accordionUi, /Pending Payment Verification/);
assert.match(accordionUi, /ALBUKHR TREASURY/);
assert.match(accordionUi, /Liquidity Readiness Rules/);
assert.match(accordionUi, /Global Withdrawals · Readiness Evidence Gate/);
assert.match(accordionUi, /One-time Stellar SDK Withdrawal Readiness Test/);
assert.match(accordionUi, /Recent Global Control Audit/);
assert.match(accordionUi, /makeAccordion\(global, 'Global Testnet Transaction Control', true\)/,
  'Global Testnet Transaction Control must be expanded initially');
assert.match(accordionUi, /aria-expanded/);
assert.match(accordionUi, /aria-controls/);
assert.match(accordionUi, /MutationObserver/);
assert.match(accordionUi, /albukhr-admin-accordion-open/);
assert.doesNotMatch(accordionUi, /fetch\s*\(|supabase\.|localStorage|sessionStorage/,
  'Accordion controller must not call APIs, access Supabase or browser storage');

// Keep the existing stylesheets and Testnet document boundary unchanged.
assert.match(html, /href="css\/testnet\.css"/);
assert.match(html, /href="css\/testnet-admin\.css"/);
assert.match(html, /href="css\/testnet-admin-dashboard-ux\.css\?v=20261111-admin-uiux1"/);
assert.match(html, /<body\b[^>]*data-page="testnet-admin-dashboard"/);
assert.match(html, /data-network="testnet"/);

assert.equal((html.match(/class="panel action-panel payment-verification-panel"/g) || []).length, 1,
  'Exactly one payment verification panel must exist');
assert.match(html, /id="paymentVerifyTitle"/);
assert.match(html, /id="verificationQueueSummary"/);
assert.match(html, /id="paymentQueue"/);
assert.match(html, /id="verifyPaymentButton"/);
assert.doesNotMatch(html, /<section[^>]*class="panel action-panel"[^>]*>\s*<section/,
  'Payment verification must not contain a duplicate nested panel');

assert.match(html, /<main class="admin-main">/);
assert.match(html, /<section class="panel rules-panel" aria-labelledby="rulesTitle">/);
assert.match(html, /id="rulesTitle"/);

// Lightweight HTML nesting and direct-parent validator.
const voidTags = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const tokens = html.match(/<!--[\\s\\S]*?-->|<\\/?[A-Za-z][^>]*>/g) || [];
const stack = [];
const directParents = new Map();
for (const token of tokens) {
  if (token.startsWith('<!--') || /^<!/i.test(token)) continue;
  const closing = token.match(/^<\\/\\s*([A-Za-z][\\w:-]*)\\s*>$/);
  if (closing) {
    const name = closing[1].toLowerCase();
    assert.equal(stack.at(-1), name,
      `Misnested HTML closing tag </${name}>; current open element is <${stack.at(-1) || 'none'}>`);
    stack.pop();
    continue;
  }
  const opening = token.match(/^<\\s*([A-Za-z][\\w:-]*)\\b([^>]*)>$/);
  if (!opening) continue;
  const name = opening[1].toLowerCase();
  const attrs = opening[2];
  if (name === 'section' && /class="[^"]*\\brules-panel\\b/.test(attrs)) directParents.set('rules-panel', stack.at(-1));
  if (name === 'section' && /class="[^"]*\\bpayment-verification-panel\\b/.test(attrs)) directParents.set('payment-verification-panel', stack.at(-1));
  if (!voidTags.has(name) && !/\\/\\s*>$/.test(token)) stack.push(name);
}
assert.deepEqual(stack, [], 'All HTML elements must be properly closed');
assert.equal(directParents.get('rules-panel'), 'main', 'Rules Panel must remain a direct child of main');
assert.equal(directParents.get('payment-verification-panel'), 'main', 'Payment Verification must remain a direct child of main');

assert.match(css, /body\[data-page="testnet-admin-dashboard"\]/);
assert.match(css, /#albukhrTestnetStakingStageManager/);
assert.match(css, /#albukhrTestnetStakingRiskControls/);
assert.match(css, /#albukhrTestnetGlobalTransactionControls/);
assert.doesNotMatch(css, /display\s*:\s*none\b/i);
assert.doesNotMatch(css, /visibility\s*:\s*hidden\b/i);
assert.doesNotMatch(css, /pointer-events\s*:\s*none\b/i);
const cssWithoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
assert.equal((cssWithoutComments.match(/\{/g) || []).length, (cssWithoutComments.match(/\}/g) || []).length,
  'Dashboard UX CSS braces must be balanced');

assert.match(html, /Testnet only/);
assert.match(html, /No Mainnet investment or transaction records are read or changed/);
assert.match(html, /Failed checks remain pending and do not count/);
assert.match(html, /Only projects with <b>approved<\/b> status/);
assert.match(html, /100 PI is the global minimum floor/);

const checks = {
  required_dom_ids: requiredIds.length,
  unique_dom_ids: true,
  all_admin_script_references_and_order: true,
  treasury_ui_testnet_auth_and_read_only_contract: true,
  withdrawal_evidence_testnet_super_admin_and_api_only: true,
  stellar_readiness_testnet_sandbox_guard: true,
  accordion_sections_accessible_and_testnet_only: true,
  accordion_presentation_has_no_api_or_storage_access: true,
  payment_panel_structure: true,
  rules_panel_module_anchor: true,
  html_nesting: true,
  dashboard_css_scope: true,
  no_hidden_admin_modules_in_base_css: true,
  security_and_financial_notices: true,
  network_calls: false,
  database_writes: false
};

console.log(JSON.stringify({
  suite: 'ALBUKHR Testnet Admin Dashboard UI Regression',
  checks,
  result: 'PASS'
}, null, 2));
