/* ALBUKHR TESTNET TRANSACTION HISTORY v2 — optional project filter
 * Read-only portfolio or selected-project history page.
 * Uses the existing authenticated Testnet investor-data API only.
 */
(function (window, document) {
  "use strict";

  var NETWORK = "testnet";
  var HOST = "test.albukhr.com";
  var loading = false;

  function clean(value) { return String(value == null ? "" : value).trim(); }
  function lower(value) { return clean(value).toLowerCase(); }
  function number(value) {
    var n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }
  function byId(id) { return document.getElementById(id); }
  function text(id, value) {
    var node = byId(id);
    if (node) node.textContent = String(value == null ? "" : value);
  }
  function pi(value) {
    return number(value).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 7
    }) + " Pi";
  }
  function date(value) {
    var parsed = Date.parse(clean(value));
    return Number.isFinite(parsed) ? new Date(parsed).toLocaleString() : "Date unavailable";
  }

  function getProjectScope() {
    var params = new URLSearchParams(window.location.search || "");
    var code = clean(params.get("project_code"));
    var slug = clean(params.get("slug"));
    var id = clean(params.get("project_id"));
    if (code) return { key: "project_code", value: lower(code), raw: code };
    if (slug) return { key: "slug", value: lower(slug), raw: slug };
    if (id) return { key: "project_id", value: lower(id), raw: id };
    return null;
  }

  function state(title, description) {
    var list = byId("transactionHistoryList");
    if (!list) return;
    list.replaceChildren();
    var card = document.createElement("div");
    card.className = "history-state";
    var heading = document.createElement("strong");
    heading.textContent = title;
    var paragraph = document.createElement("p");
    paragraph.textContent = description;
    card.appendChild(heading);
    card.appendChild(paragraph);
    list.appendChild(card);
    list.setAttribute("aria-busy", "false");
    text("historyCount", "0 records");
  }

  function environmentCheck() {
    var env = window.ALBukhrEnvironment;
    if (!env || typeof env.isKnown !== "function" ||
        typeof env.isTestnet !== "function" ||
        typeof env.getNetwork !== "function" ||
        !env.isKnown() || !env.isTestnet() || env.getNetwork() !== NETWORK) {
      throw new Error("This page is available only in the ALBUKHR Testnet environment.");
    }
    var host = typeof env.getHostname === "function"
      ? clean(env.getHostname()).toLowerCase()
      : clean(window.location.hostname).toLowerCase();
    if (host !== HOST) throw new Error("Testnet transaction history is available only on test.albukhr.com.");
  }

  function buildProjectMap(projects) {
    var map = new Map();
    (Array.isArray(projects) ? projects : []).forEach(function (project) {
      if (!project || lower(project.network) !== NETWORK) return;
      ["project_code", "id", "slug"].forEach(function (key) {
        var value = lower(project[key]);
        if (value) map.set(key + ":" + value, project);
      });
    });
    return map;
  }

  function findProject(row, map) {
    var keys = [
      ["project_code", row.project_code],
      ["id", row.project_id],
      ["slug", row.slug]
    ];
    for (var i = 0; i < keys.length; i++) {
      var value = lower(keys[i][1]);
      if (value && map.has(keys[i][0] + ":" + value)) return map.get(keys[i][0] + ":" + value);
    }
    return null;
  }

  function matchesScope(row, scope) {
    if (!scope) return true;
    if (scope.key === "project_code") {
      return lower(row.projectCode) === scope.value ||
        lower(row.project && row.project.project_code) === scope.value;
    }
    if (scope.key === "slug") {
      return lower(row.projectSlug) === scope.value ||
        lower(row.project && row.project.slug) === scope.value;
    }
    return lower(row.projectId) === scope.value ||
      lower(row.project && row.project.id) === scope.value;
  }

  function makeRows(payload, scope) {
    var map = buildProjectMap(payload.projects);
    var rows = [];

    (Array.isArray(payload.stakes) ? payload.stakes : []).forEach(function (stake) {
      if (!stake || (clean(stake.network) && lower(stake.network) !== NETWORK)) return;
      var project = findProject(stake, map);
      rows.push({
        type: "stake",
        title: "Staking",
        amount: number(stake.amount),
        status: clean(stake.status) || "recorded",
        dateValue: clean(stake.start_at || stake.created_at),
        description: pi(stake.amount) + " staked · " +
          number(stake.duration_days) + " days · reward " + pi(stake.reward_amount),
        project: project,
        projectCode: clean(stake.project_code) || clean(project && project.project_code),
        projectId: clean(stake.project_id) || clean(project && project.id),
        projectSlug: clean(stake.slug) || clean(project && project.slug),
        reference: ""
      });
    });

    (Array.isArray(payload.withdrawals) ? payload.withdrawals : []).forEach(function (item) {
      if (!item || (clean(item.network) && lower(item.network) !== NETWORK)) return;
      var project = findProject(item, map);
      var capital = lower(item.withdrawal_type) === "capital";
      var requested = number(item.requested_amount);
      var fee = number(item.fee_amount);
      var net = item.net_amount == null ? null : number(item.net_amount);
      rows.push({
        type: "withdrawal",
        title: capital ? "Capital Withdrawal" : "Reward Withdrawal",
        amount: requested,
        status: clean(item.status) || "recorded",
        dateValue: clean(item.created_at),
        description: pi(requested) + " requested" +
          (net == null ? "" : " · " + pi(net) + " net") +
          (fee > 0 ? " · fee " + pi(fee) : ""),
        project: project,
        projectCode: clean(item.project_code) || clean(project && project.project_code),
        projectId: clean(item.project_id) || clean(project && project.id),
        projectSlug: clean(item.slug) || clean(project && project.slug),
        reference: clean(item.txid)
      });
    });

    rows.sort(function (a, b) {
      return (Date.parse(b.dateValue) || 0) - (Date.parse(a.dateValue) || 0);
    });
    return rows.filter(function (row) { return matchesScope(row, scope); });
  }

  function render(payload, scope) {
    var rows = makeRows(payload, scope);
    var list = byId("transactionHistoryList");
    if (!list) return;
    list.replaceChildren();

    if (scope) {
      var scopedProject = rows.length ? rows[0].project : null;
      var name = clean(scopedProject && (scopedProject.name || scopedProject.title)) || scope.raw;
      text("historyDescription", "Showing all Testnet transaction records for " + name + ".");
      var back = byId("historyBackLink");
      if (back) {
        back.href = "project.html?" + encodeURIComponent(scope.key) + "=" + encodeURIComponent(scope.raw);
        back.textContent = "← Back to " + name;
      }
    } else {
      text("historyDescription", "Review your Testnet staking records and withdrawal requests in one place.");
    }

    if (!rows.length) {
      state(
        scope ? "No Testnet transactions for this project yet" : "No Testnet transaction records yet",
        scope ? "There are no matching staking or withdrawal records for this project in your Testnet account." :
          "Your Testnet staking records and withdrawal requests will appear here when available."
      );
      text("historyUpdated", "Checked just now");
      return;
    }

    rows.forEach(function (row) {
      var article = document.createElement("article");
      article.className = "history-record";

      var top = document.createElement("div");
      top.className = "history-record-top";
      var left = document.createElement("div");
      var title = document.createElement("h2");
      title.textContent = row.title;
      var projectName = clean(row.project && (row.project.name || row.project.title)) ||
        row.projectCode || "Testnet Project";
      var project = document.createElement("p");
      project.className = "history-project";
      project.textContent = projectName;
      left.appendChild(title);
      left.appendChild(project);

      var statusBadge = document.createElement("span");
      statusBadge.className = "history-status status-" + lower(row.status).replace(/[^a-z0-9_-]/g, "");
      statusBadge.textContent = clean(row.status).toUpperCase();
      top.appendChild(left);
      top.appendChild(statusBadge);
      article.appendChild(top);

      var amount = document.createElement("strong");
      amount.className = "history-amount";
      amount.textContent = pi(row.amount);
      article.appendChild(amount);

      var description = document.createElement("p");
      description.className = "history-description";
      description.textContent = row.description;
      article.appendChild(description);

      var when = document.createElement("time");
      when.className = "history-date";
      when.textContent = date(row.dateValue);
      article.appendChild(when);

      if (row.reference) {
        var ref = document.createElement("p");
        ref.className = "history-reference";
        ref.textContent = "Transaction ID: " + row.reference;
        article.appendChild(ref);
      }
      if (row.projectCode) {
        var link = document.createElement("a");
        link.className = "history-project-link";
        link.href = "project.html?project_code=" + encodeURIComponent(row.projectCode);
        link.textContent = "Open project";
        article.appendChild(link);
      }
      list.appendChild(article);
    });

    list.setAttribute("aria-busy", "false");
    text("historyCount", rows.length + (rows.length === 1 ? " record" : " records"));
    text("historyUpdated", "Updated " + new Date().toLocaleTimeString());
  }

  async function refresh() {
    if (loading) return;
    loading = true;
    var button = byId("historyRefresh");
    if (button) button.disabled = true;
    var list = byId("transactionHistoryList");
    if (list) list.setAttribute("aria-busy", "true");

    try {
      environmentCheck();
      var auth = window.AlbukhrTestnetAuth;
      var api = window.AlbukhrTestnetApi;
      if (!auth || typeof auth.requireTestnetAuth !== "function") {
        throw new Error("Testnet authentication is unavailable. Please sign in again.");
      }
      if (!api || api.network !== NETWORK || typeof api.getInvestorData !== "function") {
        throw new Error("Testnet investor data service is unavailable.");
      }

      var session = await auth.requireTestnetAuth({ redirectOnFailure: false });
      if (!session || session.network !== NETWORK || !clean(session.pi_uid)) {
        state("Testnet sign-in required", "Sign in through the ALBUKHR Testnet gateway to view your transaction history.");
        return;
      }

      var payload = await api.getInvestorData();
      if (!payload || payload.ok !== true || lower(payload.network) !== NETWORK ||
          !payload.user || clean(payload.user.pi_uid) !== clean(session.pi_uid) ||
          !Array.isArray(payload.stakes) || !Array.isArray(payload.withdrawals)) {
        throw new Error("The Testnet investor response could not be verified.");
      }
      if (payload.user.network && lower(payload.user.network) !== NETWORK) {
        throw new Error("Testnet investor identity mismatch.");
      }
      render(payload, getProjectScope());
    } catch (error) {
      console.error("[ALBUKHR TESTNET TRANSACTION HISTORY]", error);
      state("Transaction history unavailable",
        clean(error && error.message) || "Unable to load authenticated Testnet records. Please refresh.");
    } finally {
      loading = false;
      if (button) button.disabled = false;
    }
  }

  var button = byId("historyRefresh");
  if (button) button.addEventListener("click", refresh);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", refresh, { once: true });
  } else {
    refresh();
  }
})(window, document);
