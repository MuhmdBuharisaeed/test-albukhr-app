/* ALBUKHR Testnet Admin Dashboard — compact collapsible sections v1.
 * Presentation-only controller: does not call APIs, mutate records, or alter permissions.
 * Loaded after the existing dashboard modules so it can fold their rendered panels.
 */
(function (window, document) {
  'use strict';

  if (window.AlbukhrTestnetAdminAccordionsLoaded) return;

  var HOST = 'test.albukhr.com';
  var NETWORK = 'testnet';
  var observer = null;
  var scanQueued = false;
  var ROOTS = {
    global: 'albukhrTestnetGlobalTransactionControls',
    evidence: 'albukhrTestnetWithdrawalEvidenceCard',
    payout: 'albukhrTestnetWithdrawalReadinessPayoutTest'
  };

  function clean(value) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  }

  function environmentIsValid() {
    var env = window.ALBukhrEnvironment;
    var host = clean(window.location && window.location.hostname).toLowerCase();
    return host === HOST && env &&
      typeof env.isKnown === 'function' && env.isKnown() &&
      typeof env.isTestnet === 'function' && env.isTestnet() &&
      typeof env.getNetwork === 'function' && env.getNetwork() === NETWORK;
  }

  function appendStyles() {
    if (document.getElementById('albukhrAdminAccordionStyles')) return;
    var style = document.createElement('style');
    style.id = 'albukhrAdminAccordionStyles';
    style.textContent = `
      .albukhr-admin-accordion{min-width:0;}
      .albukhr-admin-accordion:not(.albukhr-admin-accordion-open) > :not(.albukhr-admin-accordion-toggle){display:none!important;}
      .albukhr-admin-accordion-toggle{
        box-sizing:border-box;width:100%;min-height:54px;margin:0;padding:11px 13px;
        display:flex;align-items:center;justify-content:space-between;gap:10px;
        border:1px solid #d7e5dc;border-radius:10px;background:#f7fbf8;color:#173b28;
        text-align:left;font:inherit;cursor:pointer;touch-action:manipulation;
      }
      .albukhr-admin-accordion-toggle:focus-visible{outline:3px solid #92c9a6;outline-offset:2px;}
      .albukhr-admin-accordion-copy{display:grid;gap:3px;min-width:0;}
      .albukhr-admin-accordion-title{font-size:13px;font-weight:800;line-height:1.25;overflow-wrap:anywhere;}
      .albukhr-admin-accordion-meta{font-size:10px;font-weight:600;line-height:1.35;color:#64756b;overflow-wrap:anywhere;}
      .albukhr-admin-accordion-chevron{flex:0 0 auto;width:22px;height:22px;display:grid;place-items:center;
        border-radius:50%;background:#e7f1ea;color:#176638;font-size:16px;font-weight:900;transition:transform .16s ease;}
      .albukhr-admin-accordion-open > .albukhr-admin-accordion-toggle .albukhr-admin-accordion-chevron{transform:rotate(180deg);}
      #${ROOTS.global}.albukhr-admin-accordion{padding:10px!important;}
      #${ROOTS.global}.albukhr-admin-accordion > .albukhr-admin-accordion-toggle{margin-bottom:0;}
      #${ROOTS.global}.albukhr-admin-accordion-open > .albukhr-admin-accordion-toggle{margin-bottom:12px;}
      #${ROOTS.evidence}.albukhr-admin-accordion,
      #${ROOTS.payout}.albukhr-admin-accordion{padding:10px!important;}
      #${ROOTS.evidence}.albukhr-admin-accordion-open > .albukhr-admin-accordion-toggle,
      #${ROOTS.payout}.albukhr-admin-accordion-open > .albukhr-admin-accordion-toggle{margin-bottom:10px;}
      .global-control-card.albukhr-admin-accordion{padding:10px!important;}
      .global-control-card.albukhr-admin-accordion-open > .albukhr-admin-accordion-toggle{margin-bottom:10px;}
      .global-control-audit.albukhr-admin-accordion{padding:10px 0 0!important;}
      main > .panel.albukhr-admin-accordion{padding:10px!important;}
      main > .panel.albukhr-admin-accordion.albukhr-admin-accordion-open > .albukhr-admin-accordion-toggle{margin-bottom:12px;}
      @media(max-width:640px){
        .albukhr-admin-accordion-toggle{min-height:50px;padding:10px 11px;}
        .albukhr-admin-accordion-title{font-size:12px;}
        .albukhr-admin-accordion-meta{font-size:10px;}
      }
      @media(prefers-reduced-motion:reduce){.albukhr-admin-accordion-chevron{transition:none;}}
    `;
    document.head.appendChild(style);
  }

  function getSummary(element) {
    if (element.id === ROOTS.global) {
      var treasury = element.querySelector('.global-control-card:nth-child(1) .global-control-state');
      var staking = element.querySelector('.global-control-card:nth-child(2) .global-control-state');
      var values = [];
      if (treasury) values.push('Treasury ' + clean(treasury.textContent).toUpperCase());
      if (staking) values.push('Staking ' + clean(staking.textContent).toUpperCase());
      return values.length ? values.join(' · ') : 'Loading global controls';
    }
    if (element.id === ROOTS.evidence) {
      var state = element.querySelector('.withdrawal-evidence-state');
      var list = element.querySelectorAll('.withdrawal-evidence-list li');
      var passed = element.querySelectorAll('.withdrawal-evidence-list li.pass').length;
      var status = state ? clean(state.textContent).toUpperCase() : 'Readiness status';
      return list.length ? status + ' · ' + passed + '/' + list.length + ' checks passed' : status;
    }
    if (element.id === ROOTS.payout) {
      var withdrawal = element.querySelector('#' + ROOTS.payout + 'Stat1');
      var run = element.querySelector('#' + ROOTS.payout + 'Stat2');
      var fee = element.querySelector('#' + ROOTS.payout + 'Stat3');
      var parts = [];
      if (withdrawal) parts.push(clean(withdrawal.textContent));
      if (run) parts.push('Run ' + clean(run.textContent));
      if (fee) parts.push('Fee ' + clean(fee.textContent));
      return parts.length ? parts.join(' · ') : 'Readiness test';
    }
    if (element.classList.contains('global-control-audit')) {
      var records = element.querySelectorAll('.global-control-audit-item').length;
      return records ? records + ' recent audit record(s)' : 'View recent control history';
    }
    if (element.classList.contains('global-control-card')) {
      var label = element.querySelector('h3');
      var stateNode = element.querySelector('.global-control-state');
      return (label ? clean(label.textContent) : 'Control') +
        (stateNode ? ' · ' + clean(stateNode.textContent).toUpperCase() : '');
    }
    var labelledBy = clean(element.getAttribute('aria-labelledby'));
    if (labelledBy) {
      var heading = document.getElementById(labelledBy);
      if (heading) return clean(heading.textContent);
    }
    var ownHeading = element.querySelector(':scope > .panel-heading h2, :scope > h2, :scope > h3');
    if (ownHeading) return clean(ownHeading.textContent);
    return 'Admin section';
  }

  function createToggle(element) {
    var button = document.createElement('button');
    var copy = document.createElement('span');
    var title = document.createElement('span');
    var meta = document.createElement('span');
    var chevron = document.createElement('span');
    button.type = 'button';
    button.className = 'albukhr-admin-accordion-toggle';
    button.setAttribute('aria-expanded', element.classList.contains('albukhr-admin-accordion-open') ? 'true' : 'false');
    button.setAttribute('aria-controls', element.id);
    copy.className = 'albukhr-admin-accordion-copy';
    title.className = 'albukhr-admin-accordion-title';
    meta.className = 'albukhr-admin-accordion-meta';
    chevron.className = 'albukhr-admin-accordion-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    chevron.textContent = '⌄';
    copy.appendChild(title);
    copy.appendChild(meta);
    button.appendChild(copy);
    button.appendChild(chevron);
    button.addEventListener('click', function () {
      var expanded = element.classList.toggle('albukhr-admin-accordion-open');
      button.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      updateToggle(element);
    });
    element.insertBefore(button, element.firstChild);
    return button;
  }

  function updateToggle(element) {
    var button = element.querySelector(':scope > .albukhr-admin-accordion-toggle');
    if (!button) button = createToggle(element);
    var title = button.querySelector('.albukhr-admin-accordion-title');
    var meta = button.querySelector('.albukhr-admin-accordion-meta');
    var nextTitle = element.dataset.accordionTitle || getSummary(element);
    var nextMeta = getSummary(element) || 'Tap to view';
    if (title && title.textContent !== nextTitle) title.textContent = nextTitle;
    if (meta && meta.textContent !== nextMeta) meta.textContent = nextMeta;
    button.setAttribute('aria-expanded', element.classList.contains('albukhr-admin-accordion-open') ? 'true' : 'false');
    button.setAttribute('aria-label', (element.dataset.accordionTitle || getSummary(element)) + '. ' +
      (element.classList.contains('albukhr-admin-accordion-open') ? 'Collapse section' : 'Expand section'));
  }

  function makeAccordion(element, title, defaultOpen) {
    if (!element) return;
    var isNewAccordion = !element.classList.contains('albukhr-admin-accordion');
    if (!element.id) {
      var base = clean(title || element.className || element.tagName).toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'section';
      var candidate = 'albukhrAccordion-' + base;
      var suffix = 2;
      while (document.getElementById(candidate)) {
        candidate = 'albukhrAccordion-' + base + '-' + suffix;
        suffix += 1;
      }
      element.id = candidate;
    }
    element.classList.add('albukhr-admin-accordion');
    if (title) element.dataset.accordionTitle = title;
    if (isNewAccordion && defaultOpen === true) element.classList.add('albukhr-admin-accordion-open');
    updateToggle(element);
  }

  function scan() {
    scanQueued = false;
    if (!environmentIsValid()) return;
    var staticSections = [
      ['.ownership-panel', 'Project Ownership & Team Identity'],
      ['.liquidity-panel', 'Approved Project Liquidity'],
      ['.payment-verification-panel', 'Pending Payment Verification'],
      ['.treasury-monitor-panel', 'ALBUKHR TREASURY'],
      ['.rules-panel', 'Liquidity Readiness Rules']
    ];
    staticSections.forEach(function (item) {
      var element = document.querySelector('main ' + item[0]);
      if (element) makeAccordion(element, item[1]);
    });
    var global = document.getElementById(ROOTS.global);
    if (global) {
      makeAccordion(global, 'Global Testnet Transaction Control', true);
      global.querySelectorAll('.global-control-card').forEach(function (card) {
        makeAccordion(card);
      });
      var audit = global.querySelector('.global-control-audit');
      if (audit) makeAccordion(audit, 'Recent Global Control Audit');
    }
    var evidence = document.getElementById(ROOTS.evidence);
    if (evidence) makeAccordion(evidence, 'Global Withdrawals · Readiness Evidence Gate');
    var payout = document.getElementById(ROOTS.payout);
    if (payout) makeAccordion(payout, 'One-time Stellar SDK Withdrawal Readiness Test');
    document.querySelectorAll('.albukhr-admin-accordion').forEach(updateToggle);
  }

  function scheduleScan() {
    if (scanQueued) return;
    scanQueued = true;
    window.requestAnimationFrame ? window.requestAnimationFrame(scan) : window.setTimeout(scan, 0);
  }

  function init() {
    if (window.AlbukhrTestnetAdminAccordionsLoaded || !environmentIsValid()) return;
    window.AlbukhrTestnetAdminAccordionsLoaded = true;
    appendStyles();
    scan();
    if (typeof MutationObserver === 'undefined') return;
    observer = new MutationObserver(scheduleScan);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})(window, document);
