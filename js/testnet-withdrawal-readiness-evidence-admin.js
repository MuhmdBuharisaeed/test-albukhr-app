/* ALBUKHR Testnet Super Admin — Withdrawal Readiness Evidence add-on v1 */
(function (window, document) {
  'use strict';

  if (window.AlbukhrTestnetWithdrawalEvidenceAdminLoaded) return;
  window.AlbukhrTestnetWithdrawalEvidenceAdminLoaded = true;

  var API_BASE = 'https://test-albukhr-api.onrender.com/staking';
  var HOST = 'test.albukhr.com';
  var NETWORK = 'testnet';
  var AUTH = window.AlbukhrTestnetAdminAuth;
  var ROOT_ID = 'albukhrTestnetWithdrawalEvidenceCard';
  var PARENT_ID = 'albukhrTestnetGlobalTransactionControls';
  var busy = false;
  var observer = null;

  function clean(value) {
    return String(value == null ? '' : value).trim();
  }

  function create(tag, className, value) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (value != null) node.textContent = String(value);
    return node;
  }

  function environment() {
    var env = window.ALBukhrEnvironment;
    if (!env || typeof env.isKnown !== 'function' ||
        typeof env.isTestnet !== 'function' ||
        typeof env.getNetwork !== 'function') {
      throw new Error('TESTNET_ENVIRONMENT_UNAVAILABLE');
    }
    if (!env.isKnown() || !env.isTestnet() || env.getNetwork() !== NETWORK) {
      throw new Error('INVALID_TESTNET_ENVIRONMENT');
    }
    var host = clean(typeof env.getHostname === 'function'
      ? env.getHostname()
      : window.location.hostname).toLowerCase();
    if (host !== HOST) throw new Error('TESTNET_ADMIN_AUTH_HOST_REQUIRED');
  }

  function requireSuperAdmin(session) {
    var roles = session && session.admin && Array.isArray(session.admin.roles)
      ? session.admin.roles : [];
    if (!roles.some(function (role) {
      return clean(role).toLowerCase() === 'super_admin';
    })) throw new Error('GLOBAL_TRANSACTION_CONTROL_SUPER_ADMIN_REQUIRED');
  }

  function addStyles() {
    if (document.getElementById(ROOT_ID + 'Styles')) return;
    var style = create('style');
    style.id = ROOT_ID + 'Styles';
    style.textContent = `
      #${ROOT_ID}{grid-column:1/-1;border:1px solid #d8e4dc;border-radius:12px;padding:14px;background:#fbfefc;min-width:0}
      #${ROOT_ID} h3{margin:0 0 8px;font-size:1rem}
      #${ROOT_ID} .withdrawal-evidence-state{font-weight:800;font-size:1.05rem;margin:8px 0}
      #${ROOT_ID} .withdrawal-evidence-state.active{color:#137344}
      #${ROOT_ID} .withdrawal-evidence-state.paused{color:#92610e}
      #${ROOT_ID} .withdrawal-evidence-list{padding:0;margin:10px 0;list-style:none;display:grid;gap:7px}
      #${ROOT_ID} .withdrawal-evidence-list li{font-size:12px;line-height:1.45;border-top:1px solid #e7eee9;padding-top:7px;overflow-wrap:anywhere}
      #${ROOT_ID} .withdrawal-evidence-list b{display:block;font-size:11px}
      #${ROOT_ID} .withdrawal-evidence-list .pass b{color:#137344}
      #${ROOT_ID} .withdrawal-evidence-list .blocked b{color:#a33a2d}
      #${ROOT_ID} .withdrawal-evidence-actions{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}
      #${ROOT_ID} button{border:0;border-radius:8px;padding:9px 12px;background:#0f7a3d;color:#fff;font-weight:800;cursor:pointer}
      #${ROOT_ID} button.secondary{background:#8d2d2d}
      #${ROOT_ID} button:disabled{opacity:.45;cursor:not-allowed}
      #${ROOT_ID} details{margin-top:12px;border-top:1px solid #e0e9e3;padding-top:10px}
      #${ROOT_ID} summary{cursor:pointer;font-weight:800}
      #${ROOT_ID} .evidence-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin-top:10px}
      #${ROOT_ID} .evidence-form label{display:grid;gap:4px;font-size:11px;font-weight:700;min-width:0}
      #${ROOT_ID} .evidence-form input,#${ROOT_ID} .evidence-form select{box-sizing:border-box;width:100%;min-width:0;border:1px solid #bdcec2;border-radius:7px;padding:8px;background:#fff;color:#203329}
      #${ROOT_ID} .evidence-form .full{grid-column:1/-1}
      #${ROOT_ID} .evidence-note{font-size:11px;line-height:1.5;color:#6b786f;margin:8px 0}
      #${ROOT_ID} .evidence-message{font-size:12px;line-height:1.5;margin:8px 0;white-space:pre-wrap;overflow-wrap:anywhere}
      #${ROOT_ID} .evidence-message.error{color:#9a2f25}
      @media(max-width:640px){#${ROOT_ID} .evidence-form{grid-template-columns:1fr}}
    `;
    document.head.appendChild(style);
  }

  function api(path, payload) {
    environment();
    var allowed = [
      '/admin/withdrawal-readiness/status',
      '/admin/withdrawal-readiness/certify',
      '/admin/withdrawal-readiness/enablement'
    ];
    if (allowed.indexOf(path) === -1) throw new Error('WITHDRAWAL_READINESS_API_PATH_NOT_ALLOWED');
    if (!AUTH || typeof AUTH.getSessionToken !== 'function') throw new Error('TESTNET_ADMIN_AUTH_UNAVAILABLE');
    var token = clean(AUTH.getSessionToken());
    if (!token) throw new Error('TESTNET_ADMIN_SESSION_REQUIRED');

    return fetch(API_BASE + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'x-testnet-admin-session': token
      },
      body: JSON.stringify(payload || {})
    }).then(function (response) {
      return response.json().catch(function () { return null; }).then(function (body) {
        if (!response.ok || !body || body.success !== true || body.network !== NETWORK) {
          throw new Error(clean(body && (body.message || body.error)) || 'WITHDRAWAL_READINESS_REQUEST_FAILED');
        }
        return body;
      });
    });
  }

  function getHostGrid() {
    var parent = document.getElementById(PARENT_ID);
    return parent && parent.querySelector('.global-control-content .global-control-grid');
  }

  function ensureCard() {
    var grid = getHostGrid();
    if (!grid) return null;
    var card = document.getElementById(ROOT_ID);
    if (card && card.parentNode === grid) return card;
    if (card) card.remove();
    card = create('article');
    card.id = ROOT_ID;
    card.appendChild(create('h3', '', 'Global Withdrawals · Readiness Evidence Gate'));
    card.appendChild(create('div', 'evidence-message', 'Loading Testnet readiness evidence…'));
    grid.appendChild(card);
    return card;
  }

  function renderChecks(checks) {
    var list = create('ul', 'withdrawal-evidence-list');
    (Array.isArray(checks) ? checks : []).forEach(function (item) {
      var li = create('li', item.ready ? 'pass' : 'blocked');
      li.appendChild(create('b', '', (item.ready ? 'PASS · ' : 'BLOCKED · ') + clean(item.label)));
      li.appendChild(create('span', '', clean(item.detail)));
      list.appendChild(li);
    });
    return list;
  }

  function addField(form, labelText, name, placeholder, full) {
    var label = create('label', full ? 'full' : '', labelText);
    var input = create('input');
    input.name = name;
    input.type = 'text';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.placeholder = placeholder;
    input.required = true;
    label.appendChild(input);
    form.appendChild(label);
    return input;
  }

  function renderForm(card) {
    var details = create('details');
    details.appendChild(create('summary', '', 'Certify reviewed Testnet evidence (Super Admin)'));
    details.appendChild(create('p', 'evidence-note', 'Ka tabbatar da ainihin Pi Testnet transaction da takardar shaida kafin cike wannan fom. Mock/CI-only tests ba su isa ba. Ana buƙatar commit SHA na frontend da API da SHA-256 na evidence artifact/manifest. Kada a saka bayanan sirri ko wallet secret.'));

    var form = create('form', 'evidence-form');
    var keyLabel = create('label', 'full', 'Evidence category');
    var keySelect = create('select');
    keySelect.name = 'evidenceKey';
    [
      ['u2a_fee_payment', 'U2A fee payment'],
      // Keep the historical database key; the actual payout rail is Stellar SDK.
      ['a2u_payout', 'Stellar SDK payout'],
      ['reconciliation', 'Payout reconciliation']
    ].forEach(function (pair) {
      var option = create('option', '', pair[1]);
      option.value = pair[0];
      keySelect.appendChild(option);
    });
    keyLabel.appendChild(keySelect);
    form.appendChild(keyLabel);

    addField(form, 'Test-run reference', 'testRunReference', 'Testnet test run / audit ID');
    addField(form, 'Frontend commit SHA (40 hex)', 'frontendCommitSha', '40-character Git commit SHA');
    addField(form, 'API commit SHA (40 hex)', 'apiCommitSha', '40-character Git commit SHA');
    addField(form, 'Actual Pi Testnet transaction reference', 'testnetTransactionReference', 'Real payment / payout transaction reference', true);
    addField(form, 'Evidence artifact reference', 'evidenceReference', 'Immutable link / file reference', true);
    addField(form, 'Evidence SHA-256 (64 hex)', 'evidenceSha256', '64-character SHA-256 digest', true);

    var submit = create('button', 'full', 'Certify selected evidence');
    submit.type = 'submit';
    form.appendChild(submit);

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (busy) return;
      var fields = new FormData(form);
      var payload = {
        evidenceKey: clean(fields.get('evidenceKey')),
        testRunReference: clean(fields.get('testRunReference')),
        frontendCommitSha: clean(fields.get('frontendCommitSha')),
        apiCommitSha: clean(fields.get('apiCommitSha')),
        testnetTransactionReference: clean(fields.get('testnetTransactionReference')),
        evidenceReference: clean(fields.get('evidenceReference')),
        evidenceSha256: clean(fields.get('evidenceSha256'))
      };
      if (!window.confirm('Certify this evidence as reviewed real Pi Testnet proof?\n\nThis action is audited and is only permitted while Withdrawals are paused.')) return;
      busy = true;
      submit.disabled = true;
      setMessage(card, 'Submitting evidence for database validation…', false);
      var reloadAfterSubmit = false;
      try {
        await api('/admin/withdrawal-readiness/certify', payload);
        setMessage(card, 'Evidence certification recorded. Reloading status…', false);
        form.reset();
        reloadAfterSubmit = true;
      } catch (error) {
        setMessage(card, clean(error && error.message) || 'Evidence certification failed. No success is assumed.', true);
      } finally {
        busy = false;
        submit.disabled = false;
        if (reloadAfterSubmit) await load();
      }
    });

    details.appendChild(form);
    card.appendChild(details);
  }

  function setMessage(card, message, isError) {
    var node = card && card.querySelector('.evidence-message');
    if (!node) return;
    node.textContent = clean(message);
    node.classList.toggle('error', Boolean(isError));
  }

  async function changeEnabled(enabled) {
    if (busy) return;
    var action = enabled ? 'ACTIVATE' : 'PAUSE';
    var explanation = enabled
      ? 'This requires the three certified real Testnet proofs, active Treasury, configured Pi API and validated Testnet payout wallet. The database will recheck every gate.'
      : 'Pausing blocks new withdrawal creation/claims. Fee recovery, reconciliation and settlement of already-processing withdrawals remain available.';
    if (!window.confirm(action + ' Global Testnet Withdrawals?\n\n' + explanation)) return;
    var reason = window.prompt('Enter the Super Admin audit reason (10–500 characters):', '');
    if (reason === null) return;
    reason = clean(reason);
    if (reason.length < 10 || reason.length > 500) {
      var card = document.getElementById(ROOT_ID);
      setMessage(card, 'Reason must contain 10–500 characters. No change was made.', true);
      return;
    }

    busy = true;
    var card = document.getElementById(ROOT_ID);
    setMessage(card, action + ' request submitted…', false);
    try {
      await api('/admin/withdrawal-readiness/enablement', { enabled: enabled, reason: reason });
      setMessage(card, 'Database accepted the request. Reloading verified Testnet state…', false);
    } catch (error) {
      setMessage(card, clean(error && error.message) || 'Withdrawals control request failed. No success is assumed.', true);
    } finally {
      busy = false;
      await load();
    }
  }

  async function load() {
    if (busy) return;
    var card = ensureCard();
    if (!card) return;
    try {
      environment();
      if (!AUTH || typeof AUTH.requireAdmin !== 'function') throw new Error('TESTNET_ADMIN_AUTH_UNAVAILABLE');
      var session = await AUTH.requireAdmin({ redirectOnFailure: false });
      if (!session) throw new Error('TESTNET_ADMIN_SESSION_REQUIRED');
      requireSuperAdmin(session);
      var result = await api('/admin/withdrawal-readiness/status', {});
      var state = result.withdrawals;
      card.replaceChildren();
      card.appendChild(create('h3', '', 'Global Withdrawals · Readiness Evidence Gate'));
      var enabled = state.enabled === true;
      card.appendChild(create('div', 'withdrawal-evidence-state ' + (enabled ? 'active' : 'paused'), enabled ? 'ACTIVE' : 'PAUSED'));
      card.appendChild(create('div', 'evidence-message', ''));
      card.appendChild(renderChecks(state.checks));
      var actions = create('div', 'withdrawal-evidence-actions');
      if (enabled) {
        var pause = create('button', 'secondary', 'Pause Withdrawals');
        pause.type = 'button';
        pause.addEventListener('click', function () { changeEnabled(false); });
        actions.appendChild(pause);
      } else {
        var activate = create('button', '', 'Activate Withdrawals');
        activate.type = 'button';
        activate.disabled = state.can_enable !== true;
        activate.addEventListener('click', function () { changeEnabled(true); });
        actions.appendChild(activate);
      }
      var refresh = create('button', '', 'Refresh evidence status');
      refresh.type = 'button';
      refresh.addEventListener('click', load);
      actions.appendChild(refresh);
      card.appendChild(actions);
      card.appendChild(create('p', 'evidence-note', 'Withdrawals remain OFF until U2A fee payment, Stellar SDK payout and payout reconciliation have all been completed on Pi Testnet and independently reviewed. The database rechecks all readiness conditions before activation. Pausing does not block recovery or settlement of existing processing obligations.'));
      renderForm(card);
    } catch (error) {
      card.replaceChildren();
      card.appendChild(create('h3', '', 'Global Withdrawals · Readiness Evidence Gate'));
      card.appendChild(create('div', 'evidence-message error', clean(error && error.message) || 'Could not load Testnet withdrawal evidence status.'));
    }
  }

  function mount() {
    var grid = getHostGrid();
    if (!grid) return;
    addStyles();
    var card = ensureCard();
    if (card && !card.dataset.loaded) {
      card.dataset.loaded = '1';
      load();
    }
  }

  function init() {
    try { environment(); } catch (_) { return; }
    if (typeof MutationObserver === 'undefined') return;
    observer = new MutationObserver(mount);
    observer.observe(document.body, { childList: true, subtree: true });
    mount();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})(window, document);
