/* ALBUKHR TESTNET PROJECT OWNER LIQUIDITY HISTORY v2
 * Read-only. Authenticated through the existing Testnet Project Owner API.
 * Only displays the selected approved Testnet project's add_liquidity attempts.
 */
(function (window, document) {
  "use strict";

  var API = "https://vhvkwvngmrlgyzwemttt.supabase.co/functions/v1/testnet-project-owner";
  var NETWORK = "testnet";
  var HOST = "test.albukhr.com";
  var loading = false;

  function clean(value) { return String(value == null ? "" : value).trim(); }
  function lower(value) { return clean(value).toLowerCase(); }
  function el(id) { return document.getElementById(id); }
  function number(value) {
    var n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }
  function pi(value) {
    return number(value).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 7
    }) + " Pi";
  }
  function date(value) {
    var d = new Date(value);
    return Number.isNaN(d.getTime()) ? "Date unavailable" : d.toLocaleString();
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

  function projectId() {
    var params = new URLSearchParams(window.location.search || "");
    return clean(params.get("project") || params.get("project_id"));
  }

  function setState(title, message) {
    var container = el("projectLiquidityHistory");
    if (!container) return;
    container.replaceChildren();
    var box = document.createElement("div");
    box.className = "owner-liquidity-empty";
    var strong = document.createElement("strong");
    strong.textContent = title;
    var p = document.createElement("p");
    p.textContent = message || "";
    box.appendChild(strong);
    box.appendChild(p);
    container.appendChild(box);
    container.setAttribute("aria-busy", "false");
  }

  function statusLabel(row) {
    var piStatus = lower(row.pi_status);
    var verification = lower(row.verification_status);
    if (piStatus === "completed" && verification === "verified") {
      return { label: "VERIFIED", css: "verified" };
    }
    if (piStatus === "completed") {
      return { label: "COMPLETED · VERIFICATION PENDING", css: "pending" };
    }
    if (piStatus === "cancelled") return { label: "CANCELLED", css: "cancelled" };
    if (piStatus === "failed") return { label: "FAILED", css: "failed" };
    if (piStatus === "pending" || piStatus === "created" || !piStatus) {
      return { label: "PENDING", css: "pending" };
    }
    return { label: piStatus.toUpperCase(), css: "neutral" };
  }

  function render(rows) {
    var container = el("projectLiquidityHistory");
    if (!container) return;
    container.replaceChildren();

    var validRows = (Array.isArray(rows) ? rows : []).filter(function (row) {
      return row && lower(row.network) === NETWORK && lower(row.action) === "add_liquidity";
    });

    if (!validRows.length) {
      setState("No liquidity contributions yet",
        "Project liquidity payment attempts will appear here.");
      return;
    }

    validRows.sort(function (a, b) {
      return (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0);
    }).forEach(function (row) {
      var card = document.createElement("article");
      card.className = "owner-liquidity-record";

      var top = document.createElement("div");
      top.className = "owner-liquidity-record-top";

      var amount = document.createElement("strong");
      amount.className = "owner-liquidity-amount";
      amount.textContent = pi(row.amount);

      var status = statusLabel(row);
      var badge = document.createElement("span");
      badge.className = "owner-liquidity-status " + status.css;
      badge.textContent = status.label;

      top.appendChild(amount);
      top.appendChild(badge);
      card.appendChild(top);

      var detail = document.createElement("div");
      detail.className = "owner-liquidity-detail";

      var payment = document.createElement("span");
      payment.textContent = "Payment: " + (clean(row.pi_status) || "unknown").toUpperCase();

      var verification = document.createElement("span");
      verification.textContent = "Verification: " +
        (clean(row.verification_status) || "pending").toUpperCase();

      detail.appendChild(payment);
      detail.appendChild(verification);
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

      container.appendChild(card);
    });

    container.setAttribute("aria-busy", "false");
  }

  async function refresh() {
    if (loading) return;
    loading = true;
    var button = el("refreshLiquidityHistoryBtn");
    var container = el("projectLiquidityHistory");
    if (button) button.disabled = true;
    if (container) container.setAttribute("aria-busy", "true");

    try {
      validateEnvironment();

      var id = projectId();
      if (!id) throw new Error("PROJECT_ID_REQUIRED");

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

      var response = await fetch(API + "?project_id=" + encodeURIComponent(id), {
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

      if (!response.ok || !payload || payload.ok !== true ||
          lower(payload.network) !== NETWORK || !Array.isArray(payload.projects)) {
        throw new Error(clean(payload && payload.error) ||
          "OWNER_LIQUIDITY_HISTORY_READ_FAILED");
      }

      var project = payload.projects.find(function (item) {
        return clean(item && item.project && item.project.id) === id;
      });

      if (!project || !project.project ||
          lower(project.project.network) !== NETWORK ||
          clean(project.project.id) !== id) {
        throw new Error("TESTNET_PROJECT_SCOPE_MISMATCH");
      }

      render(project.liquidity_payments || []);
    } catch (error) {
      console.error("[ALBUKHR TESTNET OWNER LIQUIDITY HISTORY]", error);
      setState("Liquidity history unavailable",
        clean(error && error.message) ||
        "Could not load this project's Testnet liquidity history.");
    } finally {
      loading = false;
      if (button) button.disabled = false;
    }
  }

  var button = el("refreshLiquidityHistoryBtn");
  if (button) button.addEventListener("click", refresh);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", refresh, { once: true });
  } else {
    refresh();
  }
})(window, document);
