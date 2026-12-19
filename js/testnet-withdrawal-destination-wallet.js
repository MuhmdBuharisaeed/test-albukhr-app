/* ALBUKHR TESTNET WITHDRAWAL DESTINATION WALLET v1
 * Additive integration: loaded after js/testnet-withdrawal.js.
 * Lets the investor choose any valid Pi Testnet Stellar account address.
 * The backend already persists withdrawal.wallet_address and pays that address
 * through the existing Stellar SDK payout path. Fee payment remains U2A.
 */
(function (window, document) {
  "use strict";

  var API_PATH = "/outflow-fee/withdrawal/prepare";
  var API_HOST = "test-albukhr-api.onrender.com";
  var NETWORK_HOST = "test.albukhr.com";
  var installed = false;
  var originalFetch = null;

  function clean(value) {
    return String(value == null ? "" : value).trim();
  }

  function validPiTestnetAddress(value) {
    // Stellar Ed25519 public account: 56 Base32 characters, beginning with G.
    return /^G[A-Z2-7]{55}$/.test(clean(value));
  }

  function getDestinationInput() {
    return document.getElementById("albukhrWithdrawDestination");
  }

  function installStyles() {
    if (document.getElementById("albukhrWithdrawDestinationStyles")) return;
    var style = document.createElement("style");
    style.id = "albukhrWithdrawDestinationStyles";
    style.textContent = [
      "#albukhrWithdrawDestination{display:block;width:100%;box-sizing:border-box;margin-top:9px;padding:14px 13px;border:1px solid #cfded5;border-radius:13px;background:#fff;color:#183b2c;font:600 14px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;letter-spacing:.01em;}",
      "#albukhrWithdrawDestination:focus{outline:2px solid rgba(18,132,75,.2);border-color:#16834b;}",
      "#albukhrWithdrawDestination:disabled{background:#f2f6f3;color:#53645b;opacity:1;}",
      ".albukhr-withdraw-wallet-hint{display:block;margin-top:7px;color:#66766d;font-size:12px;line-height:1.45;overflow-wrap:anywhere;}",
      ".albukhr-withdraw-wallet-error{color:#b42318!important;}"
    ].join("\n");
    document.head.appendChild(style);
  }

  function enhanceWalletField(modal) {
    if (!modal || modal.dataset.destinationWalletReady === "true") return;
    var walletBox = modal.querySelector("#albukhrWithdrawWallet");
    if (!walletBox) return;

    installStyles();
    var initialWallet = clean(walletBox.textContent);
    var input = document.createElement("input");
    input.id = "albukhrWithdrawDestination";
    input.type = "text";
    input.inputMode = "text";
    input.autocomplete = "off";
    input.spellcheck = false;
    input.maxLength = 56;
    input.placeholder = "Enter Pi Testnet wallet address (G...)";
    input.setAttribute("aria-label", "Destination Pi Testnet wallet address");
    input.value = validPiTestnetAddress(initialWallet) ? initialWallet : "";

    var label = walletBox.parentNode.querySelector("span");
    if (label) label.textContent = "Destination Testnet wallet address";
    walletBox.replaceWith(input);

    var hint = document.createElement("small");
    hint.className = "albukhr-withdraw-wallet-hint";
    hint.textContent = "You can use your own wallet or another person's Pi Testnet wallet. Check every character before continuing.";
    input.insertAdjacentElement("afterend", hint);

    input.addEventListener("input", function () {
      input.classList.remove("albukhr-withdraw-wallet-error");
      input.setCustomValidity("");
    });
    modal.dataset.destinationWalletReady = "true";
  }

  function installFetchGuard() {
    if (installed || typeof window.fetch !== "function") return;
    originalFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      var rawUrl = typeof input === "string" ? input : (input && input.url) || "";
      var url;
      try { url = new URL(rawUrl, window.location.href); }
      catch (_) { return originalFetch(input, init); }

      if (window.location.hostname !== NETWORK_HOST ||
          url.hostname !== API_HOST ||
          url.pathname.replace(/\/+$/, "") !== API_PATH ||
          !init || typeof init.body !== "string") {
        return originalFetch(input, init);
      }

      var destination = getDestinationInput();
      var wallet = clean(destination && destination.value);
      if (!validPiTestnetAddress(wallet)) {
        if (destination) {
          destination.classList.add("albukhr-withdraw-wallet-error");
          destination.setCustomValidity("Enter a valid Pi Testnet wallet address beginning with G.");
          destination.reportValidity();
          destination.focus();
        }
        return Promise.reject(new Error("INVALID_TESTNET_DESTINATION_WALLET"));
      }

      var body;
      try { body = JSON.parse(init.body); }
      catch (_) { return Promise.reject(new Error("WITHDRAWAL_REQUEST_BODY_INVALID")); }
      body.walletAddress = wallet;
      var nextInit = Object.assign({}, init, { body: JSON.stringify(body) });

      return originalFetch(input, nextInit).then(async function (response) {
        // Show the destination that the server actually persisted in the request.
        if (response && response.ok) {
          try {
            var data = await response.clone().json();
            var accepted = clean(data && data.withdrawal && data.withdrawal.wallet_address);
            if (data && data.success === true && validPiTestnetAddress(accepted) && destination) {
              destination.value = accepted;
              destination.disabled = true;
              var hint = destination.nextElementSibling;
              if (hint) hint.textContent = "Destination accepted by the Testnet server. It is locked for this withdrawal request.";
            }
          } catch (_) { /* The original API consumer handles response parsing. */ }
        }
        return response;
      });
    };
    installed = true;
  }

  function scan() {
    var modal = document.getElementById("albukhrWithdrawalModal");
    if (modal) enhanceWalletField(modal);
  }

  function init() {
    if (window.location.hostname !== NETWORK_HOST) return;
    installFetchGuard();
    scan();
    var observer = new MutationObserver(scan);
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})(window, document);
