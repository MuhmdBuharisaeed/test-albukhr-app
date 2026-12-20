'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(
  path.join(__dirname, '..', 'js', 'testnet-treasury-admin.js'),
  'utf8'
);

assert.match(source, /test-albukhr-api\.onrender\.com\/admin\/treasury/);
assert.match(source, /HOST = 'test\.albukhr\.com'/);
assert.match(source, /NETWORK = 'testnet'/);
assert.match(source, /getSessionToken\(\)/);
assert.match(source, /'x-testnet-admin-session': token/);
assert.match(source, /api\('\/summary'\)/);
assert.match(source, /API_BASE \+ '\/transactions' \+ query/);
assert.match(source, /method: 'GET'/);
assert.match(source, /permissions\.read_only !== true/);
assert.match(source, /permissions\.can_send !== false/);
assert.match(source, /permissions\.can_sign !== false/);
assert.match(source, /UNMATCHED/i);
assert.match(source, /No matching Testnet Supabase transaction reference was found/);
assert.doesNotMatch(source, /method:\s*'POST'/);
assert.doesNotMatch(source, /method:\s*'PUT'/);
assert.doesNotMatch(source, /method:\s*'PATCH'/);
assert.doesNotMatch(source, /method:\s*'DELETE'/);
assert.doesNotMatch(source, /WALLET_PRIVATE_SEED|Keypair\.fromSecret/);

console.log(JSON.stringify({
  suite: 'albukhr-treasury-admin-static',
  testnet_host_guard: true,
  admin_session_header: true,
  balance_endpoint: true,
  transaction_history_endpoint: true,
  read_only_contract: true,
  unmatched_visible: true,
  wallet_signing: false,
  write_methods: false,
  result: 'PASS'
}, null, 2));
