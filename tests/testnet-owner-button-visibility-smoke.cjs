'use strict';

// Read-only contract test for the Testnet Project Owner header control.
// It validates visibility behavior, CSS hidden-state handling, and the
// existing Testnet API route. It performs no network calls or database writes.

const fs = require('node:fs');
const assert = require('node:assert/strict');

const index = fs.readFileSync('index.html', 'utf8');
const bridge = fs.readFileSync('js/testnet-project-owner-bridge.js', 'utf8');
const css = fs.readFileSync('css/testnet-project-owner-bridge.css', 'utf8');

assert.match(index, /js\/testnet-project-owner-bridge\.js\?v=20261218-owner-visibility2/,
  'Home page must load the owner visibility bridge with a fresh cache-buster');
assert.match(index, /css\/testnet-project-owner-bridge\.css\?v=20261218-owner-visibility2/,
  'Home page must load the owner visibility CSS with a fresh cache-buster');

// The owner control and its wrapper start hidden until Testnet ownership returns.
assert.match(bridge, /controlWrap\.hidden = true/);
assert.match(bridge, /trigger\.hidden = true/);

// No Testnet-owned projects means both the button and its wrapper stay hidden.
assert.match(bridge, /if \(!ownedProjects\.length\) \{[\s\S]*?trigger\.hidden = true;[\s\S]*?wrap\.hidden = true;[\s\S]*?return;/);
assert.match(bridge, /wrap\.hidden = false;[\s\S]*?trigger\.hidden = false;/,
  'A confirmed project should reveal the owner control');

// Missing auth/session/token, failed API response, and exceptions all fail closed.
assert.match(bridge, /if \(!auth \|\|[\s\S]*?renderProjectControl\(\[\]\);|renderProjectControl\(\[\]\);[\s\S]*?if \(!auth/);
assert.match(bridge, /if \(!session\) \{\s*renderProjectControl\(\[\]\);/);
assert.match(bridge, /if \(!token\) \{\s*renderProjectControl\(\[\]\);/);
assert.match(bridge, /if \(!response\.ok\) \{\s*renderProjectControl\(\[\]\);/);
assert.match(bridge, /\} catch \(error\) \{[\s\S]*?renderProjectControl\(\[\]\);/);

// Preserve the existing Testnet-only Owner API/mirror; no direct Mainnet lookup.
assert.match(bridge, /functions\/v1\/testnet-project-owner/);
assert.doesNotMatch(bridge, /https:\/\/app\.albukhr\.com|mainnet-project-owner/i);

// Hidden wrapper/button must remain hidden despite the display:inline-flex rules.
assert.match(css, /\.testnet-owner-control-wrap\[hidden\][\s\S]*?display:\s*none\s*!important/);
assert.match(css, /\.testnet-owner-page-button\[hidden\][\s\S]*?display:\s*none\s*!important/);

// Existing multi-project behavior is retained.
assert.match(bridge, /Project Owner \(" \+ ownedProjects\.length \+ "\)/);
assert.match(bridge, /Choose a project/);
assert.match(bridge, /project-owner\.html\?project=/);

// No auth, payment, sync, or Dock Navigation implementation is added here.
assert.doesNotMatch(bridge, /Pi\.authenticate|Pi\.createPayment|Pi\.openPayment/);
assert.doesNotMatch(bridge, /localStorage|sessionStorage/);
assert.match(index, /<nav class="dock-nav" aria-label="Primary navigation">/);
assert.match(index, /<span>Home<\/span>/);
assert.match(index, /<span>Investor<\/span>/);
assert.match(index, /<span>Marketplace<\/span>/);

console.log('PASS: Testnet Project Owner control starts hidden');
console.log('PASS: No-project and failed-lookup paths hide the button and wrapper');
console.log('PASS: One or more confirmed Testnet projects reveal the control');
console.log('PASS: Existing Testnet API/mirror and multi-project selection are retained');
console.log('PASS: Dock Navigation, payment logic, and browser storage are untouched');
