/* ALBUKHR TESTNET WITHDRAWAL UI v4 — server-authoritative activation, fees and recovery
 * Availability is read from the Testnet policy through the authenticated API.
 * Existing pending requests are recovered by their server-issued ID after reload.
 * Any missing/invalid status or investor response keeps withdrawals locked.
 */
(function (window, document) {
  "use strict";

  var NETWORK = "testnet";
  var MIN_RECEIVE = 0.05;
  var ACTIVE_WITHDRAWAL_STATUSES = ["pending", "processing", "approved"];
  var TERMINAL_WITHDRAWAL_STATUSES = ["completed", "failed", "rejected", "cancelled"];
  var withdrawalEnabled = false;
  var withdrawalStatusLoaded = false;
  var withdrawalStatusError = "";
  var buttonsWired = false;

  var initialized = false;
  var currentProject = null;
  var investorPayload = null;
  var activeType = null;
  var activeStake = null;
  var pendingWithdrawal = null;
  var pendingFee = null;
  var stage = "amount";
  var busy = false;
  var recoveryBusy = false;

  function clean(value) {
    return String(value == null ? "" : value).trim();
  }

  function num(value) {
    var result = Number(value);
    return Number.isFinite(result) ? result : 0;
  }

  function pi(value) {
    return num(value).toFixed(2) + " Pi";
  }

  function get(id) {
    return document.getElementById(id);
  }

  function getAuth() {
    var auth = window.AlbukhrTestnetAuth;
    if (!auth || typeof auth.requireTestnetAuth !== "function") {
      throw new Error("TESTNET_AUTH_MODULE_UNAVAILABLE");
    }
    return auth;
  }

  function getInvestorApi() {
    var api = window.AlbukhrTestnetApi;
    if (!api || typeof api.getInvestorData !== "function") {
      throw new Error("TESTNET_INVESTOR_API_UNAVAILABLE");
    }
    return api;
  }

  function getTreasuryClient() {
    var api = window.AlbukhrTestnetGlobalTreasury;
    if (!api || api.network !== NETWORK ||
        typeof api.prepareWithdrawal !== "function" ||
        typeof api.assessWithdrawal !== "function" ||
        typeof api.payFee !== "function" ||
        typeof api.executeWithdrawal !== "function" ||
        typeof api.getWithdrawalStatus !== "function") {
      throw new Error("TESTNET_GLOBAL_TREASURY_CLIENT_UNAVAILABLE");
    }
    return api;
  }

  function updateWithdrawalButtons() {
    var rewardButton = get("withdrawRewardsBtn");
    var capitalButton = get("withdrawCapitalBtn");
    [rewardButton, capitalButton].forEach(function (button) {
      if (!button) return;
      button.disabled = withdrawalEnabled !== true;
      if (withdrawalEnabled) {
        button.removeAttribute("aria-disabled");
      } else {
        button.setAttribute("aria-disabled", "true");
      }
      var small = button.querySelector("small");
      if (small) {
        small.textContent = withdrawalEnabled
          ? "Enabled — eligibility checked before request"
          : (withdrawalStatusLoaded
            ? "Locked — paused by Testnet control"
            : "Locked — server status unavailable");
      }
    });
    var note = document.querySelector(".withdrawal-testnet-lock-note");
    if (note) {
      note.textContent = withdrawalEnabled
        ? "Testnet withdrawals are enabled by the server. Each request remains subject to stake eligibility, official fee assessment and payout verification."
        : (withdrawalStatusLoaded
          ? "Withdrawals are currently paused by ALBUKHR Testnet global control. This page will not accept new withdrawal requests."
          : "Withdrawal availability could not be verified with the Testnet server. Withdrawals remain locked until the server confirms their status.");
    }
  }

  async function refreshWithdrawalControl() {
    try {
      var result = await getTreasuryClient().getWithdrawalStatus();
      if (!result || result.success !== true || result.network !== NETWORK ||
          typeof result.enabled !== "boolean") {
        throw new Error("TESTNET_WITHDRAWAL_STATUS_INVALID");
      }
      withdrawalEnabled = result.enabled === true;
      withdrawalStatusLoaded = true;
      withdrawalStatusError = "";
      if (withdrawalEnabled && !investorPayload) {
        await loadProject();
        await refreshInvestorData();
      }
    } catch (error) {
      withdrawalEnabled = false;
      withdrawalStatusLoaded = false;
      withdrawalStatusError = clean(error && error.message) || "TESTNET_WITHDRAWAL_STATUS_UNAVAILABLE";
    }
    updateWithdrawalButtons();
    return withdrawalEnabled;
  }

  function projectIdentity() {
    try {
      var params = new URLSearchParams(window.location.search);
      return clean(params.get("project") || params.get("project_code") ||
        params.get("slug") || params.get("project_id")).toLowerCase();
    } catch (_) {
      return "";
    }
  }

  function stakeMatchesProject(stake, project) {
    if (!stake || typeof stake !== "object" || !project) return false;
    var code = clean(stake.project_code).toLowerCase();
    var projectCode = clean(project.project_code).toLowerCase();
    var id = clean(stake.project_id).toLowerCase();
    var projectId = clean(project.id).toLowerCase();
    var slug = clean(stake.slug).toLowerCase();
    var projectSlug = clean(project.slug).toLowerCase();

    if (projectCode && code === projectCode) return true;
    if (projectId && id === projectId) return true;
    if (projectSlug && slug === projectSlug) return true;
    return !!code && projectIdentity() === code;
  }

  function availableFor(stake, type, withdrawals) {
    var rows = Array.isArray(withdrawals) ? withdrawals : [];
    var used = rows.filter(function (row) {
      return clean(row.stake_id) === clean(stake.id) &&
        clean(row.withdrawal_type).toLowerCase() === type &&
        ["pending", "processing", "approved", "completed"].indexOf(
          clean(row.status).toLowerCase()
        ) !== -1;
    }).reduce(function (sum, row) {
      return sum + num(row.requested_amount || row.net_amount);
    }, 0);

    if (type === "reward") {
      return Math.max(0, num(stake.reward_amount) - used);
    }

    var unlockAt = Date.parse(stake.unlock_at || "");
    if (!Number.isFinite(unlockAt) || Date.now() < unlockAt) return 0;
    return Math.max(0, num(stake.amount) - used);
  }

  function findStake(type) {
    var stakes = investorPayload && Array.isArray(investorPayload.stakes)
      ? investorPayload.stakes : [];
    var withdrawals = investorPayload && Array.isArray(investorPayload.withdrawals)
      ? investorPayload.withdrawals : [];
    var investorUid = clean(investorPayload && investorPayload.user && investorPayload.user.pi_uid);

    var matches = stakes.filter(function (stake) {
      var network = clean(stake.network).toLowerCase();
      return network === NETWORK && clean(stake.pi_uid) === investorUid &&
        stakeMatchesProject(stake, currentProject) &&
        ["active", "completed"].indexOf(clean(stake.status).toLowerCase()) !== -1;
    });

    matches.sort(function (a, b) {
      return Date.parse(b.created_at || "") - Date.parse(a.created_at || "");
    });

    for (var i = 0; i < matches.length; i += 1) {
      var available = availableFor(matches[i], type, withdrawals);
      if (available >= MIN_RECEIVE) return { stake: matches[i], available: available };
    }

    if (matches.length) {
      return {
        stake: matches[0],
        available: availableFor(matches[0], type, withdrawals)
      };
    }
    return null;
  }

  function ensureModal() {
    if (get("albukhrWithdrawalModal")) return get("albukhrWithdrawalModal");

    var modal = document.createElement("div");
    modal.id = "albukhrWithdrawalModal";
    modal.className = "albukhr-withdraw-modal";
    modal.hidden = true;
    modal.innerHTML =
      '<div class="albukhr-withdraw-box" role="dialog" aria-modal="true" aria-labelledby="albukhrWithdrawTitle">' +
        '<button type="button" class="albukhr-withdraw-close" id="albukhrWithdrawClose" aria-label="Close">×</button>' +
        '<div class="section-kicker">TESTNET WITHDRAWAL</div>' +
        '<h2 id="albukhrWithdrawTitle">Withdraw</h2>' +
        '<p id="albukhrWithdrawDescription"></p>' +
        '<div class="albukhr-withdraw-balance"><span>Available from stake</span><strong id="albukhrWithdrawAvailable">0.00 Pi</strong></div>' +
        '<label class="albukhr-withdraw-label" for="albukhrWithdrawAmount">Amount to receive</label>' +
        '<div class="albukhr-amount-row"><input id="albukhrWithdrawAmount" inputmode="decimal" type="number" min="0.05" step="0.01" placeholder="0.05"><span>Pi</span></div>' +
        '<div class="albukhr-withdraw-summary">' +
          '<div><span>Server-assessed fee</span><strong id="albukhrWithdrawFee">Calculated after request</strong></div>' +
          '<div><span>Total outflow</span><strong id="albukhrWithdrawTotal">Shown after server quote</strong></div>' +
          '<div><span>Wallet receive</span><strong id="albukhrWithdrawReceive">0.00 Pi</strong></div>' +
        '</div>' +
        '<div class="albukhr-wallet-box"><span>Testnet wallet</span><strong id="albukhrWithdrawWallet">—</strong></div>' +
        '<p class="albukhr-withdraw-note">The fee is calculated by ALBUKHR Testnet policy and paid separately through an official Pi Testnet U2A payment. The server fee quote is authoritative; this screen does not estimate a fee.</p>' +
        '<p id="albukhrWithdrawStatus" class="albukhr-withdraw-status" aria-live="polite"></p>' +
        '<div class="albukhr-withdraw-actions"><button type="button" class="action-btn" id="albukhrWithdrawCancel">Cancel</button><button type="button" class="action-btn primary" id="albukhrWithdrawConfirm">Get official fee quote</button></div>' +
      '</div>';

    document.body.appendChild(modal);
    get("albukhrWithdrawClose").addEventListener("click", close);
    get("albukhrWithdrawCancel").addEventListener("click", close);
    get("albukhrWithdrawAmount").addEventListener("input", updateReceiveDisplay);
    get("albukhrWithdrawConfirm").addEventListener("click", submit);
    modal.addEventListener("click", function (event) {
      if (event.target === modal) close();
    });
    return modal;
  }

  /* Branded in-page notice: avoids the browser's native alert, which displays
     the current website URL above the message. All user-facing text is inserted
     with textContent; no server error or URL is rendered as HTML. */
  function showWithdrawalNotice(title, message, tone) {
    var old = get("albukhrWithdrawalNotice");
    if (old) old.remove();

    if (!get("albukhrWithdrawalNoticeStyles")) {
      var style = document.createElement("style");
      style.id = "albukhrWithdrawalNoticeStyles";
      style.textContent =
        ".albukhr-withdraw-notice-overlay{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(12,28,20,.58)}" +
        ".albukhr-withdraw-notice{box-sizing:border-box;width:min(100%,440px);padding:26px 24px 20px;border:1px solid #e2e9e4;border-radius:20px;background:#fff;box-shadow:0 18px 55px rgba(0,0,0,.22);font-family:inherit;color:#26372e}" +
        ".albukhr-withdraw-notice-mark{width:42px;height:42px;display:flex;align-items:center;justify-content:center;border-radius:50%;background:#eaf5ee;color:#087b45;font-size:23px;font-weight:800}" +
        ".albukhr-withdraw-notice[data-tone=warning] .albukhr-withdraw-notice-mark{background:#fff4d9;color:#a66a00}" +
        ".albukhr-withdraw-notice h3{margin:16px 0 8px;font-size:21px;line-height:1.3;color:#183d2b}" +
        ".albukhr-withdraw-notice p{margin:0;color:#66736b;font-size:15px;line-height:1.65;overflow-wrap:anywhere}" +
        ".albukhr-withdraw-notice button{display:block;min-width:100px;margin:22px 0 0 auto;padding:11px 22px;border:0;border-radius:10px;background:#087b45;color:#fff;font-family:inherit;font-size:15px;font-weight:700;cursor:pointer}" +
        ".albukhr-withdraw-notice button:focus-visible{outline:3px solid #d6b64b;outline-offset:3px}";
      document.head.appendChild(style);
    }

    var overlay = document.createElement("div");
    overlay.id = "albukhrWithdrawalNotice";
    overlay.className = "albukhr-withdraw-notice-overlay";
    overlay.setAttribute("role", "presentation");

    var panel = document.createElement("section");
    panel.className = "albukhr-withdraw-notice";
    panel.dataset.tone = tone === "warning" ? "warning" : "info";
    panel.setAttribute("role", "alertdialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-labelledby", "albukhrWithdrawalNoticeTitle");
    panel.setAttribute("aria-describedby", "albukhrWithdrawalNoticeText");

    var mark = document.createElement("div");
    mark.className = "albukhr-withdraw-notice-mark";
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = tone === "warning" ? "!" : "i";

    var heading = document.createElement("h3");
    heading.id = "albukhrWithdrawalNoticeTitle";
    heading.textContent = clean(title) || "ALBUKHR Testnet";

    var paragraph = document.createElement("p");
    paragraph.id = "albukhrWithdrawalNoticeText";
    paragraph.textContent = clean(message);

    var button = document.createElement("button");
    button.type = "button";
    button.textContent = "OK";
    button.addEventListener("click", function () { overlay.remove(); });

    panel.appendChild(mark);
    panel.appendChild(heading);
    panel.appendChild(paragraph);
    panel.appendChild(button);
    overlay.appendChild(panel);
    overlay.addEventListener("click", function (event) {
      if (event.target === overlay) overlay.remove();
    });
    document.body.appendChild(overlay);
    button.focus();
  }

  function setStatus(message, error) {
    var node = get("albukhrWithdrawStatus");
    if (!node) return;
    node.textContent = clean(message);
    node.dataset.state = error ? "error" : "normal";
  }

  function updateReceiveDisplay() {
    var amountNode = get("albukhrWithdrawAmount");
    if (!amountNode) return;
    var amount = num(amountNode.value);
    get("albukhrWithdrawReceive").textContent = pi(amount);
    if (stage === "amount") {
      get("albukhrWithdrawFee").textContent = "Calculated after request";
      get("albukhrWithdrawTotal").textContent = "Shown after server quote";
    }
    var button = get("albukhrWithdrawConfirm");
    if (button && stage === "amount") {
      button.disabled = busy || amount < MIN_RECEIVE ||
        !activeStake || amount > num(activeStake.available) + 1e-9;
    }
  }

  function feeBasisDescription(basis) {
    switch (clean(basis)) {
      case "no_fee_under_tier_daily_allowance":
        return "Daily free allowance applied by the server.";
      case "under_tier_after_allowance":
        return "Flat sub-tier fee applied after the daily free allowance.";
      case "complete_tier_fee":
        return "Fee assessed for each complete 5 Pi tier.";
      default:
        return "Fee assessed under the current Testnet policy.";
    }
  }

  function validateFeeQuote(quote, withdrawalId) {
    if (!quote || quote.network !== NETWORK ||
        clean(quote.source_type) !== "staker_withdrawal" ||
        !clean(quote.id) || !clean(quote.source_id) ||
        clean(quote.source_id) !== clean(withdrawalId)) {
      throw new Error("TESTNET_FEE_QUOTE_INVALID");
    }
    var requested = Number(quote.requested_amount);
    var recipient = Number(quote.recipient_amount);
    var fee = Number(quote.fee_amount);
    var total = Number(quote.sender_total_debit);
    if (![requested, recipient, fee, total].every(Number.isFinite) ||
        requested < MIN_RECEIVE || recipient !== requested || fee < 0 ||
        total + 1e-8 < requested || Math.abs(total - (requested + fee)) > 1e-7) {
      throw new Error("TESTNET_FEE_QUOTE_INVALID");
    }
    if (!["not_required", "payment_pending", "paid"].includes(clean(quote.fee_status))) {
      throw new Error("TESTNET_FEE_STATUS_INVALID");
    }
    return quote;
  }

  function showFeeQuote(quote) {
    var fee = num(quote.fee_amount);
    get("albukhrWithdrawFee").textContent = pi(fee);
    get("albukhrWithdrawTotal").textContent = pi(quote.sender_total_debit);
    get("albukhrWithdrawReceive").textContent = pi(quote.recipient_amount);
    get("albukhrWithdrawAmount").disabled = true;
    var note = feeBasisDescription(quote.fee_basis);
    setStatus(note + (quote.fee_policy_version
      ? " Policy version " + quote.fee_policy_version + "."
      : ""));
    var button = get("albukhrWithdrawConfirm");
    button.disabled = false;
    button.textContent = fee > 0 && quote.fee_status !== "paid"
      ? "Pay " + pi(fee) + " fee & continue"
      : "Confirm Testnet withdrawal";
    stage = "quoted";
  }

  function getUnresolvedWithdrawals() {
    if (!investorPayload || !Array.isArray(investorPayload.withdrawals)) {
      throw new Error("TESTNET_WITHDRAWAL_HISTORY_UNAVAILABLE");
    }
    return investorPayload.withdrawals.filter(function (row) {
      var status = clean(row && row.status).toLowerCase();
      if (ACTIVE_WITHDRAWAL_STATUSES.indexOf(status) !== -1) return true;
      if (TERMINAL_WITHDRAWAL_STATUSES.indexOf(status) !== -1) return false;
      throw new Error("TESTNET_WITHDRAWAL_STATUS_UNKNOWN");
    });
  }

  function setRecoveryLock(row) {
    pendingWithdrawal = {
      id: clean(row && row.id),
      status: clean(row && row.status).toLowerCase(),
      requestedAmount: num(row && row.requested_amount),
      stakeId: clean(row && row.stake_id),
      type: clean(row && row.withdrawal_type).toLowerCase()
    };
    pendingFee = null;
    activeType = pendingWithdrawal.type;
    activeStake = null;
    stage = "reconciliation";
  }

  async function recoverPendingWithdrawal(row) {
    setRecoveryLock(row);
    if (!pendingWithdrawal.id || pendingWithdrawal.status !== "pending" ||
        !["reward", "capital"].includes(pendingWithdrawal.type) ||
        pendingWithdrawal.requestedAmount < MIN_RECEIVE || !pendingWithdrawal.stakeId) {
      throw new Error("TESTNET_WITHDRAWAL_RECOVERY_RECORD_INVALID");
    }

    var modal = ensureModal();
    get("albukhrWithdrawTitle").textContent = "Resume Testnet Withdrawal";
    get("albukhrWithdrawDescription").textContent =
      "An existing Testnet withdrawal request was found. Review its official fee quote before choosing whether to continue.";
    var balanceLabel = modal.querySelector(".albukhr-withdraw-balance span");
    if (balanceLabel) balanceLabel.textContent = "Existing request amount";
    get("albukhrWithdrawAvailable").textContent = pi(pendingWithdrawal.requestedAmount);
    var amountNode = get("albukhrWithdrawAmount");
    amountNode.value = String(pendingWithdrawal.requestedAmount);
    amountNode.disabled = true;
    var walletNode = get("albukhrWithdrawWallet");
    if (walletNode && walletNode.parentNode) walletNode.parentNode.hidden = true;
    var button = get("albukhrWithdrawConfirm");
    button.disabled = true;
    button.textContent = "Restoring official fee quote…";
    setStatus("Checking the existing Testnet request. Recovery will not initiate a fee payment or payout.");
    modal.hidden = false;

    try {
      var result = await getTreasuryClient().assessWithdrawal(pendingWithdrawal.id);
      if (!result || result.success !== true || result.network !== NETWORK ||
          clean(result.withdrawal_id) !== pendingWithdrawal.id || !result.fee) {
        throw new Error("TESTNET_WITHDRAWAL_RECOVERY_RESPONSE_INVALID");
      }
      pendingFee = validateFeeQuote(result.fee, pendingWithdrawal.id);
      if (Math.abs(num(pendingFee.requested_amount) - pendingWithdrawal.requestedAmount) > 1e-7) {
        throw new Error("TESTNET_WITHDRAWAL_RECOVERY_AMOUNT_MISMATCH");
      }
      showFeeQuote(pendingFee);
      setStatus(
        "Existing request restored. " + feeBasisDescription(pendingFee.fee_basis) +
        " Recovery itself did not initiate a fee payment or payout. Use the confirmation button only after reviewing the quote."
      );
      return true;
    } catch (error) {
      stage = "reconciliation";
      button.disabled = true;
      button.textContent = "Reconciliation required";
      setStatus(
        "The existing withdrawal was found, but its official fee quote could not be verified. Do not create another request. Administrator reconciliation is required.",
        true
      );
      console.error("[ALBUKHR TESTNET WITHDRAWAL RECOVERY]", error);
      return false;
    }
  }

  async function open(type) {
    if (type !== "reward" && type !== "capital") {
      showWithdrawalNotice(
        "Invalid withdrawal type",
        "Please choose either a reward withdrawal or a capital withdrawal.",
        "warning"
      );
      return;
    }
    if (recoveryBusy) return;
    recoveryBusy = true;
    try {
      if (!await refreshWithdrawalControl()) {
        showWithdrawalNotice(
          withdrawalStatusLoaded ? "Withdrawals temporarily unavailable" : "Connection check required",
          withdrawalStatusLoaded
            ? "Testnet withdrawals are currently paused by ALBUKHR global control. No withdrawal request was started."
            : "We could not verify Testnet withdrawal availability. Please check your connection and try again.",
          "warning"
        );
        return;
      }

      await loadProject();
      await refreshInvestorData();
      var unresolved = getUnresolvedWithdrawals();
      if (unresolved.length > 1) {
        pendingWithdrawal = null;
        pendingFee = null;
        stage = "reconciliation";
        var existingModal = get("albukhrWithdrawalModal");
        if (existingModal) existingModal.hidden = true;
        showWithdrawalNotice(
          "Multiple withdrawals need review",
          "More than one Testnet withdrawal request is still unresolved. No new request, fee payment or payout was started. Please ask a Testnet administrator to review the existing requests.",
          "warning"
        );
        return;
      }
      if (unresolved.length === 1) {
        var existing = unresolved[0];
        if (clean(existing.status).toLowerCase() === "pending") {
          await recoverPendingWithdrawal(existing);
          return;
        }
        setRecoveryLock(existing);
        showWithdrawalNotice(
          "Withdrawal reconciliation required",
          "An existing Testnet withdrawal is already approved or processing. Do not submit another request. A Testnet administrator must reconcile the existing request first.",
          "warning"
        );
        return;
      }

      pendingWithdrawal = null;
      pendingFee = null;
      activeType = null;
      activeStake = null;
      stage = "amount";

      var session = await getAuth().requireTestnetAuth({ redirectOnFailure: false });
      if (!session || !session.wallet_address) throw new Error("TESTNET_SESSION_REQUIRED");
      var stakeInfo = findStake(type);
      if (!stakeInfo) throw new Error("NO_TESTNET_STAKE_FOR_PROJECT");

      activeType = type;
      activeStake = stakeInfo;
      stage = "amount";
      pendingFee = null;

      var modal = ensureModal();
      get("albukhrWithdrawTitle").textContent =
        type === "reward" ? "Withdraw Rewards" : "Withdraw Capital";
      get("albukhrWithdrawDescription").textContent =
        type === "reward"
          ? "Request a reward withdrawal from this Testnet stake."
          : "The capital unlock time has been reached for this Testnet stake.";
      var balanceLabel = modal.querySelector(".albukhr-withdraw-balance span");
      if (balanceLabel) balanceLabel.textContent = "Available from stake";
      get("albukhrWithdrawAvailable").textContent = pi(stakeInfo.available);
      get("albukhrWithdrawWallet").textContent = clean(session.wallet_address);
      var walletNode = get("albukhrWithdrawWallet");
      if (walletNode && walletNode.parentNode) walletNode.parentNode.hidden = false;

      var amount = get("albukhrWithdrawAmount");
      amount.value = "";
      amount.min = String(MIN_RECEIVE);
      amount.max = num(stakeInfo.available).toFixed(7);
      amount.disabled = false;
      get("albukhrWithdrawConfirm").textContent = "Get official fee quote";
      setStatus("The server will calculate the current daily tier allowance and fee after the request is prepared.");
      updateReceiveDisplay();
      modal.hidden = false;
      try { amount.focus(); } catch (_) {}
    } catch (error) {
      var message = clean(error && error.message);
      if (message === "NO_TESTNET_STAKE_FOR_PROJECT") {
        showWithdrawalNotice(
          "No eligible stake found",
          "There is no eligible Testnet stake available for withdrawal in this project.",
          "warning"
        );
      } else if (message === "TESTNET_SESSION_REQUIRED") {
        showWithdrawalNotice(
          "Testnet session required",
          "Your Testnet session has expired or is unavailable. Please sign in again, then retry.",
          "warning"
        );
      } else {
        console.error("[ALBUKHR WITHDRAWAL UI]", error);
        showWithdrawalNotice(
          "Unable to open withdrawal",
          "We could not verify Testnet investor data or open the withdrawal form. No new request was started. Please refresh the page and try again.",
          "warning"
        );
      }
    } finally {
      recoveryBusy = false;
    }
  }

  function close() {
    var modal = get("albukhrWithdrawalModal");
    if (modal) modal.hidden = true;
    if (!pendingWithdrawal) {
      activeType = null;
      activeStake = null;
      pendingFee = null;
      stage = "amount";
    }
  }

  async function refreshInvestorData() {
    var payload = await getInvestorApi().getInvestorData();
    if (!payload || payload.success !== true || payload.network !== NETWORK ||
        !payload.user || !clean(payload.user.pi_uid) ||
        !Array.isArray(payload.stakes) || !Array.isArray(payload.withdrawals)) {
      throw new Error("TESTNET_INVESTOR_DATA_INVALID");
    }
    var investorUid = clean(payload.user.pi_uid);
    var invalidStake = payload.stakes.some(function (row) {
      return !row || clean(row.pi_uid) !== investorUid ||
        clean(row.network).toLowerCase() !== NETWORK;
    });
    var invalidWithdrawal = payload.withdrawals.some(function (row) {
      return !row || !clean(row.id) || clean(row.pi_uid) !== investorUid ||
        clean(row.network).toLowerCase() !== NETWORK;
    });
    if (invalidStake || invalidWithdrawal) {
      throw new Error("TESTNET_INVESTOR_IDENTITY_CONTRACT_FAILED");
    }
    investorPayload = payload;
    return investorPayload;
  }

  async function prepareWithdrawal() {
    if (!activeStake || !activeType) throw new Error("TESTNET_WITHDRAWAL_CONTEXT_REQUIRED");
    var amount = num(get("albukhrWithdrawAmount").value);
    if (amount < MIN_RECEIVE) throw new Error("MINIMUM_STAKER_WITHDRAWAL_IS_0.05_PI");
    if (amount > num(activeStake.available) + 1e-9) {
      throw new Error("WITHDRAWAL_AMOUNT_EXCEEDS_AVAILABLE_BALANCE");
    }

    var session = await getAuth().requireTestnetAuth({ redirectOnFailure: false });
    var wallet = clean(session && session.wallet_address);
    if (!wallet) throw new Error("TESTNET_WALLET_REQUIRED");

    setStatus("Preparing the request and obtaining the official server fee quote…");
    var result = await getTreasuryClient().prepareWithdrawal({
      stakeId: clean(activeStake.stake.id),
      withdrawalType: activeType,
      requestedAmount: amount,
      walletAddress: wallet
    });

    if (!result || result.success !== true || result.network !== NETWORK ||
        !result.withdrawal || !clean(result.withdrawal.id)) {
      throw new Error("TESTNET_WITHDRAWAL_PREPARE_RESPONSE_INVALID");
    }

    pendingWithdrawal = {
      id: clean(result.withdrawal.id),
      status: clean(result.withdrawal.status),
      requestedAmount: amount,
      stakeId: clean(activeStake.stake.id),
      type: activeType
    };
    /*
     * The server has already created a withdrawal record at this point.
     * Lock the form before validating the quote so an invalid/incomplete
     * quote cannot send the user back to the amount stage and create a
     * duplicate request on the next tap. Only a validated quote unlocks
     * the next, explicit confirmation stage.
     */
    stage = "reconciliation";
    if (!result.fee) {
      throw new Error("TESTNET_FEE_QUOTE_INVALID");
    }
    pendingFee = validateFeeQuote(result.fee, pendingWithdrawal.id);
    showFeeQuote(pendingFee);
    await refreshInvestorData().catch(function () {});
    return result;
  }

  async function completeWithdrawal() {
    if (!pendingWithdrawal || !pendingFee) throw new Error("TESTNET_WITHDRAWAL_NOT_PREPARED");
    var client = getTreasuryClient();
    var fee = num(pendingFee.fee_amount);

    if (fee > 0 && clean(pendingFee.fee_status) !== "paid") {
      setStatus("Opening the official Pi Testnet fee payment…");
      await client.payFee(pendingFee);
    }

    if (!await refreshWithdrawalControl()) {
      throw new Error("TESTNET_WITHDRAWALS_PAUSED");
    }
    setStatus("Fee requirement satisfied. Submitting the Testnet withdrawal payout…");
    var result = await client.executeWithdrawal(pendingWithdrawal.id);
    if (!result || result.success !== true || result.network !== NETWORK ||
        result.payout !== "completed" || !clean(result.txid)) {
      throw new Error("TESTNET_PAYOUT_RESULT_UNVERIFIED");
    }

    setStatus("Testnet withdrawal completed. TxID: " + clean(result.txid));
    window.dispatchEvent(new CustomEvent("albukhr:testnet-withdrawal-completed", {
      detail: {
        network: NETWORK,
        type: pendingWithdrawal.type,
        withdrawalId: pendingWithdrawal.id,
        txid: clean(result.txid)
      }
    }));

    pendingWithdrawal = null;
    pendingFee = null;
    stage = "amount";
    await refreshInvestorData().catch(function () {});
    window.setTimeout(close, 1800);
    return result;
  }

  async function submit() {
    if (busy) return;
    var button = get("albukhrWithdrawConfirm");
    if (!button) return;
    busy = true;
    button.disabled = true;

    try {
      if (!await refreshWithdrawalControl()) {
        throw new Error(withdrawalStatusLoaded
          ? "TESTNET_WITHDRAWALS_PAUSED"
          : "TESTNET_WITHDRAWAL_STATUS_UNAVAILABLE");
      }
      if (stage === "amount") {
        await prepareWithdrawal();
      } else if (stage === "quoted") {
        await completeWithdrawal();
      } else {
        throw new Error("TESTNET_WITHDRAWAL_RECONCILIATION_REQUIRED");
      }
    } catch (error) {
      console.error("[ALBUKHR TESTNET WITHDRAWAL]", error);
      var message = clean(error && error.message);
      if (error && error.body && typeof error.body === "object") {
        message = clean(error.body.message || error.body.error) || message;
      }
      if (message === "TESTNET_WITHDRAWALS_PAUSED" ||
          message === "TESTNET_WITHDRAWAL_STATUS_UNAVAILABLE") {
        setStatus(message === "TESTNET_WITHDRAWALS_PAUSED"
          ? "Global Testnet Withdrawals are paused. No payout was initiated by this action."
          : "The server withdrawal status could not be verified. No payout was initiated by this action.", true);
        button.disabled = true;
      } else if (stage === "quoted" && pendingWithdrawal) {
        // Do not auto-retry a payment or payout after an uncertain result.
        // The operator must reconcile before any further attempt.
        stage = "reconciliation";
        setStatus((message || "The fee or payout result is uncertain.") +
          " Do not submit another payment or payout; administrator reconciliation is required.", true);
        button.textContent = "Reconciliation required";
      } else if (pendingWithdrawal && !pendingFee) {
        stage = "reconciliation";
        setStatus(
          "The server may already have created this withdrawal, but its fee quote could not be verified. Do not submit again. Administrator reconciliation is required.",
          true
        );
        button.textContent = "Reconciliation required";
        button.disabled = true;
      } else {
        var friendlyMessage = message === "TESTNET_WITHDRAWAL_NETWORK_ERROR"
          ? "The connection was interrupted. Check the withdrawal status before trying again."
          : (message || "Testnet withdrawal preparation failed.");
        setStatus(friendlyMessage, true);
        button.disabled = false;
      }
    } finally {
      busy = false;
      if (stage === "reconciliation") button.disabled = true;
    }
  }

  async function loadProject() {
    var registry = window.AlbukhrTestnetRegistry;
    if (!registry || typeof registry.resolve !== "function") return null;
    var identity = projectIdentity();
    var project = registry.resolve(identity);
    if (!project && typeof registry.load === "function") {
      await registry.load(false);
      project = registry.resolve(identity);
    }
    if (!project || clean(project.network).toLowerCase() !== NETWORK) return null;
    currentProject = project;
    return project;
  }

  function wireButtons() {
    var rewardButton = get("withdrawRewardsBtn");
    var capitalButton = get("withdrawCapitalBtn");
    if (!buttonsWired) {
      if (rewardButton) rewardButton.addEventListener("click", function () { open("reward"); });
      if (capitalButton) capitalButton.addEventListener("click", function () { open("capital"); });
      buttonsWired = true;
    }
    updateWithdrawalButtons();
  }

  async function init() {
    if (initialized) return;
    initialized = true;
    wireButtons();
    window.addEventListener("focus", refreshWithdrawalControl);
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) refreshWithdrawalControl();
    });
    try {
      await getAuth().requireTestnetAuth({ redirectOnFailure: false });
      getTreasuryClient();
      await refreshWithdrawalControl();
      window.addEventListener("albukhr:testnet-project-loaded", async function (event) {
        if (event.detail && event.detail.project) currentProject = event.detail.project;
        if (withdrawalEnabled) await refreshInvestorData().catch(function () {});
      });
    } catch (error) {
      console.error("[ALBUKHR TESTNET WITHDRAWAL INIT]", error);
      withdrawalEnabled = false;
      withdrawalStatusLoaded = false;
      withdrawalStatusError = clean(error && error.message) || "TESTNET_WITHDRAWAL_STATUS_UNAVAILABLE";
      wireButtons();
    }
  }

  var publicApi = {
    open: open,
    close: close,
    refresh: refreshInvestorData,
    refreshStatus: refreshWithdrawalControl,
    feeBasisDescription: feeBasisDescription,
    validateFeeQuote: validateFeeQuote
  };
  try {
    Object.defineProperty(publicApi, "enabled", {
      enumerable: true,
      get: function () { return withdrawalEnabled === true; }
    });
    Object.freeze(publicApi);
  } catch (_) {}
  window.AlbukhrTestnetWithdrawal = publicApi;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})(window, document);
