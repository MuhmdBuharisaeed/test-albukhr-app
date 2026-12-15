/* ALBUKHR TESTNET PROJECT OWNER ADMIN v3
 *
 * Automatic owner identity fields:
 * - Canonical Pi UID
 * - Pi Sandbox UID
 * - Owner's own withdrawal wallet (users.wallet_address; never Global Treasury)
 * - Role title (resolved from the owner's Testnet owner records)
 *
 * Other profile fields remain editable by the Testnet Super Admin.
 *
 * Security preserved:
 * - Testnet-only environment enforcement.
 * - Super Admin authentication and server-side project scopes.
 * - Assign / Change / Revoke / Verify / Reject.
 * - Existing audit history and identity-link panel contract.
 * - The selected owner must be an existing Testnet user account.
 */
(function(window, document){
  "use strict";

  var ENDPOINT =
    "https://vhvkwvngmrlgyzwemttt.supabase.co/functions/v1/testnet-project-owner-admin";

  var initialized = false;

  var state = {
    projects: [],
    profiles: [],
    history: [],
    users: [],
    ownerCandidates: []
  };

  function el(id){
    return document.getElementById(id);
  }

  function clean(v){
    return String(v == null ? "" : v).trim();
  }

  function status(message,error){
    var n = el("pageStatus");
    if(!n) return;
    n.textContent = clean(message);
    n.className = "page-status" + (error ? " error" : "");
  }

  function sessionToken(){
    if(!window.AlbukhrTestnetAdminAuth){
      throw new Error("TESTNET_ADMIN_AUTH_UNAVAILABLE");
    }
    var token = window.AlbukhrTestnetAdminAuth.getSessionToken();
    if(!token) throw new Error("TESTNET_ADMIN_SESSION_REQUIRED");
    return token;
  }

  async function request(method,body){
    var options = {
      method: method,
      headers: {
        "Authorization": "Bearer " + sessionToken(),
        "Accept": "application/json"
      },
      cache: "no-store",
      credentials: "omit"
    };

    if(body !== undefined){
      options.headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(body);
    }

    var response = await fetch(ENDPOINT,options);
    var data = null;
    try{ data = await response.json(); }catch(_){}

    if(!response.ok || !data || data.ok !== true){
      throw new Error(
        clean(data && (data.error || data.message)) ||
        "OWNER_ADMIN_REQUEST_FAILED"
      );
    }
    return data;
  }

  function profileFor(projectId){
    return state.profiles.find(function(p){
      return String(p.project_id) === String(projectId);
    }) || null;
  }

  function userFor(userId){
    if(!userId) return null;
    return state.users.find(function(u){
      return String(u.id) === String(userId);
    }) || null;
  }

  function candidateFor(userId){
    if(!userId) return null;
    return state.ownerCandidates.find(function(u){
      return String(u.id) === String(userId);
    }) || null;
  }

  function nameFromUser(userId){
    if(!userId) return "Unassigned";
    var p = state.profiles.find(function(item){
      return String(item.owner_user_id) === String(userId);
    });
    var u = userFor(userId) || candidateFor(userId);
    return p
      ? clean(p.display_name || p.contact_email) ||
        clean(u && (u.username || u.pi_uid)) || clean(userId)
      : clean(u && (u.username || u.pi_uid)) || clean(userId);
  }

  function actionLabel(a){
    return {
      assign: "Assigned",
      change: "Changed",
      revoke: "Revoked",
      verify: "Verified",
      reject: "Rejected"
    }[a] || a;
  }

  function ownerProfileVerified(project,p){
    return !!(
      project && project.owner_user_id && p &&
      String(p.owner_user_id) === String(project.owner_user_id) &&
      clean(p.profile_status).toLowerCase() === "active" &&
      clean(p.verification_status).toLowerCase() === "verified" &&
      clean(p.verified_at) && clean(p.verified_by)
    );
  }

  function renderSummary(){
    var total = state.projects.length;
    var assigned = state.projects.filter(function(p){ return !!p.owner_user_id; }).length;
    var verified = state.projects.filter(function(project){
      return ownerProfileVerified(project,profileFor(project.id));
    }).length;

    el("approvedCount").textContent = String(total);
    el("assignedCount").textContent = String(assigned);
    el("unassignedCount").textContent = String(Math.max(0,total-assigned));
    el("verifiedCount").textContent = String(verified);
  }

  function makeField(label,key,value,type){
    var wrap = document.createElement("label");
    wrap.className = "owner-field";
    var span = document.createElement("span");
    span.textContent = label;
    var input = document.createElement("input");
    input.type = type || "text";
    input.name = key;
    input.dataset.field = key;
    input.autocomplete = "off";
    input.value = clean(value);
    wrap.appendChild(span);
    wrap.appendChild(input);
    return wrap;
  }

  function makeAutoField(label,key,value){
    var wrap = document.createElement("label");
    wrap.className = "owner-field owner-field-auto";
    var span = document.createElement("span");
    span.textContent = label;
    var input = document.createElement("input");
    input.type = "text";
    input.name = key;
    input.dataset.field = key;
    input.readOnly = true;
    input.setAttribute("aria-readonly","true");
    input.autocomplete = "off";
    input.value = clean(value) || "Not available";
    wrap.appendChild(span);
    wrap.appendChild(input);
    return wrap;
  }

  function makeButton(text,action,kind,projectId){
    var b = document.createElement("button");
    b.type = "button";
    b.className = "owner-action-btn " + (kind || "");
    b.dataset.action = action;
    b.dataset.projectId = projectId;
    b.textContent = text;
    return b;
  }

  function makeCandidateSelect(project){
    var wrap = document.createElement("label");
    wrap.className = "owner-field owner-candidate-field";
    var title = document.createElement("span");
    title.textContent = "Select existing Testnet owner account";
    var select = document.createElement("select");
    select.className = "owner-candidate-select";
    select.dataset.ownerCandidateSelect = "true";
    select.dataset.projectId = project.id;
    select.setAttribute("aria-label","Select existing Testnet owner account");

    var placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Choose an existing Testnet account";
    select.appendChild(placeholder);

    state.ownerCandidates.forEach(function(candidate){
      var option = document.createElement("option");
      option.value = candidate.id;
      var label = clean(candidate.username || candidate.pi_uid || "Testnet user");
      label += " · Pi UID: " + clean(candidate.pi_uid || "missing");
      if(!clean(candidate.wallet_address)) label += " · wallet missing";
      if(!clean(candidate.testnet_pi_uid)) label += " · Sandbox UID missing";
      if(!clean(candidate.role_title)) label += " · role title missing";
      option.textContent = label;
      select.appendChild(option);
    });

    var selectedId = clean(project.owner_user_id);
    if(!selectedId){
      var readyCandidates = state.ownerCandidates.filter(function(candidate){
        return clean(candidate.pi_uid) && clean(candidate.testnet_pi_uid) &&
          clean(candidate.wallet_address) && clean(candidate.role_title);
      });
      if(readyCandidates.length === 1) selectedId = clean(readyCandidates[0].id);
    }
    if(selectedId && candidateFor(selectedId)) select.value = selectedId;

    wrap.appendChild(title);
    wrap.appendChild(select);
    return wrap;
  }

  function identityStatus(candidate,roleTitle){
    if(!candidate) return "Select an existing Testnet account to load the four protected identity fields.";
    var missing = [];
    if(!clean(candidate.pi_uid)) missing.push("Pi UID");
    if(!clean(candidate.testnet_pi_uid)) missing.push("Pi Sandbox UID");
    if(!clean(candidate.wallet_address)) missing.push("owner withdrawal wallet");
    if(!clean(roleTitle)) missing.push("role title source");
    if(missing.length){
      return "Assignment locked: the selected account is missing " + missing.join(", ") + ". Complete the account/profile record first.";
    }
    return "Identity loaded from the existing Testnet account. Wallet shown here is the owner's own withdrawal destination, not the Global Treasury wallet.";
  }

  function updateIdentityFields(card,project,userId){
    var candidate = candidateFor(userId);
    var profile = profileFor(project.id);
    var isCurrentOwner = !!(
      candidate && project.owner_user_id &&
      String(project.owner_user_id) === String(candidate.id) &&
      profile && String(profile.owner_user_id) === String(candidate.id)
    );
    var roleTitle = isCurrentOwner && clean(profile.role_title)
      ? clean(profile.role_title)
      : clean(candidate && candidate.role_title);

    var values = {
      owner_pi_uid: candidate && candidate.pi_uid,
      owner_testnet_pi_uid: candidate && candidate.testnet_pi_uid,
      owner_wallet_address: candidate && candidate.wallet_address,
      role_title: roleTitle
    };

    Object.keys(values).forEach(function(key){
      var input = card.querySelector('[data-field="' + key + '"]');
      if(input) input.value = clean(values[key]) || "Not available";
    });

    var selectedProfile = isCurrentOwner ? profile : null;
    ["display_name","contact_email","contact_phone","organization_name"].forEach(function(key){
      var input = card.querySelector('[data-field="' + key + '"]');
      if(input && !selectedProfile) input.value = "";
    });

    var notice = card.querySelector("[data-owner-identity-status]");
    if(notice){
      notice.textContent = identityStatus(candidate,roleTitle);
      notice.dataset.state = candidate && clean(candidate.pi_uid) && clean(candidate.testnet_pi_uid) && clean(candidate.wallet_address) && clean(roleTitle)
        ? "ready" : "blocked";
    }

    var assignmentButtons = card.querySelectorAll('[data-action="assign_owner"],[data-action="change_owner"]');
    var complete = !!(
      candidate && clean(candidate.pi_uid) && clean(candidate.testnet_pi_uid) &&
      clean(candidate.wallet_address) && clean(roleTitle)
    );
    assignmentButtons.forEach(function(button){
      button.disabled = !complete;
      button.title = complete ? "Identity fields loaded from the selected Testnet account" : "Assignment is blocked until all four automatic identity fields are available";
    });
  }

  function inputCard(project){
    var p = profileFor(project.id);
    var hasOwner = !!project.owner_user_id;
    var verification = clean(p && p.verification_status || "pending").toLowerCase();
    var currentCandidate = candidateFor(project.owner_user_id);
    var identityLinked = !!clean(currentCandidate && currentCandidate.testnet_pi_uid);
    var profileVerified = ownerProfileVerified(project,p);
    var profileMatchesOwner = !!(p && project.owner_user_id && String(p.owner_user_id) === String(project.owner_user_id));

    var card = document.createElement("article");
    card.className = "owner-project-card";
    card.dataset.projectId = project.id;

    var details = document.createElement("details");
    details.className = "owner-project-fold";
    var summary = document.createElement("summary");
    summary.className = "owner-project-summary";
    var header = document.createElement("div");
    header.className = "owner-project-head";
    var title = document.createElement("div");
    title.className = "owner-project-title";
    var h3 = document.createElement("h3");
    h3.textContent = clean(project.name || project.project_code || "Project");
    var code = document.createElement("small");
    code.textContent = clean(project.project_code || "—");
    title.appendChild(h3);
    title.appendChild(code);

    var badge = document.createElement("span");
    var badgeClass = "unassigned";
    var badgeText = "NO OWNER";
    if(hasOwner){
      if(!identityLinked){
        badgeClass = "identity-unlinked";
        badgeText = "SANDBOX IDENTITY NOT LINKED";
      }else if(profileVerified){
        badgeClass = "verified";
        badgeText = "OWNER VERIFIED";
      }else if(profileMatchesOwner && verification === "rejected"){
        badgeClass = "rejected";
        badgeText = "OWNER REJECTED";
      }else{
        badgeClass = "assigned";
        badgeText = "OWNER PENDING";
      }
    }
    badge.className = "owner-status " + badgeClass;
    badge.textContent = badgeText;
    header.appendChild(title);
    header.appendChild(badge);
    summary.appendChild(header);

    var ownerLine = document.createElement("div");
    ownerLine.className = "owner-summary-current";
    var currentLabel = document.createElement("span");
    currentLabel.textContent = "Current owner";
    var currentValue = document.createElement("strong");
    currentValue.textContent = hasOwner
      ? ((p && (p.display_name || p.contact_email))
          ? (p.display_name || p.contact_email)
          : clean(currentCandidate && (currentCandidate.username || currentCandidate.pi_uid)) || project.owner_user_id)
      : "Unassigned";
    ownerLine.appendChild(currentLabel);
    ownerLine.appendChild(currentValue);
    summary.appendChild(ownerLine);

    var expandLabel = document.createElement("span");
    expandLabel.className = "owner-expand-label";
    expandLabel.textContent = "View details and actions";
    summary.appendChild(expandLabel);
    details.appendChild(summary);

    var content = document.createElement("div");
    content.className = "owner-project-content";
    var grid = document.createElement("div");
    grid.className = "owner-form-grid";

    var candidateField = makeCandidateSelect(project);
    grid.appendChild(candidateField);
    var candidateSelect = candidateField.querySelector("[data-owner-candidate-select]");
    var selectedOwnerId = clean(candidateSelect && candidateSelect.value);
    grid.appendChild(makeAutoField("Owner Pi UID","owner_pi_uid",currentCandidate && currentCandidate.pi_uid));
    grid.appendChild(makeAutoField("Owner Pi Sandbox UID","owner_testnet_pi_uid",currentCandidate && currentCandidate.testnet_pi_uid));
    grid.appendChild(makeAutoField("Wallet address · Owner withdrawal destination","owner_wallet_address",currentCandidate && currentCandidate.wallet_address));
    var currentRoleTitle = profileMatchesOwner && clean(p && p.role_title)
      ? clean(p.role_title)
      : clean(currentCandidate && currentCandidate.role_title);
    grid.appendChild(makeAutoField("Role title","role_title",currentRoleTitle));

    /* The remaining profile fields intentionally stay editable. */
    var selectedProfile = p && project.owner_user_id && selectedOwnerId &&
      String(project.owner_user_id) === String(selectedOwnerId) &&
      String(p.owner_user_id) === String(selectedOwnerId) ? p : null;
    grid.appendChild(makeField("Username","owner_username",""));
    grid.appendChild(makeField("Display name","display_name",selectedProfile && selectedProfile.display_name));
    grid.appendChild(makeField("Email","contact_email",selectedProfile && selectedProfile.contact_email,"email"));
    grid.appendChild(makeField("Phone","contact_phone",selectedProfile && selectedProfile.contact_phone,"tel"));
    grid.appendChild(makeField("Organization","organization_name",selectedProfile && selectedProfile.organization_name));
    content.appendChild(grid);

    var identityNotice = document.createElement("p");
    identityNotice.className = "owner-identity-status";
    identityNotice.dataset.ownerIdentityStatus = "true";
    identityNotice.setAttribute("role","status");
    content.appendChild(identityNotice);

    var actions = document.createElement("div");
    actions.className = "owner-actions";
    actions.appendChild(makeButton(hasOwner ? "Change Owner" : "Assign Owner",hasOwner ? "change_owner" : "assign_owner","primary",project.id));

    if(hasOwner){
      actions.appendChild(makeButton("Revoke Owner","revoke_owner","danger",project.id));
      if(p && verification === "pending"){
        actions.appendChild(makeButton("Verify Owner","verify_owner","success",project.id));
        actions.appendChild(makeButton("Reject Owner","reject_owner","muted",project.id));
      }
    }
    content.appendChild(actions);

    if(p){
      var meta = document.createElement("div");
      meta.className = "owner-meta";
      meta.textContent = "Profile: " + clean(p.verification_status || "pending") + " · " + clean(p.profile_status || "active");
      content.appendChild(meta);
    }

    details.appendChild(content);
    card.appendChild(details);

    var selector = card.querySelector("[data-owner-candidate-select]");
    updateIdentityFields(card,project,selector && selector.value);
    return card;
  }

  function renderProjects(){
    var host = el("projectCards");
    host.replaceChildren();
    state.projects.forEach(function(p){ host.appendChild(inputCard(p)); });
    el("emptyState").hidden = state.projects.length > 0;
  }

  function renderHistory(){
    var tbody = el("historyRows");
    tbody.replaceChildren();
    state.history.forEach(function(row){
      var tr = document.createElement("tr");
      var project = state.projects.find(function(p){ return String(p.id) === String(row.project_id); });
      [
        new Date(row.created_at).toLocaleString(),
        clean(project && (project.name || project.project_code)) || clean(row.project_id),
        actionLabel(clean(row.action_type)),
        nameFromUser(row.previous_owner_user_id),
        nameFromUser(row.new_owner_user_id),
        clean(row.reason)
      ].forEach(function(v){
        var td = document.createElement("td");
        td.textContent = v || "—";
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    el("historyEmpty").hidden = state.history.length > 0;
  }

  async function load(){
    status("Loading ownership state…");
    var data = await request("GET");
    if (!Array.isArray(data.core_projects) ||
        !Array.isArray(data.core_profiles) ||
        !Array.isArray(data.core_history) ||
        !Array.isArray(data.core_users) ||
        !Array.isArray(data.owner_candidates)) {
      throw new Error("CORE_PROJECT_OWNER_DATA_CONTRACT_UNAVAILABLE");
    }

    state = {
      projects: data.core_projects,
      profiles: data.core_profiles,
      history: data.core_history,
      users: data.core_users,
      ownerCandidates: data.owner_candidates
    };
    renderSummary();
    renderProjects();
    renderHistory();
    status(state.projects.length + " approved Testnet project" + (state.projects.length === 1 ? "" : "s") + " loaded.");
    return state;
  }

  function fieldValue(card,key){
    var input = card.querySelector('[data-field="' + key + '"]');
    return clean(input && input.value);
  }

  function handleCandidateChange(event){
    var select = event.target.closest("[data-owner-candidate-select]");
    if(!select) return;
    var card = select.closest(".owner-project-card");
    if(!card) return;
    var project = state.projects.find(function(item){ return String(item.id) === String(select.dataset.projectId); });
    if(!project) return;
    updateIdentityFields(card,project,select.value);
  }

  async function runAction(button){
    var projectId = clean(button.dataset.projectId);
    var action = clean(button.dataset.action);
    var card = button.closest(".owner-project-card");
    if(!projectId || !action || !card) throw new Error("OWNERSHIP_FORM_INVALID");

    var project = state.projects.find(function(p){ return String(p.id) === projectId; });
    if(!project) throw new Error("PROJECT_NOT_FOUND");

    var actionName = action.replace("_owner","");
    var reason = clean(window.prompt(
      "Enter the reason for this ownership action:",
      actionName === "assign" ? "Initial Core Project owner assignment" : ""
    ));
    if(!reason) return;

    if(actionName === "assign" || actionName === "change"){
      var selector = card.querySelector("[data-owner-candidate-select]");
      var ownerUserId = clean(selector && selector.value);
      var candidate = candidateFor(ownerUserId);
      if(!candidate) throw new Error("OWNER_ACCOUNT_SELECTION_REQUIRED");

      var roleTitle = fieldValue(card,"role_title");
      var wallet = fieldValue(card,"owner_wallet_address");
      if(!clean(candidate.pi_uid)) throw new Error("OWNER_PI_UID_REQUIRED");
      if(!clean(candidate.testnet_pi_uid)) throw new Error("OWNER_SANDBOX_UID_REQUIRED");
      if(!wallet || wallet === "Not available") throw new Error("OWNER_WITHDRAWAL_WALLET_REQUIRED");
      if(!roleTitle || roleTitle === "Not available") throw new Error("OWNER_ROLE_TITLE_UNAVAILABLE");

      /*
       * The existing ownership RPC preserves profile values when incoming
       * fields are blank. When the selected account differs from the profile's
       * current owner (including re-assignment after revoke), require manual
       * re-entry for each populated field so old details cannot carry over.
       */
      var previousProfile = profileFor(projectId);
      if(previousProfile && String(previousProfile.owner_user_id || "") !== String(ownerUserId)) {
        var manualFields = [
          ["display_name","display name"],
          ["contact_email","email"],
          ["contact_phone","phone"],
          ["organization_name","organization"]
        ];
        var missingManualFields = manualFields.filter(function(item){
          return previousProfile && clean(previousProfile[item[0]]) && !fieldValue(card,item[0]);
        }).map(function(item){ return item[1]; });
        if(missingManualFields.length){
          throw new Error("MANUAL_PROFILE_REENTRY_REQUIRED: Enter the new owner's " + missingManualFields.join(", ") + " manually before changing ownership. This prevents previous owner's profile details from carrying over.");
        }
      }

      if(!window.confirm(
        (actionName === "assign" ? "Assign" : "Change") +
        " ownership for " + clean(project.name || project.project_code) +
        "?\n\nOwner Pi UID: " + candidate.pi_uid +
        "\nOwner Sandbox UID: " + candidate.testnet_pi_uid +
        "\nOwner withdrawal wallet: " + wallet +
        "\nRole title: " + roleTitle +
        "\n\nThe owner wallet is taken from the selected Testnet user account. It is not the Global Treasury wallet."
      )) return;

      await request("POST",{
        action: action,
        project_id: projectId,
        owner_user_id: ownerUserId,
        owner_pi_uid: clean(candidate.pi_uid),
        owner_username: fieldValue(card,"owner_username"),
        display_name: fieldValue(card,"display_name"),
        contact_email: fieldValue(card,"contact_email"),
        contact_phone: fieldValue(card,"contact_phone"),
        organization_name: fieldValue(card,"organization_name"),
        reason: reason,
        profile_metadata: {}
      });
    }else{
      var confirmation = actionName === "revoke"
        ? "Revoke the current owner from "
        : actionName === "verify" ? "Verify the current owner profile for " : "Reject the current owner profile for ";
      if(!window.confirm(confirmation + clean(project.name || project.project_code) + "?")) return;
      await request("POST",{action:action,project_id:projectId,reason:reason});
    }

    status("Ownership action completed. Reloading authoritative state…");
    await load();
  }

  function handleClick(event){
    var button = event.target.closest(".owner-action-btn");
    if(!button || button.disabled) return;
    button.disabled = true;
    runAction(button)
      .catch(function(error){
        console.error("[ALBUKHR TESTNET PROJECT OWNER ADMIN]",error);
        status("Action failed: " + (error.message || error),true);
      })
      .finally(function(){
        button.disabled = false;
        var card = button.closest(".owner-project-card");
        if(card){
          var selector = card.querySelector("[data-owner-candidate-select]");
          var project = state.projects.find(function(item){ return selector && String(item.id) === String(selector.dataset.projectId); });
          if(project) updateIdentityFields(card,project,selector.value);
        }
      });
  }

  async function init(){
    if(initialized) return;
    initialized = true;
    try{
      var env = window.ALBukhrEnvironment;
      if(!env || !env.isKnown || !env.isTestnet || !env.isKnown() || !env.isTestnet() || env.getNetwork() !== "testnet"){
        throw new Error("TESTNET_ADMIN_ENVIRONMENT_REQUIRED");
      }
      if(!window.AlbukhrTestnetAdminAuth) throw new Error("TESTNET_ADMIN_AUTH_UNAVAILABLE");
      window.AlbukhrTestnetAdminAuth.init();
      var session = await window.AlbukhrTestnetAdminAuth.requireAdmin({redirectOnFailure:true});
      if(!session) return;
      var roles = Array.isArray(session.admin && session.admin.roles) ? session.admin.roles.map(String) : [];
      if(roles.indexOf("super_admin") === -1) throw new Error("TESTNET_SUPER_ADMIN_REQUIRED");

      el("adminEmail").textContent = clean(session.admin && session.admin.email) || "Authenticated admin";
      el("adminRoles").textContent = roles.join(", ");
      el("refreshButton").addEventListener("click",function(){
        el("refreshButton").disabled = true;
        load().catch(function(error){ status("Unable to load ownership state: " + (error.message || error),true); })
          .finally(function(){ el("refreshButton").disabled = false; });
      });
      el("projectCards").addEventListener("click",handleClick);
      el("projectCards").addEventListener("change",handleCandidateChange);
      el("logoutButton").addEventListener("click",function(){
        window.AlbukhrTestnetAdminAuth.logout();
        window.location.replace("index.html");
      });
      await load();
    }catch(error){
      console.error("[ALBUKHR TESTNET PROJECT OWNER ADMIN]",error);
      status("Ownership administration error: " + (error.message || error),true);
    }
  }

  window.AlbukhrTestnetProjectOwnerAdmin = Object.freeze({init:init,load:load});
  if(document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded",init,{once:true});
  }else{
    init();
  }
})(window,document);
