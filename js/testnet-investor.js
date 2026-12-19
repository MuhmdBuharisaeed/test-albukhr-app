/* ALBUKHR TESTNET INVESTOR v7.2 — PROJECT CONTROLS BRIDGE
 * Adds navigation to the existing project controls only.
 * No payment, staking, withdrawal, database, or storage actions are performed here.
 */
(function (window, document) {
  "use strict";

  var NETWORK = "testnet";
  var HOST = "test.albukhr.com";
  var bootPromise = null;

  function clean(value) { return String(value == null ? "" : value).trim(); }
  function number(value) {
    var n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }
  function pi(value) {
    return number(value).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 7
    }) + " π";
  }
  function byId(id) { return document.getElementById(id); }
  function setText(id, value) {
    var node = byId(id);
    if (node) node.textContent = String(value == null ? "" : value);
    return node;
  }

  function getEnvironment() {
    var env = window.ALBukhrEnvironment;
    if (!env || typeof env.isKnown !== "function" ||
        typeof env.isTestnet !== "function" ||
        typeof env.getNetwork !== "function") {
      throw new Error("Testnet environment module is unavailable.");
    }
    if (!env.isKnown() || !env.isTestnet() || env.getNetwork() !== NETWORK) {
      throw new Error("Invalid Testnet environment.");
    }
    var hostname = "";
    if (typeof env.getHostname === "function") {
      hostname = clean(env.getHostname()).toLowerCase();
    } else {
      try { hostname = clean(window.location.hostname).toLowerCase(); }
      catch (_) { hostname = ""; }
    }
    if (hostname !== HOST) {
      throw new Error("Testnet investor page is available only on test.albukhr.com.");
    }
    return env;
  }

  function getAuth() {
    var auth = window.AlbukhrTestnetAuth;
    if (!auth || typeof auth.requireTestnetAuth !== "function") {
      throw new Error("Testnet authentication module is unavailable.");
    }
    return auth;
  }

  function getApi() {
    var api = window.AlbukhrTestnetApi;
    if (!api || typeof api.getInvestorData !== "function") {
      throw new Error("Testnet API client is unavailable.");
    }
    return api;
  }

  function renderUser(user) {
    user = user || {};
    setText("heroUserName", clean(user.username) || "Investor");
    setText("walletAddress", clean(user.wallet_address) || "Wallet verified through Testnet session");
    setText("greetingText", "Welcome");
  }

  function renderSummary(summary) {
    summary = summary || {};
    setText("totalPortfolio", pi(summary.portfolio));
    setText("totalInvest", pi(summary.invested));
    setText("totalEarn", pi(summary.earnings));
    setText("totalProjects", String(Number.isFinite(Number(summary.active_projects)) ? Number(summary.active_projects) : 0));
    setText("heroPortfolio", pi(summary.portfolio));
  }

  /*
   * The Investor dashboard is a portfolio overview, not the transaction page.
   * Its quick links lead to My Investments. The selected project's own page
   * remains responsible for server-authoritative staking and withdrawal checks.
   */
  function updateGuidancePanel(id, badgeText, message) {
    var panel = byId(id);
    if (!panel) return;
    panel.classList.remove("locked-panel", "locked-section");
    panel.style.background = "#ffffff";
    panel.style.border = "1px solid #e2e9e4";
    panel.style.borderRadius = "18px";
    panel.style.padding = "17px";
    panel.style.margin = "16px";
    panel.style.boxShadow = "0 8px 20px rgba(0,0,0,.035)";
    var badge = panel.querySelector(".panel-title > span");
    if (badge) badge.textContent = badgeText;
    var paragraph = panel.querySelector("p");
    if (paragraph) paragraph.textContent = message;
  }

  function updateInvestorControlGuidance() {
    var heroPill = document.querySelector(".hero-balance-row .locked-pill");
    if (heroPill) {
      heroPill.textContent = "TESTNET VIEW";
      heroPill.classList.remove("locked-pill");
    }

    var heroNote = document.querySelector(".hero-note");
    if (heroNote) heroNote.textContent =
      "Your Testnet portfolio is shown here. Open a project below to review its staking, reward and withdrawal controls.";

    var noticeTitle = document.querySelector(".testnet-notice strong");
    if (noticeTitle) noticeTitle.textContent = "Manage your projects";
    var noticeText = document.querySelector(".testnet-notice p");
    if (noticeText) noticeText.textContent =
      "Your existing Testnet stakes and rewards appear below. Open the relevant project to access its staking and withdrawal controls. Every request is checked against live server policy and eligibility.";

    var summaries = document.querySelectorAll(".summary-card small");
    if (summaries[0]) summaries[0].textContent = "Testnet portfolio value";
    if (summaries[1]) summaries[1].textContent = "Check the relevant project";
    if (summaries[2]) summaries[2].textContent = "Subject to project eligibility";
    if (summaries[3]) summaries[3].textContent = "In your portfolio";

    [
      { selector: '.action-item[href="#staking"]', label: "Find a project to manage staking" },
      { selector: '.action-item[href="#withdraw"]', label: "Find a project to request a withdrawal" }
    ].forEach(function (item) {
      var link = document.querySelector(item.selector);
      if (!link) return;
      link.href = "#investments";
      link.classList.remove("locked-action");
      link.removeAttribute("aria-disabled");
      link.setAttribute("aria-label", item.label);
      link.setAttribute("title", item.label);
    });

    var emptyText = document.querySelector("#emptyInvestments p");
    if (emptyText) emptyText.textContent =
      "Browse approved Testnet projects in the marketplace. Project-level actions are available only when the selected project and your account meet the server-verified requirements.";

    updateGuidancePanel("history", "PROJECT HISTORY",
      "Portfolio-wide transaction history is not yet consolidated on this page. Open a project from My Investments to review its project-level staking and withdrawal activity.");
    updateGuidancePanel("staking", "PROJECT CONTROLS",
      "Testnet staking is active. Open the relevant project from My Investments to review its current offer, duration, liquidity and staking eligibility.");
    updateGuidancePanel("withdraw", "PROJECT CONTROLS",
      "Open the relevant project to request a reward withdrawal or eligible capital withdrawal. The project page checks live Testnet Treasury status, balance, wallet, maturity and fee rules before any request.");

    /* The financial widget is read-only; replace only its stale global lock sentence. */
    var financialNote = byId("financialReconciliationNote");
    if (financialNote && financialNote.textContent.indexOf("All transaction controls remain locked.") !== -1) {
      financialNote.textContent = financialNote.textContent.replace(
        "All transaction controls remain locked.",
        "This summary is read-only; project requests remain subject to server-side eligibility, fee and reconciliation checks."
      );
    }
  }

  function createLogo(project, name) {
    var wrapper = document.createElement("div");
    wrapper.className = "investment-logo";
    var logoUrl = clean(project && project.logo_url);
    if (!logoUrl) {
      wrapper.hidden = true;
      return wrapper;
    }
    var image = document.createElement("img");
    image.loading = "lazy";
    image.decoding = "async";
    image.src = logoUrl;
    image.alt = name || "ALBUKHR Project";
    image.addEventListener("error", function () { wrapper.hidden = true; }, { once: true });
    wrapper.appendChild(image);
    return wrapper;
  }

  function createProjectControlsLink(project, stake, name) {
    if (!project || clean(project.network).toLowerCase() !== NETWORK) return null;

    var code = clean(project.project_code) || clean(stake && stake.project_code);
    var slug = clean(project.slug) || clean(stake && stake.slug);
    var id = clean(project.id) || clean(stake && stake.project_id);
    var key = code ? "project_code" : (slug ? "slug" : (id ? "project_id" : ""));
    var value = code || slug || id;
    if (!key || !value) return null;

    var link = document.createElement("a");
    link.className = "primary-btn investment-controls-link";
    link.href = "project.html?" + encodeURIComponent(key) + "=" + encodeURIComponent(value);
    link.textContent = "Open project controls";
    link.setAttribute("aria-label", "Open Testnet project controls for " + (name || "this project"));
    link.title = "Open the project's existing Testnet staking and withdrawal controls";
    link.style.display = "inline-flex";
    link.style.alignItems = "center";
    link.style.justifyContent = "center";
    link.style.flex = "1 0 100%";
    link.style.width = "100%";
    link.style.boxSizing = "border-box";
    link.style.marginTop = "12px";
    return link;
  }

  function createInvestmentCard(stake, project) {
    stake = stake || {};
    project = project || null;
    var article = document.createElement("article");
    article.className = "investment-card";

    var main = document.createElement("div");
    main.className = "investment-main";
    var name = clean(project && project.name) || clean(project && project.title) ||
      clean(stake.project_code) || "Testnet Project";
    var logo = createLogo(project, name);
    var info = document.createElement("div");
    info.className = "investment-info";
    var heading = document.createElement("h3");
    heading.textContent = name;
    var meta = document.createElement("p");
    meta.className = "investment-meta";
    meta.textContent = (clean(stake.duration_days) || "—") + " days • " +
      number(stake.reward_rate) + "% reward";
    info.appendChild(heading);
    info.appendChild(meta);
    main.appendChild(logo);
    main.appendChild(info);

    var values = document.createElement("div");
    values.className = "investment-values";
    var invested = document.createElement("div");
    var investedLabel = document.createElement("span");
    investedLabel.textContent = "Invested";
    var investedAmount = document.createElement("strong");
    investedAmount.className = "amount";
    investedAmount.textContent = pi(stake.amount);
    invested.appendChild(investedLabel);
    invested.appendChild(investedAmount);

    var reward = document.createElement("div");
    var rewardLabel = document.createElement("span");
    rewardLabel.textContent = "Reward";
    var rewardAmount = document.createElement("strong");
    rewardAmount.className = "reward";
    rewardAmount.textContent = pi(stake.reward_amount);
    reward.appendChild(rewardLabel);
    reward.appendChild(rewardAmount);

    var status = document.createElement("span");
    status.className = "investment-status";
    status.textContent = (clean(stake.status) || "UNKNOWN").toUpperCase();
    values.appendChild(invested);
    values.appendChild(reward);
    values.appendChild(status);

    article.appendChild(main);
    article.appendChild(values);

    var code = clean(project && project.project_code) || clean(stake.project_code);
    var slug = clean(project && project.slug) || clean(stake.slug);
    var id = clean(project && project.id) || clean(stake.project_id);
    if (code) article.dataset.projectCode = code;
    if (slug) article.dataset.projectSlug = slug;
    if (id) article.dataset.projectId = id;

    var controlsLink = createProjectControlsLink(project, stake, name);
    if (controlsLink) article.appendChild(controlsLink);
    return article;
  }

  function buildProjectMap(projects) {
    var map = new Map();
    if (!Array.isArray(projects)) return map;
    projects.forEach(function (project) {
      if (!project || typeof project !== "object" ||
          clean(project.network).toLowerCase() !== NETWORK) return;
      var code = clean(project.project_code).toLowerCase();
      var slug = clean(project.slug).toLowerCase();
      var id = clean(project.id).toLowerCase();
      if (code) map.set("code:" + code, project);
      if (slug) map.set("slug:" + slug, project);
      if (id) map.set("id:" + id, project);
    });
    return map;
  }

  function resolveProject(stake, map) {
    var code = clean(stake && stake.project_code).toLowerCase();
    var slug = clean(stake && stake.slug).toLowerCase();
    var id = clean(stake && stake.project_id).toLowerCase();
    if (code && map.has("code:" + code)) return map.get("code:" + code);
    if (slug && map.has("slug:" + slug)) return map.get("slug:" + slug);
    if (id && map.has("id:" + id)) return map.get("id:" + id);
    return null;
  }

  function renderInvestments(stakes, projects) {
    var list = byId("investments");
    var empty = byId("emptyInvestments");
    updateInvestorControlGuidance();
    if (!list) return;
    while (list.firstChild) list.removeChild(list.firstChild);

    var projectMap = buildProjectMap(projects);
    var rows = Array.isArray(stakes) ? stakes.filter(function (stake) {
      if (!stake || typeof stake !== "object") return false;
      var network = clean(stake.network).toLowerCase();
      return !network || network === NETWORK;
    }) : [];

    if (!rows.length) {
      if (empty) empty.hidden = false;
      return;
    }
    if (empty) empty.hidden = true;

    rows.forEach(function (stake) {
      var project = resolveProject(stake, projectMap);
      if (project && clean(project.network).toLowerCase() !== NETWORK) project = null;
      list.appendChild(createInvestmentCard(stake, project));
    });
  }

  function showInvestorError(error) {
    var empty = byId("emptyInvestments");
    if (!empty) return;
    empty.hidden = false;
    var paragraph = empty.querySelector("p");
    if (!paragraph) return;
    var message = clean(error && error.message);
    if (!message || message.indexOf("Bearer ") !== -1) {
      message = "Unable to load Testnet investor data.";
    }
    paragraph.textContent = message;
  }

  async function boot() {
    if (bootPromise) return bootPromise;
    bootPromise = (async function () {
      getEnvironment();
      var session = await getAuth().requireTestnetAuth({ redirectOnFailure: true });
      if (!session) return null;

      var payload = await getApi().getInvestorData();
      if (!payload || typeof payload !== "object" ||
          clean(payload.network).toLowerCase() !== NETWORK) {
        throw new Error("Invalid Testnet API response.");
      }
      if (payload.user && clean(payload.user.network) &&
          clean(payload.user.network).toLowerCase() !== NETWORK) {
        throw new Error("Invalid Testnet investor identity.");
      }

      renderUser(payload.user);
      renderSummary(payload.summary);
      renderInvestments(payload.stakes, payload.projects);
      console.info("[ALBUKHR TESTNET INVESTOR] CONNECTED", payload.summary || {});
      try {
        window.dispatchEvent(new CustomEvent("albukhr:testnet-investor-loaded", {
          detail: { network: NETWORK }
        }));
      } catch (_) {}
      return payload;
    })();

    try {
      return await bootPromise;
    } catch (error) {
      console.error("[ALBUKHR TESTNET INVESTOR]", error);
      showInvestorError(error);
      try {
        window.dispatchEvent(new CustomEvent("albukhr:testnet-investor-error", {
          detail: { message: clean(error && error.message) }
        }));
      } catch (_) {}
      return null;
    } finally {
      bootPromise = null;
    }
  }

  var api = {
    boot: boot,
    renderUser: renderUser,
    renderSummary: renderSummary,
    renderInvestments: renderInvestments
  };
  try { Object.freeze(api); } catch (_) {}
  window.AlbukhrTestnetInvestor = api;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})(window, document);
