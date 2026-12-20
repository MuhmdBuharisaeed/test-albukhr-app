/* ALBUKHR TESTNET TRANSACTION HISTORY v3 — actual destination wallet.
 * Wallet comes only from each withdrawal's wallet_address; no session-wallet fallback.
 */
(function (window, document) {
  "use strict";
  var NETWORK = "testnet", HOST = "test.albukhr.com", loading = false;
  function clean(v) { return String(v == null ? "" : v).trim(); }
  function lower(v) { return clean(v).toLowerCase(); }
  function number(v) { var n = Number(v); return Number.isFinite(n) ? n : 0; }
  function byId(id) { return document.getElementById(id); }
  function text(id, value) { var n = byId(id); if (n) n.textContent = String(value == null ? "" : value); }
  function pi(v) { return number(v).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:7}) + " Pi"; }
  function date(v) { var d = Date.parse(clean(v)); return Number.isFinite(d) ? new Date(d).toLocaleString() : "Date unavailable"; }
  function getProjectScope() {
    var p = new URLSearchParams(window.location.search || ""), code = clean(p.get("project_code")), slug = clean(p.get("slug")), id = clean(p.get("project_id"));
    if (code) return {key:"project_code",value:lower(code),raw:code};
    if (slug) return {key:"slug",value:lower(slug),raw:slug};
    if (id) return {key:"project_id",value:lower(id),raw:id};
    return null;
  }
  function state(title, description) {
    var list = byId("transactionHistoryList"); if (!list) return;
    list.replaceChildren(); var card = document.createElement("div"); card.className = "history-state";
    var h = document.createElement("strong"); h.textContent = title;
    var p = document.createElement("p"); p.textContent = description;
    card.appendChild(h); card.appendChild(p); list.appendChild(card); list.setAttribute("aria-busy","false"); text("historyCount","0 records");
  }
  function environmentCheck() {
    var env = window.ALBukhrEnvironment;
    if (!env || typeof env.isKnown !== "function" || typeof env.isTestnet !== "function" || typeof env.getNetwork !== "function" || !env.isKnown() || !env.isTestnet() || env.getNetwork() !== NETWORK) throw new Error("This page is available only in the ALBUKHR Testnet environment.");
    var host = typeof env.getHostname === "function" ? clean(env.getHostname()).toLowerCase() : clean(window.location.hostname).toLowerCase();
    if (host !== HOST) throw new Error("Testnet transaction history is available only on test.albukhr.com.");
  }
  function buildProjectMap(projects) {
    var map = new Map(); (Array.isArray(projects)?projects:[]).forEach(function(p){if(!p||lower(p.network)!==NETWORK)return;["project_code","id","slug"].forEach(function(k){var v=lower(p[k]);if(v)map.set(k+":"+v,p);});}); return map;
  }
  function findProject(row,map) {
    var keys=[["project_code",row.project_code],["id",row.project_id],["slug",row.slug]];
    for(var i=0;i<keys.length;i++){var v=lower(keys[i][1]);if(v&&map.has(keys[i][0]+":"+v))return map.get(keys[i][0]+":"+v);} return null;
  }
  function matchesScope(row,scope) {
    if(!scope)return true;
    if(scope.key==="project_code")return lower(row.projectCode)===scope.value||lower(row.project&&row.project.project_code)===scope.value;
    if(scope.key==="slug")return lower(row.projectSlug)===scope.value||lower(row.project&&row.project.slug)===scope.value;
    return lower(row.projectId)===scope.value||lower(row.project&&row.project.id)===scope.value;
  }
  function makeRows(payload,scope) {
    var map=buildProjectMap(payload.projects),rows=[];
    (Array.isArray(payload.stakes)?payload.stakes:[]).forEach(function(s){
      if(!s||(clean(s.network)&&lower(s.network)!==NETWORK))return;var p=findProject(s,map);
      rows.push({type:"stake",title:"Staking",amount:number(s.amount),status:clean(s.status)||"recorded",dateValue:clean(s.start_at||s.created_at),description:pi(s.amount)+" staked · "+number(s.duration_days)+" days · reward "+pi(s.reward_amount),project:p,projectCode:clean(s.project_code)||clean(p&&p.project_code),projectId:clean(s.project_id)||clean(p&&p.id),projectSlug:clean(s.slug)||clean(p&&p.slug),walletAddress:"",reference:""});
    });
    (Array.isArray(payload.withdrawals)?payload.withdrawals:[]).forEach(function(w){
      if(!w||(clean(w.network)&&lower(w.network)!==NETWORK))return;var p=findProject(w,map),capital=lower(w.withdrawal_type)==="capital",requested=number(w.requested_amount),fee=number(w.fee_amount),net=w.net_amount==null?null:number(w.net_amount);
      rows.push({type:"withdrawal",title:capital?"Capital Withdrawal":"Reward Withdrawal",amount:requested,status:clean(w.status)||"recorded",dateValue:clean(w.created_at),description:pi(requested)+" requested"+(net==null?"":" · "+pi(net)+" net")+(fee>0?" · fee "+pi(fee):""),project:p,projectCode:clean(w.project_code)||clean(p&&p.project_code),projectId:clean(w.project_id)||clean(p&&p.id),projectSlug:clean(w.slug)||clean(p&&p.slug),walletAddress:clean(w.wallet_address),reference:clean(w.txid)});
    });
    rows.sort(function(a,b){return(Date.parse(b.dateValue)||0)-(Date.parse(a.dateValue)||0);});
    return rows.filter(function(r){return matchesScope(r,scope);});
  }
  function render(payload,scope) {
    var rows=makeRows(payload,scope),list=byId("transactionHistoryList");if(!list)return;list.replaceChildren();
    if(scope){var project=rows.length?rows[0].project:null,name=clean(project&&(project.name||project.title))||scope.raw;text("historyDescription","Showing all Testnet transaction records for "+name+".");var back=byId("historyBackLink");if(back){back.href="project.html?"+encodeURIComponent(scope.key)+"="+encodeURIComponent(scope.raw);back.textContent="← Back to "+name;}}
    else text("historyDescription","Review your Testnet staking records and withdrawal requests in one place.");
    if(!rows.length){state(scope?"No Testnet transactions for this project yet":"No Testnet transaction records yet",scope?"There are no matching staking or withdrawal records for this project in your Testnet account.":"Your Testnet staking records and withdrawal requests will appear here when available.");text("historyUpdated","Checked just now");return;}
    rows.forEach(function(row){
      var article=document.createElement("article");article.className="history-record";
      var top=document.createElement("div");top.className="history-record-top";var left=document.createElement("div");var title=document.createElement("h2");title.textContent=row.title;
      var projectName=clean(row.project&&(row.project.name||row.project.title))||row.projectCode||"Testnet Project";var project=document.createElement("p");project.className="history-project";project.textContent=projectName;left.appendChild(title);left.appendChild(project);
      var badge=document.createElement("span");badge.className="history-status status-"+lower(row.status).replace(/[^a-z0-9_-]/g,"");badge.textContent=clean(row.status).toUpperCase();top.appendChild(left);top.appendChild(badge);article.appendChild(top);
      var amount=document.createElement("strong");amount.className="history-amount";amount.textContent=pi(row.amount);article.appendChild(amount);
      var desc=document.createElement("p");desc.className="history-description";desc.textContent=row.description;article.appendChild(desc);
      if(row.type==="withdrawal"){
        var label=document.createElement("p");label.className="history-wallet-label";label.textContent="Destination wallet";article.appendChild(label);
        var wallet=document.createElement("p");wallet.className="history-wallet";wallet.textContent=row.walletAddress||"Destination wallet not recorded";wallet.setAttribute("dir","ltr");article.appendChild(wallet);
      }
      var when=document.createElement("time");when.className="history-date";when.textContent=date(row.dateValue);article.appendChild(when);
      if(row.reference){var ref=document.createElement("p");ref.className="history-reference";ref.textContent="Transaction ID: "+row.reference;ref.setAttribute("dir","ltr");article.appendChild(ref);}
      if(row.projectCode){var link=document.createElement("a");link.className="history-project-link";link.href="project.html?project_code="+encodeURIComponent(row.projectCode);link.textContent="Open project";article.appendChild(link);}
      list.appendChild(article);
    });
    list.setAttribute("aria-busy","false");text("historyCount",rows.length+(rows.length===1?" record":" records"));text("historyUpdated","Updated "+new Date().toLocaleTimeString());
  }
  async function refresh() {
    if(loading)return;loading=true;var button=byId("historyRefresh");if(button)button.disabled=true;var list=byId("transactionHistoryList");if(list)list.setAttribute("aria-busy","true");
    try{
      environmentCheck();var auth=window.AlbukhrTestnetAuth,api=window.AlbukhrTestnetApi;
      if(!auth||typeof auth.requireTestnetAuth!=="function")throw new Error("Testnet authentication is unavailable. Please sign in again.");
      if(!api||api.network!==NETWORK||typeof api.getInvestorData!=="function")throw new Error("Testnet investor data service is unavailable.");
      var session=await auth.requireTestnetAuth({redirectOnFailure:false});
      if(!session||session.network!==NETWORK||!clean(session.pi_uid)){state("Testnet sign-in required","Sign in through the ALBUKHR Testnet gateway to view your transaction history.");return;}
      var payload=await api.getInvestorData();
      if(!payload||payload.ok!==true||lower(payload.network)!==NETWORK||!payload.user||clean(payload.user.pi_uid)!==clean(session.pi_uid)||!Array.isArray(payload.stakes)||!Array.isArray(payload.withdrawals))throw new Error("The Testnet investor response could not be verified.");
      if(payload.user.network&&lower(payload.user.network)!==NETWORK)throw new Error("Testnet investor identity mismatch.");
      render(payload,getProjectScope());
    }catch(error){console.error("[ALBUKHR TESTNET TRANSACTION HISTORY]",error);state("Transaction history unavailable",clean(error&&error.message)||"Unable to load authenticated Testnet records. Please refresh.");}
    finally{loading=false;if(button)button.disabled=false;}
  }
  var button=byId("historyRefresh");if(button)button.addEventListener("click",refresh);
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",refresh,{once:true});else refresh();
})(window,document);
