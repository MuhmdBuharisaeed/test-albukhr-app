/* ALBUKHR TREASURY — Testnet Admin Dashboard monitor v1.
 * Read-only UI. Reads Pi Testnet Horizon through the Testnet API.
 * No payment, transfer, signing, or database-write actions.
 */
(function (window, document) {
  'use strict';

  if (window.AlbukhrTestnetTreasuryAdminLoaded) return;
  window.AlbukhrTestnetTreasuryAdminLoaded = true;

  var API_BASE = 'https://test-albukhr-api.onrender.com/admin/treasury';
  var HOST = 'test.albukhr.com';
  var NETWORK = 'testnet';
  var AUTH = window.AlbukhrTestnetAdminAuth;
  var ROOT_ID = 'albukhrTestnetTreasuryMonitor';
  var PAGE_LIMIT = 40;
  // Keep the history compact; reveal two wallet operations per user request.
  var DISPLAY_BATCH_SIZE = 2;
  var visibleRecordCount = DISPLAY_BATCH_SIZE;
  var records = [];
  var nextCursor = '';
  var hasMore = false;
  var loadingSummary = false;
  var loadingHistory = false;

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

  function addStyles() {
    if (document.getElementById(ROOT_ID + 'Styles')) return;
    var style = create('style');
    style.id = ROOT_ID + 'Styles';
    style.textContent = `
      #${ROOT_ID}{box-sizing:border-box;min-width:0;color:#20372a}
      #${ROOT_ID} .treasury-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}
      #${ROOT_ID} .treasury-head-copy{min-width:0}
      #${ROOT_ID} .treasury-head h2{margin:5px 0 7px;font-size:clamp(19px,2.2vw,23px)}
      #${ROOT_ID} .treasury-intro{margin:0;color:#63756a;font-size:12px;line-height:1.6}
      #${ROOT_ID} .treasury-tools{display:flex;gap:8px;flex-wrap:wrap}
      #${ROOT_ID} button{min-height:40px;border:1px solid #cfe0d5;border-radius:9px;padding:8px 12px;background:#fff;color:#12683b;font:inherit;font-size:12px;font-weight:800;cursor:pointer}
      #${ROOT_ID} button.primary{border-color:#0f7a3d;background:#0f7a3d;color:#fff}
      #${ROOT_ID} button:disabled{opacity:.55;cursor:not-allowed}
      #${ROOT_ID} .treasury-state{margin:12px 0;padding:10px 12px;border:1px solid #e1ebe4;border-radius:10px;background:#f7fbf8;color:#5f7166;font-size:12px;line-height:1.5;overflow-wrap:anywhere}
      #${ROOT_ID} .treasury-state.error{border-color:#efcecb;background:#fff5f4;color:#922d27}
      #${ROOT_ID} .treasury-balance-card{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:14px;padding:16px;border:1px solid #dce9e1;border-radius:14px;background:linear-gradient(135deg,#f8fcf9,#fff)}
      #${ROOT_ID} .treasury-balance-label{display:block;color:#68796f;font-size:10px;font-weight:900;letter-spacing:.6px}
      #${ROOT_ID} .treasury-balance-value{display:block;margin:6px 0 4px;color:#0f713b;font-size:clamp(25px,4vw,34px);font-weight:950;line-height:1.1;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
      #${ROOT_ID} .treasury-source{color:#77877d;font-size:10px;line-height:1.5}
      #${ROOT_ID} .treasury-wallet-meta{display:grid;align-content:center;gap:8px;min-width:0}
      #${ROOT_ID} .treasury-meta-row{display:grid;gap:3px;min-width:0}
      #${ROOT_ID} .treasury-meta-row span{color:#78877e;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.35px}
      #${ROOT_ID} .treasury-meta-row strong{color:#31483a;font-size:11px;line-height:1.5;overflow-wrap:anywhere;word-break:break-word}
      #${ROOT_ID} .treasury-warning{margin:11px 0 0;padding:10px 12px;border-left:3px solid #c79a25;border-radius:7px;background:#fffaf0;color:#75613a;font-size:11px;line-height:1.55}
      #${ROOT_ID} .treasury-history-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:20px 0 9px}
      #${ROOT_ID} .treasury-history-head h3{margin:0;color:#20372a;font-size:16px}
      #${ROOT_ID} .treasury-history-summary{color:#738178;font-size:10px;line-height:1.5}
      #${ROOT_ID} .treasury-records{display:grid;gap:9px}
      #${ROOT_ID} .treasury-record{display:grid;gap:8px;min-width:0;padding:12px;border:1px solid #e2ebe5;border-radius:12px;background:#fff}
      #${ROOT_ID} .treasury-record-top{display:flex;align-items:flex-start;justify-content:space-between;gap:9px;flex-wrap:wrap}
      #${ROOT_ID} .treasury-record-title{display:grid;gap:3px;min-width:0}
      #${ROOT_ID} .treasury-record-title strong{color:#253b2e;font-size:12px;overflow-wrap:anywhere}
      #${ROOT_ID} .treasury-record-title small{color:#7c8981;font-size:10px;line-height:1.4}
      #${ROOT_ID} .treasury-record-amount{color:#12683b;font-size:14px;font-weight:900;white-space:nowrap;font-variant-numeric:tabular-nums}
      #${ROOT_ID} .treasury-pills{display:flex;gap:6px;flex-wrap:wrap}
      #${ROOT_ID} .treasury-pill{display:inline-flex;align-items:center;padding:4px 7px;border-radius:999px;background:#eef4f0;color:#576a5e;font-size:9px;font-weight:900;letter-spacing:.3px}
      #${ROOT_ID} .treasury-pill.matched{background:#e8f7ee;color:#087a3e}
      #${ROOT_ID} .treasury-pill.unmatched{background:#fff5df;color:#7a5d12}
      #${ROOT_ID} .treasury-pill.failed{background:#fdeceb;color:#9e2a24}
      #${ROOT_ID} .treasury-record-details{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
      #${ROOT_ID} .treasury-record-details div{display:grid;gap:2px;min-width:0}
      #${ROOT_ID} .treasury-record-details span{color:#839087;font-size:9px;font-weight:800;text-transform:uppercase}
      #${ROOT_ID} .treasury-record-details strong{color:#465a4d;font-size:10px;line-height:1.45;overflow-wrap:anywhere;word-break:break-word}
      #${ROOT_ID} .treasury-reconcile{padding-top:8px;border-top:1px solid #edf2ee;color:#68786e;font-size:10px;line-height:1.5;overflow-wrap:anywhere}
      #${ROOT_ID} .treasury-empty{padding:18px 12px;border:1px dashed #d9e6de;border-radius:11px;background:#fbfefc;color:#718078;text-align:center;font-size:11px;line-height:1.55}
      #${ROOT_ID} .treasury-load-more{display:flex;justify-content:center;margin-top:12px}
      #${ROOT_ID} .treasury-readonly{margin-top:14px;padding-top:10px;border-top:1px solid #e8efe9;color:#7a887f;font-size:10px;line-height:1.5}
      @media(max-width:640px){
        #${ROOT_ID} .treasury-balance-card{grid-template-columns:minmax(0,1fr)}
        #${ROOT_ID} .treasury-tools{width:100%}
        #${ROOT_ID} .treasury-tools button{flex:1 1 120px}
        #${ROOT_ID} .treasury-record-details{grid-template-columns:minmax(0,1fr)}
      }
    `;
    document.head.appendChild(style);
  }

  function getHost() {
    var existing = document.getElementById(ROOT_ID);
    if (existing) return existing;
    addStyles();

    var panel = create('section', 'panel treasury-monitor-panel');
    panel.id = ROOT_ID;
    panel.setAttribute('aria-labelledby', ROOT_ID + 'Title');

    var head = create('div', 'treasury-head');
    var copy = create('div', 'treasury-head-copy');
    copy.appendChild(create('div', 'section-kicker', 'TESTNET ONLY · READ-ONLY MONITOR'));
    var title = create('h2', '', 'ALBUKHR TREASURY');
    title.id = ROOT_ID + 'Title';
    copy.appendChild(title);
    copy.appendChild(create('p', 'treasury-intro',
      'Monitor the Testnet wallet balance and on-chain activity, with transaction references reconciled against Testnet records.'));
    head.appendChild(copy);

    var tools = create('div', 'treasury-tools');
    var refresh = create('button', 'primary', 'Refresh Treasury');
    refresh.type = 'button';
    refresh.addEventListener('click', refreshAll);
    tools.appendChild(refresh);
    head.appendChild(tools);
    panel.appendChild(head);

    panel.appendChild(create('div', 'treasury-state', 'Authenticating Testnet Admin session…'));

    var balanceCard = create('div', 'treasury-balance-card');
    var balanceBox = create('div');
    balanceBox.appendChild(create('span', 'treasury-balance-label', 'WALLET BALANCE'));
    balanceBox.appendChild(create('strong', 'treasury-balance-value', '—'));
    balanceBox.appendChild(create('small', 'treasury-source', 'Source: Pi Testnet Horizon'));
    balanceCard.appendChild(balanceBox);

    var meta = create('div', 'treasury-wallet-meta');
    meta.appendChild(metaRow('Testnet wallet', '—', 'treasury-wallet-address'));
    meta.appendChild(metaRow('Last checked', '—', 'treasury-checked-at'));
    meta.appendChild(metaRow('Account sequence', '—', 'treasury-sequence'));
    balanceCard.appendChild(meta);
    panel.appendChild(balanceCard);

    panel.appendChild(create('p', 'treasury-warning',
      'This is the on-chain wallet balance only. It is not a calculation of spendable funds and does not deduct internal liabilities, reserves, or pending obligations.'));

    var historyHead = create('div', 'treasury-history-head');
    historyHead.appendChild(create('h3', '', 'Wallet Transaction History'));
    historyHead.appendChild(create('span', 'treasury-history-summary', 'Loading Testnet activity…'));
    panel.appendChild(historyHead);
    panel.appendChild(create('div', 'treasury-records'));

    var moreWrap = create('div', 'treasury-load-more');
    var more = create('button', '', 'Load more transactions');
    more.type = 'button';
    more.disabled = true;
    more.addEventListener('click', loadMore);
    moreWrap.appendChild(more);
    panel.appendChild(moreWrap);

    panel.appendChild(create('p', 'treasury-readonly',
      'Read-only monitoring. No Pi payment, wallet transfer, signing, withdrawal, or database-write action is available in this module.'));

    var main = document.querySelector('main.admin-main') || document.querySelector('main') || document.body;
    var anchor = main.querySelector('.ownership-panel') ||
      main.querySelector('.liquidity-panel') ||
      main.querySelector('.payment-verification-panel') ||
      main.querySelector('.rules-panel');
    if (anchor && anchor.parentNode === main) main.insertBefore(panel, anchor);
    else main.appendChild(panel);
    return panel;
  }

  function metaRow(label, value, id) {
    var row = create('div', 'treasury-meta-row');
    row.appendChild(create('span', '', label));
    row.appendChild(create('strong', '', value));
    row.lastChild.id = ROOT_ID + '-' + id;
    return row;
  }

  function setStatus(message, isError) {
    var panel = document.getElementById(ROOT_ID);
    var node = panel && panel.querySelector('.treasury-state');
    if (!node) return;
    node.textContent = clean(message);
    node.classList.toggle('error', Boolean(isError));
  }

  function formatPi(value) {
    var number = Number(value);
    if (!Number.isFinite(number)) return 'Unavailable';
    return number.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 7
    }) + ' Pi';
  }

  function formatDate(value) {
    if (!value) return 'Time unavailable';
    var date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'Time unavailable' : date.toLocaleString();
  }

  function shortWallet(value) {
    var wallet = clean(value);
    if (wallet.length <= 18) return wallet || '—';
    return wallet.slice(0, 9) + '…' + wallet.slice(-7);
  }

  async function api(path) {
    environment();
    if (path !== '/summary' && path !== '/transactions') {
      throw new Error('TREASURY_API_PATH_NOT_ALLOWED');
    }
    if (!AUTH || typeof AUTH.getSessionToken !== 'function') {
      throw new Error('TESTNET_ADMIN_AUTH_UNAVAILABLE');
    }
    var token = clean(AUTH.getSessionToken());
    if (!token) throw new Error('TESTNET_ADMIN_SESSION_REQUIRED');

    var response = await fetch(API_BASE + path, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        'x-testnet-admin-session': token
      }
    });

    var body = null;
    try { body = await response.json(); } catch (_) { body = null; }
    if (!response.ok || !body || body.success !== true || body.network !== NETWORK) {
      throw new Error(clean(body && (body.message || body.error)) || 'TREASURY_MONITOR_REQUEST_FAILED');
    }
    return body;
  }

  async function loadSummary() {
    if (loadingSummary) return;
    loadingSummary = true;
    try {
      var result = await api('/summary');
      if (!result.wallet || !result.permissions ||
          result.permissions.read_only !== true ||
          result.permissions.can_send !== false ||
          result.permissions.can_sign !== false) {
        throw new Error('TREASURY_READ_ONLY_CONTRACT_INVALID');
      }
      var panel = getHost();
      var balance = panel.querySelector('.treasury-balance-value');
      if (balance) balance.textContent = formatPi(result.wallet.balance);
      var wallet = document.getElementById(ROOT_ID + '-treasury-wallet-address');
      if (wallet) wallet.textContent = clean(result.wallet.address) || 'Unavailable';
      var checked = document.getElementById(ROOT_ID + '-treasury-checked-at');
      if (checked) checked.textContent = formatDate(result.wallet.checked_at);
      var sequence = document.getElementById(ROOT_ID + '-treasury-sequence');
      if (sequence) sequence.textContent = clean(result.wallet.sequence) || 'Unavailable';
      setStatus('Live Testnet wallet data loaded from Pi Testnet Horizon.', false);
    } catch (error) {
      setStatus(clean(error && error.message) || 'Unable to load Testnet wallet balance.', true);
      throw error;
    } finally {
      loadingSummary = false;
    }
  }

  function renderHistory() {
    var panel = getHost();
    var host = panel.querySelector('.treasury-records');
    var summary = panel.querySelector('.treasury-history-summary');
    var more = panel.querySelector('.treasury-load-more button');
    host.replaceChildren();
    var visibleRecords = records.slice(0, visibleRecordCount);

    if (!visibleRecords.length) {
      host.appendChild(create('div', 'treasury-empty',
        'No wallet operations were returned for this Testnet history page.'));
    } else {
      visibleRecords.forEach(function (record) {
        var card = create('article', 'treasury-record');
        var top = create('div', 'treasury-record-top');
        var title = create('div', 'treasury-record-title');
        var direction = clean(record.direction).toLowerCase();
        var directionLabel = direction === 'received' ? 'RECEIVED' :
          direction === 'sent' ? 'SENT' : 'UNCLASSIFIED';
        title.appendChild(create('strong', '', directionLabel + ' · ' + clean(record.operation_type || 'Operation')));
        title.appendChild(create('small', '', formatDate(record.created_at)));
        top.appendChild(title);
        top.appendChild(create('strong', 'treasury-record-amount',
          record.amount == null ? 'Amount unavailable' : formatPi(record.amount)));
        card.appendChild(top);

        var pills = create('div', 'treasury-pills');
        pills.appendChild(create('span', 'treasury-pill', clean(record.asset || 'Unknown asset')));
        var reconciliation = record.reconciliation || {};
        var reconciliationStatus = clean(reconciliation.status).toLowerCase() === 'matched'
          ? 'matched' : 'unmatched';
        pills.appendChild(create('span', 'treasury-pill ' + reconciliationStatus,
          reconciliationStatus.toUpperCase()));
        if (record.successful === false) {
          pills.appendChild(create('span', 'treasury-pill failed', 'FAILED'));
        }
        card.appendChild(pills);

        var details = create('div', 'treasury-record-details');
        var from = create('div');
        from.appendChild(create('span', '', 'From'));
        var fromValue = create('strong', '', shortWallet(record.from));
        if (record.from) fromValue.title = clean(record.from);
        from.appendChild(fromValue);
        details.appendChild(from);
        var to = create('div');
        to.appendChild(create('span', '', 'To'));
        var toValue = create('strong', '', shortWallet(record.to));
        if (record.to) toValue.title = clean(record.to);
        to.appendChild(toValue);
        details.appendChild(to);
        var tx = create('div');
        tx.appendChild(create('span', '', 'Transaction ID'));
        var txValue = create('strong', '', clean(record.txid) || 'Not supplied by Horizon');
        tx.appendChild(txValue);
        details.appendChild(tx);
        card.appendChild(details);

        var sources = Array.isArray(reconciliation.sources) ? reconciliation.sources : [];
        var sourceText = sources.map(function (source) {
          var parts = [clean(source.label || source.type || 'Matched record')];
          if (source.project_code) parts.push(clean(source.project_code));
          if (source.status) parts.push(clean(source.status));
          return parts.join(' · ');
        });
        card.appendChild(create('div', 'treasury-reconcile', sources.length
          ? 'Matched Supabase record(s): ' + sourceText.join(' | ')
          : 'No matching Testnet Supabase transaction reference was found. This operation remains visible as UNMATCHED.'));
        host.appendChild(card);
      });
    }

    var matched = records.filter(function (record) {
      return record.reconciliation && clean(record.reconciliation.status).toLowerCase() === 'matched';
    }).length;
    var unmatched = records.length - matched;
    if (summary) {
      summary.textContent = 'Showing ' + visibleRecords.length + ' of ' + records.length +
        ' loaded · ' + matched + ' matched · ' + unmatched + ' unmatched';
    }
    if (more) {
      var hasLoadedRecordsToReveal = visibleRecordCount < records.length;
      var canFetchAnotherPage = hasMore && Boolean(nextCursor);
      var canLoadMore = hasLoadedRecordsToReveal || canFetchAnotherPage;
      more.disabled = loadingHistory || !canLoadMore;
      more.textContent = loadingHistory ? 'Loading…' :
        (canLoadMore ? 'Load more transactions' : 'End of available history');
    }
  }

  async function loadTransactions(reset) {
    if (loadingHistory) return;
    loadingHistory = true;
    var panel = getHost();
    var more = panel.querySelector('.treasury-load-more button');
    if (more) { more.disabled = true; more.textContent = 'Loading…'; }
    if (reset) {
      records = [];
      visibleRecordCount = DISPLAY_BATCH_SIZE;
      nextCursor = '';
      hasMore = false;
      renderHistory();
    }

    try {
      environment();
      if (!AUTH || typeof AUTH.getSessionToken !== 'function' || !clean(AUTH.getSessionToken())) {
        throw new Error('TESTNET_ADMIN_SESSION_REQUIRED');
      }
      var query = '?limit=' + PAGE_LIMIT;
      if (!reset && nextCursor) query += '&cursor=' + encodeURIComponent(nextCursor);

      // The endpoint path is fixed; cursor is only a URL-encoded Horizon paging token.
      var result = await requestTransactions(query);
      var incoming = Array.isArray(result.transactions) ? result.transactions : [];
      var seen = new Set(records.map(function (item) { return clean(item.id || item.paging_token || item.txid); }));
      incoming.forEach(function (item) {
        var key = clean(item.id || item.paging_token || item.txid);
        if (!key || !seen.has(key)) records.push(item);
        if (key) seen.add(key);
      });
      var pagination = result.pagination || {};
      nextCursor = clean(pagination.next_cursor);
      hasMore = pagination.has_more === true;
      renderHistory();
    } catch (error) {
      if (!records.length) {
        var host = panel.querySelector('.treasury-records');
        host.replaceChildren(create('div', 'treasury-empty',
          'Transaction history could not be loaded: ' + (clean(error && error.message) || 'UNKNOWN_ERROR')));
      }
      setStatus(clean(error && error.message) || 'Unable to load Testnet transaction history.', true);
      renderHistory();
      throw error;
    } finally {
      loadingHistory = false;
      renderHistory();
    }
  }

  async function requestTransactions(query) {
    environment();
    if (!AUTH || typeof AUTH.getSessionToken !== 'function') throw new Error('TESTNET_ADMIN_AUTH_UNAVAILABLE');
    var token = clean(AUTH.getSessionToken());
    if (!token) throw new Error('TESTNET_ADMIN_SESSION_REQUIRED');
    var response = await fetch(API_BASE + '/transactions' + query, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        'x-testnet-admin-session': token
      }
    });
    var body = null;
    try { body = await response.json(); } catch (_) { body = null; }
    if (!response.ok || !body || body.success !== true || body.network !== NETWORK) {
      throw new Error(clean(body && (body.message || body.error)) || 'TREASURY_TRANSACTIONS_REQUEST_FAILED');
    }
    return body;
  }

  async function refreshAll() {
    var panel = getHost();
    var refresh = panel.querySelector('.treasury-tools button');
    if (refresh) { refresh.disabled = true; refresh.textContent = 'Refreshing…'; }
    setStatus('Refreshing live Testnet wallet balance and transaction history…', false);
    var outcomes = await Promise.allSettled([
      loadSummary(),
      loadTransactions(true)
    ]);
    var failed = outcomes.some(function (item) { return item.status === 'rejected'; });
    if (!failed) setStatus('Treasury balance and transaction history refreshed.', false);
    if (refresh) { refresh.disabled = false; refresh.textContent = 'Refresh Treasury'; }
  }

  async function loadMore() {
    if (loadingHistory) return;

    // First reveal the next two records already fetched from Horizon.
    if (visibleRecordCount < records.length) {
      visibleRecordCount = Math.min(
        visibleRecordCount + DISPLAY_BATCH_SIZE,
        records.length
      );
      renderHistory();
      return;
    }

    // Fetch another Horizon page only after the currently loaded records are visible.
    if (!hasMore || !nextCursor) {
      renderHistory();
      return;
    }

    var previousRecordCount = records.length;
    try {
      await loadTransactions(false);
      if (records.length > previousRecordCount) {
        visibleRecordCount = Math.min(
          visibleRecordCount + DISPLAY_BATCH_SIZE,
          records.length
        );
        renderHistory();
      }
    } catch (_) {
      // The status message is already rendered by loadTransactions.
    }
  }

  async function init() {
    try {
      environment();
      if (!AUTH || typeof AUTH.requireAdmin !== 'function') throw new Error('TESTNET_ADMIN_AUTH_UNAVAILABLE');
      var session = await AUTH.requireAdmin({ redirectOnFailure: false });
      if (!session) throw new Error('TESTNET_ADMIN_SESSION_REQUIRED');
      getHost();
      await refreshAll();
    } catch (error) {
      try { environment(); } catch (_) { return; }
      getHost();
      setStatus(clean(error && error.message) || 'ALBUKHR TREASURY could not initialize.', true);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})(window, document);
