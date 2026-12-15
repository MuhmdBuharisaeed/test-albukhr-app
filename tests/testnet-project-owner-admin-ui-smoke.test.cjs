"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
function readFile(relativePath) {
  const filePath = path.join(root, relativePath);
  assert.ok(fs.existsSync(filePath), `Required file is missing: ${relativePath}`);
  return fs.readFileSync(filePath, "utf8");
}
function countMatches(text, pattern) {
  return Array.from(text.matchAll(pattern)).length;
}
function checkHtmlNesting(html) {
  const voidTags = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
  const stack = [];
  const tokenPattern = /<!--[\s\S]*?-->|<![^>]*>|<\/?([a-zA-Z][\w:-]*)\b[^>]*>/g;
  let match;
  while ((match = tokenPattern.exec(html)) !== null) {
    const token = match[0];
    if (token.startsWith("<!--") || token.startsWith("<!")) continue;
    const tag = match[1].toLowerCase();
    if (/^<\//.test(token)) {
      const open = stack.pop();
      assert.equal(open, tag, `HTML tag nesting mismatch: closing </${tag}> but expected </${open || "none"}>`);
    } else if (!/\/\s*>$/.test(token) && !voidTags.has(tag)) stack.push(tag);
  }
  assert.deepEqual(stack, [], `Unclosed HTML tags: ${stack.join(", ")}`);
}
function checkCssBraces(css) {
  const source = css.replace(/\/\*[\s\S]*?\*\//g, "");
  let depth = 0;
  for (const char of source) {
    if (char === "{") depth++;
    if (char === "}") depth--;
    assert.ok(depth >= 0, "CSS has an unexpected closing brace");
  }
  assert.equal(depth, 0, "CSS braces are not balanced");
}

const html = readFile("project-owner-admin.html");
const baseCssPath = path.join(root, "css", "testnet-project-owner-admin-ux.css");
const baseCss = fs.existsSync(baseCssPath) ? fs.readFileSync(baseCssPath, "utf8") : null;
const autofillCss = readFile("css/testnet-project-owner-admin-autofill.css");

const requiredIds = [
  "logoutButton", "adminEmail", "adminRoles", "approvedCount", "assignedCount",
  "unassignedCount", "verifiedCount", "refreshIdentityLinkQueue", "identityLinkTitle",
  "identityLinkStatus", "identityLinkQueue", "ownershipTitle", "refreshButton",
  "pageStatus", "projectCards", "emptyState", "historyTitle", "historyRows", "historyEmpty"
];
const foundIds = Array.from(html.matchAll(/\bid=["']([^"']+)["']/g), match => match[1]);
for (const id of requiredIds) {
  assert.ok(foundIds.includes(id), `Required DOM ID is missing: ${id}`);
  assert.equal(foundIds.filter(value => value === id).length, 1, `DOM ID must be unique: ${id}`);
}
assert.match(html, /<body\b[^>]*data-page=["']testnet-project-owner-admin["']/i);
assert.match(html, /data-network=["']testnet["']/i);
assert.match(html, /Ownership source of truth/i);
assert.match(html, /projects\.owner_user_id/);
assert.match(html, /written to the Testnet audit history/i);
assert.match(html, /Server enforced/);
assert.match(html, /SUPER ADMIN/);

const expectedScripts = [
  "js/core/environment-core.js?v=20260923-owneradmin1",
  "js/testnet-admin-auth.js?v=20260923-owneradmin1",
  "js/testnet-project-owner-admin.js?v=20261215-owner-autofill1",
  "js/testnet-project-owner-identity-links-admin.js?v=20261102-identity-links1"
];
const foundScripts = Array.from(html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>\s*<\/script>/gi), match => match[1]);
assert.deepEqual(foundScripts, expectedScripts, "Script references, cache-busters, or order changed");
assert.equal(countMatches(html, /<script\b/gi), expectedScripts.length, "Unexpected script element added");
assert.equal(countMatches(html, /<script\b[^>]*\bsrc=/gi), expectedScripts.length, "Unexpected inline script or missing external script");

const expectedStylesheets = [
  "css/testnet.css",
  "css/testnet-admin.css",
  "css/testnet-project-owner-admin.css?v=20261102-identity-links1",
  "css/testnet-project-owner-admin-ux.css?v=20261111-owner-uiux1",
  "css/testnet-project-owner-admin-autofill.css?v=20261215-owner-autofill1"
];
const foundStylesheets = Array.from(html.matchAll(/<link\b[^>]*\brel=["']stylesheet["'][^>]*\bhref=["']([^"']+)["'][^>]*>/gi), match => match[1]);
assert.deepEqual(foundStylesheets, expectedStylesheets, "Stylesheet references or order changed");
assert.match(html, /id=["']identityLinkQueue["'][^>]*class=["']identity-link-queue["']/);
assert.match(html, /id=["']projectCards["'][^>]*class=["']owner-project-list["']/);
assert.match(html, /class=["']table-wrap["']/);
assert.match(html, /class=["']history-table["']/);
checkHtmlNesting(html);

for (const css of [baseCss, autofillCss].filter(Boolean)) {
  assert.match(css, /body\[data-page=["']testnet-project-owner-admin["']\]/);
  assert.doesNotMatch(css, /display\s*:\s*none\s*;/i, "UI CSS must not hide admin modules or controls");
  assert.doesNotMatch(css, /visibility\s*:\s*hidden\s*;/i, "UI CSS must not hide admin modules or controls");
  assert.doesNotMatch(css, /pointer-events\s*:\s*none\s*;/i, "UI CSS must not disable admin controls");
  checkCssBraces(css);
}
if (baseCss) {
  assert.match(baseCss, /@media\s*\(max-width:\s*520px\)/);
  assert.match(baseCss, /:focus-visible/);
  assert.match(baseCss, /prefers-reduced-motion/);
}
assert.match(autofillCss, /owner-candidate-field select/);
assert.match(autofillCss, /owner-identity-status/);
assert.match(autofillCss, /owner-field-auto input\[readonly\]/);

console.log("PASS: Testnet Project Ownership Admin page structure and Testnet/Super Admin disclosure");
console.log(`PASS: ${requiredIds.length} existing DOM IDs remain present and unique`);
console.log("PASS: New owner auto-fill script and additive stylesheet are versioned and loaded in order");
console.log("PASS: Identity-link panel, ownership history, and existing modules remain present");
console.log("PASS: Additive CSS is page-scoped, structurally valid, and does not hide/disable controls");
