/* ALBUKHR Testnet Super Admin — one-time Stellar Withdrawal Readiness Test.
 * This tool is isolated from investor withdrawal/staking pages.
 * It never enables global withdrawals and never stores Pi tokens in browser storage.
 */
(function (window, document) {
  'use strict';

  if (window.AlbukhrTestnetWithdrawalReadinessPayoutTestLoaded) return;
  window.AlbukhrTestnetWithdrawalReadinessPayoutTestLoaded = true;

  var HOST = 'test.albukhr.com';
  var NETWORK = 'testnet';
  var AMOUNT = 5.0;
  var FEE = 0.01;
  var API_BASE = 'https://test-albukhr-api.onrender.com/staking/admin/withdrawal-readiness-test';
  var PARENT_ID = 'albukhrTestnetGlobalTransactionControls';
  var ROOT_ID = 'albukhrTestnetWithdrawalReadinessPayoutTest';
  var AUTH = window.AlbukhrTestnetAdminAuth;
  var busy = false;
  var observer = null;
  var piInitialized = false;
  var piInitPromise = null;
  var piAuthPromise = null;
  var piAuth = null;
  var current = { run: null, assessment: null };

  function clean(value) { return String(value == null ? '' : value).trim(); }

  function environment() {
    var env = window.ALBukhrEnvironment;
    var host = clean(window.location && window.location.hostname).toLowerCase();
    if (host !== HOST || !env || typeof env.isKnown !== 'function' ||
        typeof env.isTestnet !== 'function' || typeof env.getNetwork !== 'function' ||
        !env.isKnown() || !env.isTestnet() || env.getNetwork() !== NETWORK) {
      throw new Error('INVALID_TESTNET_ENVIRONMENT');
    }
  }

  function adminToken() {
    if (!AUTH || typeof AUTH.getSessionToken !== 'function') throw new Error('TESTNET_ADMIN_AUTH_UNAVAILABLE');
    var token = clean(AUTH.getSessionToken());
    if (!token) throw new Error('TESTNET_ADMIN_SESSION_REQUIRED');
    return token;
  }

  async function requireSuperAdmin() {
    environment();
    if (!AUTH || typeof AUTH.requireAdmin !== 'function') throw new Error('TESTNET_ADMIN_AUTH_UNAVAILABLE');
    var session = await AUTH.requireAdmin({ redirectOnFailure: false });
    var roles = session && session.admin && Array.isArray(session.admin.roles) ? session.admin.roles : [];
    if (!roles.some(function (role) { return clean(role).toLowerCase() === 'super_admin'; })) {
      throw new Error('GLOBAL_TRANSACTION_CONTROL_SUPER_ADMIN_REQUIRED');
    }
    adminToken();
    return session;
  }

  function piSdk() {
    if (!window.Pi || typeof window.Pi.init !== 'function' ||
        typeof window.Pi.authenticate !== 'function' ||
        typeof window.Pi.createPayment !== 'function') throw new Error('PI_SDK_UNAVAILABLE');
    return window.Pi;
  }

  async function initializePi() {
    environment();
    var pi = piSdk();
    if (piInitialized) return pi;
    if (piInitPromise) return piInitPromise;
    piInitPromise = Promise.resolve()
      .then(function () { return pi.init({ version: '2.0', sandbox: true }); })
      .then(function () { piInitialized = true; return pi; })
      .catch(function (error) { piInitPromise = null; throw error; });
    return piInitPromise;
  }

  async function apiRequest(path, body, includePiToken) {
    environment();
    var headers = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'x-testnet-admin-session': adminToken()
    };
    if (includePiToken) {
      if (!piAuth || !clean(piAuth.accessToken)) throw new Error('PI_ACCESS_TOKEN_REQUIRED');
      headers.Authorization = 'Bearer ' + clean(piAuth.accessToken);
    }
    var response = await fetch(API_BASE + '/' + clean(path).replace(/^\/+/, ''), {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(body || {})
    });
    var data = null;
    try { data = await response.json(); } catch (_) {}
    if (!response.ok || !data || data.success !== true || data.network !== NETWORK) {
      var error = new Error(clean(data && (data.error || data.message)) || 'READINESS_TEST_REQUEST_FAILED');
      error.status = response.status;
      error.body = data;
      throw error;
    }
    return data;
  }

  function paymentMetadata(payment) {
    return payment && payment.metadata && typeof payment.metadata === 'object' ? payment.metadata : {};
  }

  async function recoverIncompletePayment(payment) {
    var metadata = paymentMetadata(payment);
    if (metadata.readiness_test !== true ||
        clean(metadata.network).toLowerCase() !== NETWORK ||
        clean(metadata.action) !== 'outflow_fee' ||
        clean(metadata.source_type) !== 'other_external_outflow' ||
        !clean(metadata.fee_assessment_id)) return;
    var paymentId = clean(payment.identifier || payment.id);
    var assessmentId = clean(metadata.fee_assessment_id);
    if (!paymentId) return;
    var status = payment.status && typeof payment.status === 'object' ? payment.status : {};
    if (status.cancelled === true || status.user_cancelled === true) {
      await apiRequest('cancel', { paymentId: paymentId, assessmentId: assessmentId }, true);
      return;
    }
    var txid = clean(payment.transaction && (payment.transaction.txid || payment.transaction.tx_hash) || payment.txid);
    if (txid) await apiRequest('complete', { paymentId: paymentId, assessmentId: assessmentId, txid: txid }, true);
  }

  async function authenticatePi() {
    await requireSuperAdmin();
    if (piAuth && clean(piAuth.accessToken) && piAuth.user && clean(piAuth.user.uid)) return piAuth;
    if (piAuthPromise) return piAuthPromise;
    piAuthPromise = (async function () {
      var pi = await initializePi();
      var incomplete = [];
      var result = await pi.authenticate(['username', 'payments'], function (payment) {
        if (payment) incomplete.push(payment);
      });
      if (!result || !clean(result.accessToken) || !result.user || !clean(result.user.uid)) {
        throw new Error('PI_AUTH_RESULT_INVALID');
      }
      piAuth = {
        accessToken: clean(result.accessToken),
        user: { uid: clean(result.user.uid), username: clean(result.user.username) }
      };
      for (var i = 0; i < incomplete.length; i += 1) {
        try { await recoverIncompletePayment(incomplete[i]); }
        catch (error) {
          setMessage('Pi returned an incomplete payment. Use Refresh to re-check the run and follow the recovery instruction: ' +
            (clean(error && error.message) || 'FEE_PAYMENT_RECOVERY_REQUIRED'), true);
        }
      }
      return piAuth;
    })();
    try { return await piAuthPromise; }
    finally { piAuthPromise = null; }
  }

  function create(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = String(text);
    return node;
  }

  function addStyles() {
    if (document.getElementById(ROOT_ID + 'Styles')) return;
    var style = create('style');
    style.id = ROOT_ID + 'Styles';
    style.textContent = `
      #${ROOT_ID}{grid-column:1/-1;border:1px solid #d8e4dc;border-radius:12px;padding:14px;background:#fbfefc;min-width:0}
      #${ROOT_ID} h3{margin:0 0 8px;font-size:1rem}
      #${ROOT_ID} .readiness-test-warning{border-left:4px solid #b7791f;background:#fff8e8;padding:10px 12px;border-radius:7px;font-size:12px;line-height:1.55;margin:10px 0}
      #${ROOT_ID} .readiness-test-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:12px 0}
      #${ROOT_ID} .readiness-test-stat{padding:10px;border:1px solid #e0e9e3;border-radius:8px;min-width:0}
      #${ROOT_ID} .readiness-test-stat b{display:block;font-size:11px;color:#5d6b62;margin-bottom:4px}
      #${ROOT_ID} .readiness-test-stat strong{display:block;font-size:14px;overflow-wrap:anywhere}
      #${ROOT_ID} label{display:grid;gap:5px;font-size:12px;font-weight:700;margin:10px 0}
      #${ROOT_ID} input{box-sizing:border-box;width:100%;min-width:0;border:1px solid #bdcec2;border-radius:7px;padding:10px;background:#fff;color:#203329}
      #${ROOT_ID} .readiness-test-actions{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}
      #${ROOT_ID} .readiness-test-references{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:10px 0}
      #${ROOT_ID} .readiness-test-references label{margin:0;font-weight:600}
      #${ROOT_ID} .readiness-test-references input{font-size:11px;font-family:monospace}
      #${ROOT_ID} button{border:0;border-radius:8px;padding:9px 12px;background:#0f7a3d;color:#fff;font-weight:800;cursor:pointer}
      #${ROOT_ID} button.secondary{background:#4c6657}
      #${ROOT_ID} button.danger{background:#8d2d2d}
      #${ROOT_ID} button:disabled{opacity:.42;cursor:not-allowed}
      #${ROOT_ID} .readiness-test-message{font-size:12px;line-height:1.55;margin:10px 0;white-space:pre-wrap;overflow-wrap:anywhere}
      #${ROOT_ID} .readiness-test-message.error{color:#9a2f25}
      #${ROOT_ID} .readiness-test-message.success{color:#137344}
      #${ROOT_ID} .readiness-test-note{font-size:11px;line-height:1.5;color:#6b786f;margin:8px 0}
      #${ROOT_ID} .readiness-test-badge{display:inline-block;border-radius:20px;background:#edf3ee;padding:4px 9px;font-size:11px;font-weight:800}
      @media(max-width:640px){#${ROOT_ID} .readiness-test-grid,#${ROOT_ID} .readiness-test-references{grid-template-columns:1fr}}
    `;
    document.head.appendChild(style);
  }

  function getGrid() {
    var parent = document.getElementById(PARENT_ID);
    return parent && parent.querySelector('.global-control-content .global-control-grid');
  }

  function setMessage(message, isError, isSuccess) {
    var node = document.getElementById(ROOT_ID + 'Message');
    if (!node) return;
    node.textContent = clean(message);
    node.classList.toggle('error', Boolean(isError));
    node.classList.toggle('success', Boolean(isSuccess));
  }

  function setBusy(value) {
    busy = Boolean(value);
    var buttons = document.querySelectorAll('#' + ROOT_ID + ' button');
    buttons.forEach(function (button) {
      if (button.dataset.keepEnabled === 'true') return;
      button.disabled = busy || button.dataset.ready !== 'true';
    });
  }

  function apiButton(card, id, text, handler, className) {
    var button = create('button', className || '', text);
    button.id = id;
    button.type = 'button';
    button.disabled = true;
    button.dataset.ready = 'false';
    button.addEventListener('click', async function () {
      if (busy) return;
      setBusy(true);
      try { await handler(); }
      catch (error) { setMessage(clean(error && error.message) || 'Testnet readiness action failed. No success is assumed.', true); }
      finally { setBusy(false); await refreshStatus(false); }
    });
    card.appendChild(button);
    return button;
  }

  function ensureCard() {
    var grid = getGrid();
    if (!grid) return null;
    var existing = document.getElementById(ROOT_ID);
    if (existing && existing.parentNode === grid) return existing;
    if (existing) existing.remove();
    var card = create('article');
    card.id = ROOT_ID;
    card.appendChild(create('h3', '', 'One-time Stellar SDK Withdrawal Readiness Test'));
    card.appendChild(create('div', 'readiness-test-warning',
      'TESTNET ONLY · Super Admin only · This is not an investor withdrawal. It will not enable Global Withdrawals or change staking. The controlled test, when explicitly started, pays a separate 0.01 Pi U2A fee and sends exactly 5.00 Pi from ALBUKHR’s Testnet payout wallet to the destination entered below. Do not proceed until the destination is correct and the responsible administrator has approved the test.'
    ));
    var gridStats = create('div', 'readiness-test-grid');
    [['Treasury status','—'],['Investor withdrawals','—'],['Readiness run','Not prepared'],['Fee status','Not assessed'],['Payout status','Not sent'],['Destination','Not set']].forEach(function (pair, index) {
      var stat = create('div', 'readiness-test-stat');
      var label = create('b', '', pair[0]);
      var strong = create('strong', '', pair[1]);
      strong.id = ROOT_ID + 'Stat' + index;
      stat.appendChild(label); stat.appendChild(strong); gridStats.appendChild(stat);
    });
    card.appendChild(gridStats);
    var refs = create('div', 'readiness-test-references');
    [['Test run ID','RunId'],['U2A fee payment TXID','FeeTxid'],['Stellar payout TXID','PayoutTxid'],['Deterministic payout memo','Memo']].forEach(function (item) {
      var field = create('label', '', item[0]);
      var value = create('input');
      value.id = ROOT_ID + item[1];
      value.type = 'text';
      value.readOnly = true;
      value.autocomplete = 'off';
      value.spellcheck = false;
      field.appendChild(value);
      refs.appendChild(field);
    });
    card.appendChild(refs);
    var label = create('label', '', 'Pi Testnet receiving wallet (G-address)');
    var input = create('input');
    input.id = ROOT_ID + 'Wallet';
    input.type = 'text';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.placeholder = 'G… (55 characters after G)';
    label.appendChild(input);
    card.appendChild(label);
    var prepare = create('button', '', 'Prepare one-time 5 Pi readiness test');
    prepare.id = ROOT_ID + 'Prepare'; prepare.type = 'button'; prepare.disabled = true; prepare.dataset.ready = 'false';
    prepare.addEventListener('click', async function () {
      if (busy) return;
      var wallet = clean(input.value).toUpperCase();
      if (!/^G[A-Z2-7]{55}$/.test(wallet)) { setMessage('Enter a valid Pi Testnet G-address.', true); return; }
      if (!window.confirm('Prepare the ONE-TIME Testnet readiness run for exactly 5.00 Pi to:\n\n' + wallet + '\n\nThis binds the one-time test slot to this wallet. Check every character before continuing. No Pi is sent by this preparation step.')) return;
      input.value = wallet;
      input.readOnly = true;
      input.setAttribute('aria-readonly', 'true');
      setBusy(true);
      try {
        await authenticatePi();
        var result = await apiRequest('prepare', { walletAddress: wallet }, true);
        setMessage('Readiness test prepared. The 0.01 Pi fee is pending. No payout has been sent.', false, true);
        await refreshStatus(false, result);
      } catch (error) { setMessage(clean(error && error.message) || 'Could not prepare the Testnet readiness test.', true); }
      finally { setBusy(false); await refreshStatus(false); }
    });
    card.appendChild(prepare);

    var actions = create('div', 'readiness-test-actions');
    var pay = create('button', '', 'Pay 0.01 Pi Testnet fee');
    pay.id = ROOT_ID + 'PayFee'; pay.type = 'button'; pay.disabled = true; pay.dataset.ready = 'false';
    pay.addEventListener('click', async function () {
      if (!piAuth) {
        setBusy(true);
        try {
          await authenticatePi();
          setMessage('Pi identity connected and incomplete Testnet fee payments checked. Press the fee button again to open the 0.01 Pi payment.', false, true);
        } catch (error) { setMessage(clean(error && error.message) || 'Could not reconnect Pi identity.', true); }
        finally { setBusy(false); await refreshStatus(false); }
        return;
      }
      payFee().catch(function (error) { setMessage(clean(error && error.message) || 'Pi fee payment failed. Refresh before retrying.', true); });
    });
    actions.appendChild(pay);
    var payout = create('button', 'danger', 'Send 5.00 Pi Testnet payout');
    payout.id = ROOT_ID + 'Payout'; payout.type = 'button'; payout.disabled = true; payout.dataset.ready = 'false';
    payout.addEventListener('click', function () { sendPayout().catch(function (error) { setMessage(clean(error && error.message) || 'Payout did not return a confirmed result. Reconcile by memo; do not retry.', true); }); });
    actions.appendChild(payout);
    var reconcile = create('button', 'secondary', 'Reconcile by Stellar memo (no payment)');
    reconcile.id = ROOT_ID + 'Reconcile'; reconcile.type = 'button'; reconcile.disabled = true; reconcile.dataset.ready = 'false';
    reconcile.addEventListener('click', function () { reconcilePayout().catch(function (error) { setMessage(clean(error && error.message) || 'Reconciliation failed. No new payout was sent.', true); }); });
    actions.appendChild(reconcile);
    var refresh = create('button', 'secondary', 'Refresh status');
    refresh.id = ROOT_ID + 'Refresh'; refresh.type = 'button'; refresh.dataset.ready = 'true'; refresh.addEventListener('click', function () { refreshStatus(true); });
    actions.appendChild(refresh);
    card.appendChild(actions);
    card.appendChild(create('p', 'readiness-test-note',
      'Safety rules: one Testnet test slot only; fee must be completed and verified before payout; payout is fixed at 5.00 Pi; uncertain sends must be reconciled and must never be resent automatically. Reconciliation only reads Horizon. The normal investor withdrawal switch must remain OFF throughout.'
    ));
    card.appendChild(create('div', 'readiness-test-message', 'Loading Super Admin readiness state…'));
    card.lastChild.id = ROOT_ID + 'Message';
    grid.appendChild(card);
    return card;
  }

  function setStat(index, value) {
    var node = document.getElementById(ROOT_ID + 'Stat' + index);
    if (node) node.textContent = clean(value) || '—';
  }

  function setAction(id, ready) {
    var node = document.getElementById(ROOT_ID + id);
    if (!node) return;
    node.dataset.ready = ready ? 'true' : 'false';
    node.disabled = !ready || busy;
  }

  async function refreshStatus(showMessage, preparedResult) {
    var card = ensureCard();
    if (!card) return;
    try {
      await requireSuperAdmin();
      var status = await apiRequest('status', {}, false);
      current.run = status.run || null;
      current.assessment = status.assessment || null;
      if (preparedResult && preparedResult.run) current.run = preparedResult.run;
      if (preparedResult && preparedResult.assessment) current.assessment = preparedResult.assessment;
      var run = current.run;
      var assessment = current.assessment;
      setStat(0, status.treasury_active ? 'ACTIVE' : 'INACTIVE');
      setStat(1, status.withdrawals_enabled ? 'ENABLED — STOP' : 'DISABLED — SAFE');
      setStat(2, run ? run.status : 'Not prepared');
      setStat(3, assessment ? Number(assessment.fee_amount).toFixed(2) + ' Pi · ' + clean(assessment.fee_status) : 'Not assessed');
      setStat(4, run ? clean(run.status).replace(/_/g, ' ') : 'Not sent');
      setStat(5, run ? clean(run.wallet_address) : 'Not set');
      var runIdField = document.getElementById(ROOT_ID + 'RunId');
      var feeTxidField = document.getElementById(ROOT_ID + 'FeeTxid');
      var payoutTxidField = document.getElementById(ROOT_ID + 'PayoutTxid');
      var memoField = document.getElementById(ROOT_ID + 'Memo');
      if (runIdField) runIdField.value = run ? clean(run.id) : '';
      if (feeTxidField) feeTxidField.value = run ? clean(run.fee_payment_txid) : '';
      if (payoutTxidField) payoutTxidField.value = run ? clean(run.payout_txid) : '';
      if (memoField) memoField.value = run ? clean(run.payout_memo) : '';
      var walletInput = document.getElementById(ROOT_ID + 'Wallet');
      if (walletInput && run) {
        if (!walletInput.value) walletInput.value = clean(run.wallet_address);
        walletInput.readOnly = true;
        walletInput.setAttribute('aria-readonly', 'true');
      } else if (walletInput) {
        walletInput.readOnly = false;
        walletInput.removeAttribute('aria-readonly');
      }
      var canPrepare = !run && status.treasury_active && status.withdrawals_enabled === false;
      var canPay = Boolean(run && assessment && assessment.fee_status === 'payment_pending' &&
        ['fee_pending'].includes(clean(run.status)));
      var canPayout = Boolean(run && assessment && assessment.fee_status === 'paid' && clean(run.status) === 'fee_paid' && status.withdrawals_enabled === false);
      var canReconcile = Boolean(run && ['payout_processing','payout_uncertain','payout_submitted'].includes(clean(run.status)));
      setAction('Prepare', canPrepare);
      setAction('PayFee', canPay);
      setAction('Payout', canPayout);
      setAction('Reconcile', canReconcile);
      setAction('Refresh', true);
      if (status.withdrawals_enabled === true) {
        setMessage('STOP: Global Withdrawals are enabled. This test path refuses to continue while the normal withdrawal switch is ON.', true);
        setAction('Prepare', false); setAction('PayFee', false); setAction('Payout', false); setAction('Reconcile', false);
      } else if (showMessage) {
        setMessage('Testnet status refreshed. Global investor withdrawals remain OFF.', false, true);
      }
    } catch (error) {
      setMessage(clean(error && error.message) || 'Could not load readiness test state.', true);
      setAction('Prepare', false); setAction('PayFee', false); setAction('Payout', false); setAction('Reconcile', false);
    }
  }

  async function payFee() {
    if (busy || !current.run || !current.assessment) return;
    setBusy(true);
    try {
      if (!piAuth || !piAuth.user || !clean(piAuth.user.uid)) throw new Error('PI_AUTH_REQUIRED: prepare this test first.');
      if (clean(piAuth.user.uid) !== clean(current.run.actor_pi_uid)) throw new Error('PI_USER_SESSION_MISMATCH');
      var pi = piSdk();
      var assessment = current.assessment;
      var metadata = {
        network: NETWORK,
        readiness_test: true,
        action: 'outflow_fee',
        fee_assessment_id: clean(assessment.id),
        source_type: clean(assessment.source_type),
        source_id: clean(assessment.source_id)
      };
      setMessage('Opening Pi SDK for the exact 0.01 Pi Testnet fee. Confirm the payment in Pi Browser.', false);
      await new Promise(function (resolve, reject) {
        var settled = false;
        function resolveOnce(value) { if (!settled) { settled = true; resolve(value); } }
        function rejectOnce(error) { if (!settled) { settled = true; reject(error instanceof Error ? error : new Error('PI_PAYMENT_FAILED')); } }
        pi.createPayment({ amount: FEE, memo: 'ALBUKHR Testnet withdrawal readiness fee', metadata: metadata }, {
          onReadyForServerApproval: async function (paymentId) {
            try {
              await apiRequest('approve', { paymentId: clean(paymentId), assessmentId: clean(assessment.id) }, true);
              setMessage('Pi payment approved by the server. Awaiting verified completion…', false);
            } catch (error) { rejectOnce(error); }
          },
          onReadyForServerCompletion: async function (paymentId, txid) {
            try {
              await apiRequest('complete', { paymentId: clean(paymentId), assessmentId: clean(assessment.id), txid: clean(txid) }, true);
              resolveOnce({ paymentId: clean(paymentId), txid: clean(txid) });
            } catch (error) { rejectOnce(error); throw error; }
          },
          onCancel: async function (paymentId) {
            try { await apiRequest('cancel', { paymentId: clean(paymentId), assessmentId: clean(assessment.id) }, true); }
            catch (error) { setMessage('Payment cancellation could not be verified by the server. Refresh and recover before retrying: ' + clean(error && error.message), true); }
            rejectOnce(new Error('PI_PAYMENT_CANCELLED'));
          },
          onError: function (error) { rejectOnce(error instanceof Error ? error : new Error(clean(error && error.message) || 'PI_PAYMENT_ERROR')); }
        });
      });
      setMessage('The U2A fee was verified and recorded. The next step is the separately confirmed 5 Pi Stellar payout.', false, true);
    } finally {
      setBusy(false);
      await refreshStatus(false);
    }
  }

  async function sendPayout() {
    if (busy || !current.run || !current.assessment) return;
    var wallet = clean(current.run.wallet_address);
    if (current.assessment.fee_status !== 'paid' || current.run.status !== 'fee_paid') {
      setMessage('Payout is blocked until the 0.01 Pi fee is verified and recorded.', true);
      return;
    }
    var confirmation = 'FINAL PAYOUT CONFIRMATION\n\nSend exactly 5.00 Pi on Pi Testnet from ALBUKHR’s Testnet payout wallet to:\n\n' + wallet + '\n\nThis is a real Testnet blockchain transaction. It cannot be undone. Investor withdrawals will remain disabled. Proceed?';
    if (!window.confirm(confirmation)) return;
    setBusy(true);
    setMessage('Submitting the one-time 5.00 Pi Stellar SDK payout. Do not close Pi Browser or retry. If the outcome is uncertain, reconcile by memo only.', false);
    try {
      var result = await apiRequest('payout', {}, false);
      setMessage('Payout verified on Pi Testnet Horizon. TXID: ' + clean(result.txid) + '. Reconcile by memo to complete the readiness run.', false, true);
    } finally {
      setBusy(false);
      await refreshStatus(false);
    }
  }

  async function reconcilePayout() {
    if (busy || !current.run) return;
    if (!window.confirm('Run a read-only Horizon reconciliation for the existing deterministic memo?\n\nThis action will not send a payment.')) return;
    setBusy(true);
    try {
      var result = await apiRequest('reconcile', {}, false);
      if (result.reconciled) setMessage('Reconciliation completed. Verified payout TXID: ' + clean(result.txid) + '. The run can now be used for independent evidence review.', false, true);
      else setMessage('No matching verified payout was found. No payment was sent. Keep the run in its current processing/uncertain state and do not retry payout.', false);
    } finally {
      setBusy(false);
      await refreshStatus(false);
    }
  }

  function mount() {
    var grid = getGrid();
    if (!grid) return;
    addStyles();
    var card = ensureCard();
    if (card && !card.dataset.loaded) {
      card.dataset.loaded = '1';
      refreshStatus(false);
    }
  }

  function init() {
    try { environment(); } catch (_) { return; }
    if (typeof MutationObserver === 'undefined') return;
    observer = new MutationObserver(mount);
    observer.observe(document.body, { childList: true, subtree: true });
    mount();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})(window, document);
