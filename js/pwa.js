/* Service Worker registration + smart Mobile & Tablet Install App popup */
window.FLAPZO_PWA = (() => {
  const COOLDOWN_MS = 3 * 24 * 60 * 60 * 1000; // 3 days after dismiss
  let deferredPrompt = null;
  let popupEl = null;
  let headerInstallBtn = null;
  let installed = false;

  function isStandalone() {
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true
    );
  }

  function isMobileOrTablet() {
    const ua = navigator.userAgent || "";
    const uaMatch = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Tablet|Silk/i.test(ua);
    const iPadOS = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
    const coarseViewport =
      window.matchMedia("(pointer: coarse)").matches && window.innerWidth <= 1180;
    const narrowTouch = navigator.maxTouchPoints > 0 && window.innerWidth <= 1024;
    return uaMatch || iPadOS || coarseViewport || narrowTouch;
  }

  function isIOS() {
    const ua = navigator.userAgent || "";
    return (
      /iPhone|iPad|iPod/i.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
    );
  }

  function isAndroid() {
    return /Android/i.test(navigator.userAgent || "");
  }

  function canAutoShowPopup() {
    if (installed || isStandalone()) return false;
    if (!isMobileOrTablet()) return false;
    const state = window.FLAPZO_STORAGE.load();
    if (state.installDismissedAt && Date.now() - state.installDismissedAt < COOLDOWN_MS) {
      return false;
    }
    return true;
  }

  function updateInstallContent() {
    if (!popupEl) return;
    const actionBtn = popupEl.querySelector("#install-now-btn");
    const desc = popupEl.querySelector("#install-desc");
    const steps = popupEl.querySelector("#install-steps");

    if (deferredPrompt) {
      actionBtn.style.display = "inline-flex";
      actionBtn.textContent = "Install App";
      steps.style.display = "none";
      desc.textContent = "Add Flapzo to your home screen for full-screen play, offline access, and smoother performance.";
    } else if (isIOS()) {
      actionBtn.style.display = "none";
      steps.style.display = "block";
      steps.innerHTML =
        "<li>Tap the <strong>Share</strong> icon in Safari</li>" +
        "<li>Choose <strong>Add to Home Screen</strong></li>" +
        "<li>Tap <strong>Add</strong> to launch like a native app</li>";
      desc.textContent = "Play full-screen on your iPhone or iPad—even offline!";
    } else if (isAndroid()) {
      actionBtn.style.display = "none";
      steps.style.display = "block";
      steps.innerHTML =
        "<li>Open your browser menu (<strong>⋮</strong>)</li>" +
        "<li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong></li>" +
        "<li>Enjoy Flapzo full-screen like an Android app!</li>";
      desc.textContent = "Install Flapzo for instant launch and offline play.";
    } else {
      actionBtn.style.display = "none";
      steps.style.display = "block";
      steps.innerHTML =
        "<li>Open your browser menu</li>" +
        "<li>Select <strong>Install Flapzo</strong> or <strong>Add to Home screen</strong></li>";
      desc.textContent = "Install Flapzo as an app for full-screen play.";
    }
  }

  function showPopup(force = false) {
    if (!popupEl) return;
    if (installed || isStandalone()) return;
    if (!force && !canAutoShowPopup()) return;
    updateInstallContent();
    popupEl.classList.add("visible");
    popupEl.setAttribute("aria-hidden", "false");
  }

  function hidePopup(persistDismiss = false) {
    if (!popupEl) return;
    popupEl.classList.remove("visible");
    popupEl.setAttribute("aria-hidden", "true");
    if (persistDismiss) {
      window.FLAPZO_STORAGE.update({ installDismissedAt: Date.now() });
    }
  }

  async function triggerInstall() {
    window.FLAPZO_AUDIO.playClick();
    if (!deferredPrompt) {
      showPopup(true);
      return;
    }
    try {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      deferredPrompt = null;
      if (outcome === "accepted") {
        installed = true;
        hidePopup(false);
        if (headerInstallBtn) headerInstallBtn.style.display = "none";
      } else {
        hidePopup(true);
      }
    } catch {
      hidePopup(true);
    }
  }

  function syncHeaderButton() {
    if (!headerInstallBtn) return;
    const shouldShow = !installed && !isStandalone() && (deferredPrompt || isMobileOrTablet());
    headerInstallBtn.style.display = shouldShow ? "inline-flex" : "none";
  }

  function init() {
    popupEl = document.getElementById("install-popup");
    headerInstallBtn = document.getElementById("header-install-btn");

    const nowBtn = document.getElementById("install-now-btn");
    const laterBtn = document.getElementById("install-later-btn");
    const closeBtn = document.getElementById("install-close-btn");

    if (nowBtn) nowBtn.addEventListener("click", triggerInstall);
    if (laterBtn) laterBtn.addEventListener("click", () => {
      window.FLAPZO_AUDIO.playClick();
      hidePopup(true);
    });
    if (closeBtn) closeBtn.addEventListener("click", () => {
      window.FLAPZO_AUDIO.playClick();
      hidePopup(true);
    });
    if (headerInstallBtn) {
      headerInstallBtn.addEventListener("click", () => {
        window.FLAPZO_AUDIO.playClick();
        if (deferredPrompt) {
          triggerInstall();
        } else {
          showPopup(true);
        }
      });
    }

    // Register Service Worker with zero HTTP-cache lag and automatic background updates
    if ("serviceWorker" in navigator) {
      let refreshing = false;
      const hadController = Boolean(navigator.serviceWorker.controller);

      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (!hadController || refreshing) return;
        const mode = window.FLAPZO_GAME && window.FLAPZO_GAME.getState
          ? window.FLAPZO_GAME.getState().mode
          : "menu";
        // Avoid interrupting an active flight; refresh cleanly otherwise
        if (mode !== "playing") {
          refreshing = true;
          window.location.reload();
        } else {
          // Reload once the player returns from gameplay
          const checkIdle = setInterval(() => {
            const cur = window.FLAPZO_GAME.getState().mode;
            if (cur !== "playing" && !refreshing) {
              clearInterval(checkIdle);
              refreshing = true;
              window.location.reload();
            }
          }, 800);
        }
      });

      const registerAndCheck = () => {
        navigator.serviceWorker
          .register("./sw.js", { updateViaCache: "none" })
          .then((reg) => {
            if (reg.waiting) {
              reg.waiting.postMessage({ type: "SKIP_WAITING" });
            }
            reg.addEventListener("updatefound", () => {
              const nw = reg.installing;
              if (!nw) return;
              nw.addEventListener("statechange", () => {
                if (nw.state === "installed" && navigator.serviceWorker.controller) {
                  nw.postMessage({ type: "SKIP_WAITING" });
                }
              });
            });
            // Force immediate update check on open
            reg.update().catch(() => {});

            // Re-check for updates whenever user resumes the installed app
            document.addEventListener("visibilitychange", () => {
              if (document.visibilityState === "visible") {
                reg.update().catch(() => {});
              }
            });
            window.addEventListener("online", () => {
              reg.update().catch(() => {});
            });
          })
          .catch(() => {});
      };

      if (document.readyState === "complete") {
        registerAndCheck();
      } else {
        window.addEventListener("load", registerAndCheck);
      }
    }

    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredPrompt = e;
      syncHeaderButton();
      if (canAutoShowPopup()) {
        setTimeout(() => showPopup(false), 1200);
      } else {
        updateInstallContent();
      }
    });

    window.addEventListener("appinstalled", () => {
      installed = true;
      deferredPrompt = null;
      hidePopup(false);
      syncHeaderButton();
    });

    syncHeaderButton();

    // Auto-show friendly install card on mobile/tablet after quick initial paint
    if (canAutoShowPopup()) {
      setTimeout(() => {
        if (!installed && !isStandalone()) {
          showPopup(false);
        }
      }, 1800);
    }
  }

  return {
    init,
    showPopup,
    hidePopup,
    isMobileOrTablet,
    isStandalone
  };
})();
