/* ALBUKHR TESTNET PROJECT OWNER ACTIVITY HISTORY v3
 * Unified, read-only history for Project Liquidity Contributions and Owner Withdrawals.
 * The authenticated Testnet owner API is the only data source.
 */
(function (window, document) {
  "use strict";

  var API = "https://vhvkwvngmrlgyzwemttt.supabase.co/functions/v1/testnet-project-owner";
  var NETWORK = "testnet";
  var HOST = "test.albukhr.com";
  var busy = false;
  var pendingTimer = null;

  function clean(v) { return String(v == null ? "" : v).trim(); }
  function lower(v) { return clean(v).toLowerCase(); }
  function byId(id) { return document.getElementById(id); }
  function num(v) { var n = Number(v); return Number.isFinite(n) ? n : 0; }
  function pi(v) {
    return num(v).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 7
    }) + " Pi";
  }
  function date(v) {
    var d = new Date(v);
    return Number.isNaN(d.getTime()) ? "Date unavailable" : d.toLocaleString();
  }

  function setSummary(v) {
    var node = byId("ownerActivitySummary");
    if (node) node.textContent = clean(v);
  }

  function setState(title, message) {
    var list = byId("ownerActivityHistory");
    if (!list) return;
    list.replaceChildren();
    var card = document.createElement("div");
    card.className = "owner-activity-empty";
    var heading = document.createElement("strong");
    heading.textContent = title;
    var paragraph = document.createElement("p");
    paragraph.textContent = clean(message);
    card.appendChild(heading);
    card.appendChild(paragraph);
    list.appendChild(card);
    list.setAttribute("aria-busy", "false");
  }

  function validateEnvironment() {
    var env = window.ALBukhrEnvironment;
    if (!env || typeof env.isKnown !== "function" ||
        typeof env.isTestnet !== "function" ||
        typeof env.getNetwork !== "function" ||
        !env.isKnown() || !env.isTestnet() || env.getNetwork() !== NETWORK) {
      throw new Error("TESTNET_ENVIRONMENT_REQUIRED");
    }
    var host = typeof env.getHostname === "function"
      ? clean(env.getHostname()).toLowerCase()
      : clean(window.location.hostname).toLowerCase();
    if (host !== HOST) throw new Error("TESTNET_HOST_REQUIRED");
  }

  function requestedProjectRef() {
    var p = new URLSearchParams(window.location.search || "");
    return clean(p.get("project") || p.get("project_id") || p.get("project_code") || p.get("slug"));
  }

  function projectMatches(project, requested) {
    if (!project || lower(project.network) !== NETWORK) return false;
    if (!requested) return true;
    var ref = lower(requested);
    return ref === lower(project.id) ||
      ref === lower(project.project_code) ||
      ref === lower(project.slug);
  }

  function apiError(payload, response) {
    return clean(payload && (payload.error || payload.message)) ||
      ("OWNER_API_HTTP_" + (response ? response.status : "ERROR"));
  }

  async function fetchOwnerState() {
    validateEnvironment();

    var ref = requestedProjectRef();
    if (!ref) throw new Error("PROJECT_ID_REQUIRED");

    var auth = window.AlbukhrTestnetAuth;
    if (!auth || typeof auth.requireTestnetAuth !== "function" ||
        typeof auth.getSessionToken !== "function") {
      throw new Error("TESTNET_AUTH_MODULE_UNAVAILABLE");
    }

    var session = await auth.requireTestnetAuth({ redirectOnFailure: true });
    if (!session || session.network !== NETWORK) {
      throw new Error("TESTNET_SESSION_REQUIRED");
    }

    var token = clean(auth.getSessionToken());
    if (!token) throw new Error("TESTNET_SESSION_REQUIRED");

    var response = await fetch(API + "?project_id=" + encodeURIComponent(ref), {
      method: "GET",
      headers: {
        "Accept": "application/json",
        "X-Testnet-Session": token
      },
      cache: "no-store",
      credentials: "omit"
    });

    var payload = null;
    try { payload = await response.json(); } catch (_) {}

    if (!response.ok || !payload || payload.ok !== true || lower(payload.network) !== NETWORK) {
      throw new Error(apiError(payload, response));
    }
    if (!payload.owner || !clean(payload.owner.user_id) ||
        lower(payload.owner.network) !== NETWORK) {
      throw new Error("TESTNET_OWNER_IDENTITY_INVALID");
    }
    if (!Array.isArray(payload.projects)) {
      throw new Error("OWNER_PROJECT_RESPONSE_INVALID");
    }

    var selected = payload.projects.find(function (row) {
      return projectMatches(row && row.project, ref);
    });

    if (!selected || !selected.project || lower(selected.project.network) !== NETWORK) {
      throw new Error("OWNER_PROJECT_SCOPE_MISMATCH");
    }

    if (!Array.isArray(selected.withdrawals)) {
      throw new Error("OWNER_WITHDRAWAL_HISTORY_MISSING");
    }

    return selected;
  }

  function statusForWithdrawal(row) {
    var s = lower(row.status || "pending");
    if (s === "completed" || s === "paid" || s === "settled") return {label:s.toUpperCase(), css:"success"};
    if (s === "rejected" || s === "failed" || s === "cancelled") return {label:s.toUpperCase(), css:"danger"};
    if (s === "approved") return {label:"APPROVED", css:"success"};
    return {label:s.toUpperCase(), css:"pending"};
  }

  function statusForLiquidity(row) {
    var payment = lower(row.pi_status);
    var verification = lower(row.verification_status);
    if (payment === "completed" && verification === "verified") return {label:"VERIFIED", css:"success"};
    if (payment === "completed") return {label:"COMPLETED · VERIFICATION PENDING", css:"pending"};
    if (payment === "cancelled") return {label:"CANCELLED", css:"danger"};
    if (payment === "failed") return {label:"FAILED", css:"danger"};
    if (payment === "pending" || payment === "created" || !payment) return {label:"PENDING", css:"pending"};
    return {label:payment.toUpperCase(), css:"neutral"};
  }

  function makeTimeline(projectState) {
    var items = [];
    var withdrawals = projectState.withdrawals || [];
    var liquidity = projectState.liquidity_payments;

    withdrawals.forEach(function (row) {
      if (!row || lower(row.network) !== NETWORK) return;
      var amount = row.net_amount == null ? num(row.requested_amount) : num(row.net_amount);
      items.push({
        kind:"withdrawal",
        title:"Project Owner Withdrawal",
        amount:amount,
        dateValue:row.created_at,
        status:statusForWithdrawal(row),
        wallet:clean(row.wallet_address),
        requested:num(row.requested_amount),
        fee:num(row.fee_amount),
        txid:clean(row.txid)
      });
    });

    if (Array.isArray(liquidity)) {
      liquidity.forEach(function (row) {
        if (!row || lower(row.network) !== NETWORK || lower(row.action) !== "add_liquidity") return;
        items.push({
          kind:"liquidity",
          title:"Project Liquidity Contribution",
          amount:num(row.amount),
          dateValue:row.created_at,
          status:statusForLiquidity(row),
          verification:clean(row.verification_status),
          reference:clean(row.verification_reference),
          txid:clean(row.payment_id)
        });
      });
    }

    items.sort(function (a,b) {
      return (Date.parse(b.dateValue) || 0) - (Date.parse(a.dateValue) || 0);
    });
    return {items:items, liquidityAvailable:Array.isArray(liquidity)};
  }

  function appendText(parent, tag, className, value) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = clean(value);
    parent.appendChild(node);
    return node;
  }

  function shortWallet(address) {
    var value = clean(address);
    if (!value) return "";
    if (value.length <= 10) return value;
    return value.slice(0,5) + "..." + value.slice(-5);
  }

  function render(projectState) {
    var list = byId("ownerActivityHistory");
    if (!list) return;
    list.replaceChildren();

    var timeline = makeTimeline(projectState);
    var items = timeline.items;

    setSummary(items.length + (items.length === 1 ? " activity record" : " activity records") +
      " · " + clean(projectState.project && projectState.project.project_code));

    if (!timeline.liquidityAvailable) {
      appendText(list, "div", "owner-activity-api-warning",
        "The current Testnet Owner API has not returned Project Liquidity History yet. Deploy the updated testnet-project-owner Edge Function from this package to load older contributions.");
    }

    if (!items.length) {
      var empty = document.createElement("div");
      empty.className = "owner-activity-empty";
      appendText(empty, "strong", "", "No Owner activity records yet");
      appendText(empty, "p", "", "Liquidity contributions and Owner withdrawal requests will appear here after they are recorded by the Testnet server.");
      list.appendChild(empty);
      list.setAttribute("aria-busy", "false");
      return;
    }

    items.forEach(function (item) {
      var card = document.createElement("article");
      card.className = "owner-activity-record " + item.kind;

      var top = document.createElement("div");
      top.className = "owner-activity-record-top";
      var identity = document.createElement("div");
      identity.className = "owner-activity-identity";
      appendText(identity, "span", "owner-activity-type",
        item.kind === "liquidity" ? "PROJECT LIQUIDITY" : "OWNER WITHDRAWAL");
      appendText(identity, "strong", "owner-activity-title", item.title);
      var badge = appendText(top, "span", "owner-activity-status " + item.status.css, item.status.label);
      top.insertBefore(identity, badge);
      card.appendChild(top);

      appendText(card, "strong", "owner-activity-amount", pi(item.amount));

      if (item.kind === "withdrawal") {
        var info = document.createElement("div");
        info.className = "owner-activity-meta";
        if (item.requested > 0 && item.requested !== item.amount) {
          appendText(info, "span", "", "Requested: " + pi(item.requested));
          appendText(info, "span", "", "Net: " + pi(item.amount));
        }
        if (item.fee > 0) appendText(info, "span", "", "Fee: " + pi(item.fee));
        if (item.wallet) {
          appendText(info, "span", "owner-activity-wallet", "Wallet: " + shortWallet(item.wallet));
        } else {
          appendText(info, "span", "owner-activity-wallet missing", "Destination wallet not recorded");
        }
        if (item.txid) appendText(info, "span", "owner-activity-reference", "TXID: " + item.txid);
        card.appendChild(info);
      } else {
        var infoLiquidity = document.createElement("div");
        infoLiquidity.className = "owner-activity-meta";
        appendText(infoLiquidity, "span", "", "Payment: " + (item.status.label || "RECORDED"));
        if (item.verification) appendText(infoLiquidity, "span", "", "Verification: " + item.verification.toUpperCase());
        if (item.reference) appendText(infoLiquidity, "span", "owner-activity-reference", "Reference: " + item.reference);
        card.appendChild(infoLiquidity);
      }

      appendText(card, "time", "owner-activity-date", date(item.dateValue));
      list.appendChild(card);
    });

    list.setAttribute("aria-busy", "false");
  }

  async function refresh() {
    if (busy) return;
    busy = true;
    var button = byId("refreshOwnerBtn");
    var list = byId("ownerActivityHistory");
    if (button) button.disabled = true;
    if (list) list.setAttribute("aria-busy", "true");

    try {
      var projectState = await fetchOwnerState();
      render(projectState);
    } catch (error) {
      console.error("[ALBUKHR TESTNET OWNER ACTIVITY HISTORY]", error);
      setSummary("Testnet Owner history");
      setState("Owner history unavailable",
        clean(error && error.message) || "Unable to load Testnet Owner activity.");
    } finally {
      busy = false;
      if (button) button.disabled = false;
    }
  }

  var refreshButton = byId("refreshOwnerBtn");
  if (refreshButton) {
    refreshButton.addEventListener("click", function () {
      window.setTimeout(refresh, 0);
    });
  }

  /* Refresh the combined timeline after the existing Owner script reports a successful withdrawal. */
  var withdrawStatus = byId("withdrawStatus");
  if (withdrawStatus && typeof MutationObserver !== "undefined") {
    var observer = new MutationObserver(function () {
      if (/submitted successfully|request submitted/i.test(clean(withdrawStatus.textContent))) {
        window.clearTimeout(pendingTimer);
        pendingTimer = window.setTimeout(refresh, 700);
      }
    });
    observer.observe(withdrawStatus, {childList:true,characterData:true,subtree:true});
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", refresh, {once:true});
  } else {
    refresh();
  }
})(window, document);
