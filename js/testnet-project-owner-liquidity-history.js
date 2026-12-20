/* ALBUKHR TESTNET PROJECT OWNER LIQUIDITY HISTORY v1
 * Read-only history for project_liquidity_payments.
 * Does not write to the owner ledger or change Owner Balance.
 */
(function (window, document) {
  "use strict";
  var API = "https://vhvkwvngmrlgyzwemttt.supabase.co/functions/v1/testnet-project-owner";
  var NETWORK = "testnet";
  var HOST = "test.albukhr.com";
  var loading = false;

  function clean(v) { return String(v == null ? "" : v).trim(); }
  function lower(v) { return clean(v).toLowerCase(); }
  function byId(id) { return document.getElementById(id); }
  function num(v) { var n = Number(v); return Number.isFinite(n) ? n : 0; }
  function pi(v) {
    return num(v).toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:7}) + " Pi";
  }
  function date(v) {
    var d = new Date(v);
    return Number.isNaN(d.getTime()) ? "Date unavailable" : d.toLocaleString();
  }
  function projectId() {
    var p = new URLSearchParams(window.location.search || "");
    return clean(p.get("project") || p.get("project_id"));
  }
  function validateEnvironment() {
    var env = window.ALBukhrEnvironment;
    if (!env || typeof env.isKnown !== "function" || typeof env.isTestnet !== "function" ||
        typeof env.getNetwork !== "function" || !env.isKnown() || !env.isTestnet() ||
        env.getNetwork() !== NETWORK) throw new Error("TESTNET_ENVIRONMENT_REQUIRED");
    var host = typeof env.getHostname === "function" ? lower(env.getHostname()) : lower(window.location.hostname);
    if (host !== HOST) throw new Error("TESTNET_HOST_REQUIRED");
  }
  function ensureStyles() {
    if (document.getElementById("ownerLiquidityHistoryStyles")) return;
    var link = document.createElement("link");
    link.id = "ownerLiquidityHistoryStyles";
    link.rel = "stylesheet";
    link.href = "css/testnet-project-owner-liquidity-history.css?v=20261220-owner-liquidity-history1";
    document.head.appendChild(link);
  }
  function ensurePanel() {
    var existing = byId("projectLiquidityHistoryPanel");
    if (existing) return existing;
    var addButton = byId("addLiquidityBtn");
    var addPanel = addButton && addButton.closest(".panel");
    if (!addPanel) return null;

    var panel = document.createElement("section");
    panel.id = "projectLiquidityHistoryPanel";
    panel.className = "panel owner-liquidity-history-panel";
    panel.setAttribute("aria-labelledby", "projectLiquidityHistoryTitle");

    var head = document.createElement("div");
    head.className = "section-head";
    var titleWrap = document.createElement("div");
    var kicker = document.createElement("span");
    kicker.className = "owner-kicker";
    kicker.textContent = "HISTORY";
    var title = document.createElement("h2");
    title.id = "projectLiquidityHistoryTitle";
    title.textContent = "Project Liquidity History";
    titleWrap.appendChild(kicker);
    titleWrap.appendChild(title);
    var refresh = document.createElement("button");
    refresh.id = "refreshLiquidityHistoryBtn";
    refresh.className = "small-button";
    refresh.type = "button";
    refresh.textContent = "Refresh";
    head.appendChild(titleWrap);
    head.appendChild(refresh);
    panel.appendChild(head);

    var note = document.createElement("p");
    note.className = "muted";
    note.textContent = "Records of Testnet liquidity contributions made to this project's Treasury. This history is separate from Owner Balance and Owner Withdrawals.";
    panel.appendChild(note);

    var list = document.createElement("div");
    list.id = "projectLiquidityHistory";
    list.className = "owner-liquidity-history-list";
    list.setAttribute("aria-live", "polite");
    list.setAttribute("aria-busy", "true");
    var loadingState = document.createElement("div");
    loadingState.className = "owner-liquidity-empty";
    loadingState.textContent = "Loading project liquidity history…";
    list.appendChild(loadingState);
    panel.appendChild(list);
    addPanel.insertAdjacentElement("afterend", panel);
    refresh.addEventListener("click", refreshHistory);
    return panel;
  }
  function setState(title, message) {
    var list = byId("projectLiquidityHistory");
    if (!list) return;
    list.replaceChildren();
    var box = document.createElement("div");
    box.className = "owner-liquidity-empty";
    var strong = document.createElement("strong");
    strong.textContent = title;
    var p = document.createElement("p");
    p.textContent = message || "";
    box.appendChild(strong);
    box.appendChild(p);
    list.appendChild(box);
    list.setAttribute("aria-busy", "false");
  }
  function label(row) {
    var payment = lower(row.pi_status);
    var verification = lower(row.verification_status);
    if (payment === "completed" && verification === "verified") return {text:"VERIFIED", cls:"verified"};
    if (payment === "completed") return {text:"COMPLETED · VERIFICATION PENDING", cls:"pending"};
    if (payment === "cancelled") return {text:"CANCELLED", cls:"cancelled"};
    if (payment === "failed") return {text:"FAILED", cls:"failed"};
    if (payment === "pending" || payment === "created" || !payment) return {text:"PENDING", cls:"pending"};
    return {text:payment.toUpperCase(), cls:"neutral"};
  }
  function render(rows) {
    var list = byId("projectLiquidityHistory");
    if (!list) return;
    list.replaceChildren();
    rows = Array.isArray(rows) ? rows.slice() : [];
    rows = rows.filter(function (r) {
      return r && lower(r.network) === NETWORK && lower(r.action) === "add_liquidity";
    }).sort(function (a,b) { return (Date.parse(b.created_at)||0) - (Date.parse(a.created_at)||0); });
    if (!rows.length) {
      setState("No liquidity contributions yet", "Project liquidity payment attempts will appear here.");
      return;
    }
    rows.forEach(function (row) {
      var card = document.createElement("article");
      card.className = "owner-liquidity-record";
      var top = document.createElement("div");
      top.className = "owner-liquidity-record-top";
      var amount = document.createElement("strong");
      amount.className = "owner-liquidity-amount";
      amount.textContent = pi(row.amount);
      var statusData = label(row);
      var badge = document.createElement("span");
      badge.className = "owner-liquidity-status " + statusData.cls;
      badge.textContent = statusData.text;
      top.appendChild(amount);
      top.appendChild(badge);
      card.appendChild(top);

      var detail = document.createElement("div");
      detail.className = "owner-liquidity-detail";
      var paymentState = document.createElement("span");
      paymentState.textContent = "Payment: " + (clean(row.pi_status) || "unknown").toUpperCase();
      var verificationState = document.createElement("span");
      verificationState.textContent = "Verification: " + (clean(row.verification_status) || "pending").toUpperCase();
      detail.appendChild(paymentState);
      detail.appendChild(verificationState);
      card.appendChild(detail);

      var time = document.createElement("time");
      time.className = "owner-liquidity-date";
      time.textContent = date(row.created_at);
      card.appendChild(time);
      if (row.verification_reference) {
        var reference = document.createElement("p");
        reference.className = "owner-liquidity-reference";
        reference.textContent = "Verification reference: " + clean(row.verification_reference);
        reference.setAttribute("dir", "ltr");
        card.appendChild(reference);
      }
      list.appendChild(card);
    });
    list.setAttribute("aria-busy", "false");
  }
  async function refreshHistory() {
    if (loading) return;
    loading = true;
    var button = byId("refreshLiquidityHistoryBtn");
    if (button) button.disabled = true;
    var list = byId("projectLiquidityHistory");
    if (list) list.setAttribute("aria-busy", "true");
    try {
      validateEnvironment();
      var id = projectId();
      if (!id) throw new Error("PROJECT_ID_REQUIRED");
      var auth = window.AlbukhrTestnetAuth;
      if (!auth || typeof auth.requireTestnetAuth !== "function" || typeof auth.getSessionToken !== "function") {
        throw new Error("TESTNET_AUTH_MODULE_UNAVAILABLE");
      }
      var session = await auth.requireTestnetAuth({redirectOnFailure:true});
      if (!session || session.network !== NETWORK) throw new Error("TESTNET_SESSION_REQUIRED");
      var token = clean(auth.getSessionToken());
      if (!token) throw new Error("TESTNET_SESSION_REQUIRED");

      var response = await fetch(API + "?project_id=" + encodeURIComponent(id), {
        method:"GET",
        headers:{"Accept":"application/json", "X-Testnet-Session":token},
        cache:"no-store",
        credentials:"omit"
      });
      var payload = null;
      try { payload = await response.json(); } catch (_) {}
      if (!response.ok || !payload || payload.ok !== true || lower(payload.network) !== NETWORK || !Array.isArray(payload.projects)) {
        throw new Error(clean(payload && payload.error) || "OWNER_LIQUIDITY_HISTORY_READ_FAILED");
      }
      var project = payload.projects.find(function (item) {
        return clean(item && item.project && item.project.id) === id;
      }) || payload.projects[0];
      if (!project || !project.project || lower(project.project.network) !== NETWORK || clean(project.project.id) !== id) {
        throw new Error("TESTNET_PROJECT_SCOPE_MISMATCH");
      }
      render(project.liquidity_payments || []);
    } catch (error) {
      console.error("[ALBUKHR TESTNET OWNER LIQUIDITY HISTORY]", error);
      setState("Liquidity history unavailable", clean(error && error.message) || "Could not load this project's Testnet liquidity history.");
    } finally {
      loading = false;
      if (button) button.disabled = false;
    }
  }
  function initialize() {
    ensureStyles();
    ensurePanel();
    refreshHistory();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, {once:true});
  } else {
    initialize();
  }
})(window, document);
