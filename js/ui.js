/* UI Controller: 3D tilt cards, HUD, 10-Bird Aviary modal, Game Over, Unlock Toasts */
window.FLAPZO_UI = (() => {
  const { BIRDS, DIFFICULTIES, getBirdById, getNextLockedBird, getUnlockedBirds } = window.FLAPZO_CONFIG;

  const $ = (id) => document.getElementById(id);

  let els = {};
  let toastTimer = null;

  function getMedal(score) {
    if (score >= 160) return { label: "MYTHIC", icon: "👑", color: "#fde047", ring: "rgba(253,224,71,0.55)" };
    if (score >= 100) return { label: "DIAMOND", icon: "💎", color: "#67e8f9", ring: "rgba(103,232,249,0.55)" };
    if (score >= 50) return { label: "GOLD", icon: "🥇", color: "#fbbf24", ring: "rgba(251,191,36,0.55)" };
    if (score >= 25) return { label: "SILVER", icon: "🥈", color: "#e2e8f0", ring: "rgba(226,232,240,0.45)" };
    if (score >= 10) return { label: "BRONZE", icon: "🥉", color: "#fb923c", ring: "rgba(251,146,60,0.45)" };
    return { label: "RISING", icon: "🪶", color: "#93c5fd", ring: "rgba(147,197,253,0.4)" };
  }

  function apply3DTilt(card) {
    if (!card || window.matchMedia("(pointer: coarse)").matches) return;
    card.addEventListener("pointermove", (e) => {
      const rect = card.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      card.style.transform = `perspective(900px) rotateY(${x * 8}deg) rotateX(${-y * 8}deg) translateZ(6px)`;
    });
    card.addEventListener("pointerleave", () => {
      card.style.transform = "";
    });
  }

  function showScreen(mode) {
    els.menuScreen.classList.toggle("active", mode === "menu");
    els.hud.classList.toggle("active", mode === "ready" || mode === "playing" || mode === "paused");
    els.readyPrompt.classList.toggle("active", mode === "ready");
    els.pauseOverlay.classList.toggle("active", mode === "paused");
    els.gameOverOverlay.classList.toggle("active", mode === "gameover");

    if (mode === "menu") {
      refreshMenuSummary();
    }
  }

  function refreshMenuSummary() {
    const st = window.FLAPZO_GAME.getState();
    const bird = getBirdById(st.selectedBirdId);
    const unlocked = getUnlockedBirds(st.highScore).length;
    const nextBird = getNextLockedBird(st.highScore);

    els.menuBest.textContent = st.highScore;
    els.menuBirdImg.src = bird.sprite;
    els.menuBirdImg.alt = bird.name;
    els.menuBirdName.textContent = bird.name;
    els.menuBirdTier.textContent = `LV ${bird.level} · ${bird.rarity}`;
    els.menuBirdTier.style.color = bird.rarityColor;
    els.menuUnlockCount.textContent = `${unlocked}/${BIRDS.length}`;
    els.hudBest.textContent = st.highScore;

    if (nextBird) {
      const prevThreshold = (() => {
        const idx = BIRDS.indexOf(nextBird);
        return idx > 0 ? BIRDS[idx - 1].unlockScore : 0;
      })();
      const pct = Math.max(
        0,
        Math.min(100, ((st.highScore - prevThreshold) / Math.max(1, nextBird.unlockScore - prevThreshold)) * 100)
      );
      els.nextUnlockLabel.textContent = `Next: ${nextBird.name} (${st.highScore}/${nextBird.unlockScore})`;
      els.nextUnlockBar.style.width = `${pct}%`;
      els.nextUnlockWrap.style.display = "block";
    } else {
      els.nextUnlockLabel.textContent = "All 10 Birds Unlocked! 🏆";
      els.nextUnlockBar.style.width = "100%";
      els.nextUnlockWrap.style.display = "block";
    }

    // Difficulty pill states
    document.querySelectorAll(".diff-pill").forEach((btn) => {
      btn.classList.toggle("selected", btn.dataset.diff === st.difficultyId);
    });
  }

  function renderAviary() {
    const st = window.FLAPZO_GAME.getState();
    const unlockedCount = getUnlockedBirds(st.highScore).length;
    els.aviaryProgress.textContent = `${unlockedCount} / ${BIRDS.length} Unlocked · Best: ${st.highScore}`;

    els.aviaryGrid.innerHTML = BIRDS.map((b) => {
      const isUnlocked = st.highScore >= b.unlockScore;
      const isSelected = st.selectedBirdId === b.id;
      const pct = b.unlockScore === 0 ? 100 : Math.min(100, Math.round((st.highScore / b.unlockScore) * 100));

      return `
        <button
          type="button"
          class="bird-card ${isUnlocked ? "unlocked" : "locked"} ${isSelected ? "selected" : ""}"
          data-bird-id="${b.id}"
          style="--accent: ${b.rarityColor}; --glow: ${b.glow};"
          ${isUnlocked ? "" : "aria-disabled=\"true\""}
        >
          <span class="bird-lv">LV ${b.level}</span>
          <span class="bird-rarity" style="color:${b.rarityColor}">${b.rarity}</span>
          <div class="bird-sprite-wrap">
            <img src="${b.sprite}" alt="${b.name}" loading="lazy" decoding="async">
            ${isUnlocked ? "" : `<span class="lock-icon" aria-hidden="true">🔒</span>`}
          </div>
          <strong class="bird-name">${b.name}</strong>
          <span class="bird-title">${b.title}</span>
          ${
            isSelected
              ? `<span class="bird-status equipped">Equipped</span>`
              : isUnlocked
              ? `<span class="bird-status ready">Select</span>`
              : `
                <div class="bird-lock-progress">
                  <div class="mini-bar"><span style="width:${pct}%"></span></div>
                  <small>Best ${st.highScore}/${b.unlockScore}</small>
                </div>
              `
          }
        </button>
      `;
    }).join("");

    els.aviaryGrid.querySelectorAll(".bird-card").forEach((card) => {
      card.addEventListener("click", () => {
        const id = card.dataset.birdId;
        const ok = window.FLAPZO_GAME.selectBird(id);
        if (ok) {
          window.FLAPZO_AUDIO.playClick();
          renderAviary();
          refreshMenuSummary();
        } else {
          card.classList.remove("shake");
          void card.offsetWidth;
          card.classList.add("shake");
          const b = getBirdById(id);
          showToast(`Reach Best Score ${b.unlockScore} to unlock ${b.name}!`, b.sprite, "Locked Bird");
        }
      });
    });
  }

  function openAviary() {
    window.FLAPZO_AUDIO.playClick();
    renderAviary();
    els.aviaryModal.classList.add("visible");
    els.aviaryModal.setAttribute("aria-hidden", "false");
  }

  function closeAviary() {
    window.FLAPZO_AUDIO.playClick();
    els.aviaryModal.classList.remove("visible");
    els.aviaryModal.setAttribute("aria-hidden", "true");
  }

  function showToast(message, imgSrc = "", eyebrow = "Bird Unlocked!") {
    els.toastEyebrow.textContent = eyebrow;
    els.toastMsg.textContent = message;
    if (imgSrc) {
      els.toastImg.src = imgSrc;
      els.toastImg.style.display = "block";
    } else {
      els.toastImg.style.display = "none";
    }
    els.toast.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.remove("visible");
    }, 3400);
  }

  function syncSettingButtons() {
    const st = window.FLAPZO_GAME.getState();
    els.soundBtn.setAttribute("aria-pressed", String(st.soundEnabled));
    els.soundBtn.innerHTML = st.soundEnabled ? "🔊" : "🔇";
    els.soundBtn.title = st.soundEnabled ? "Mute Sound" : "Enable Sound";

    els.hapticsToggle.checked = st.hapticsEnabled;
    els.soundToggle.checked = st.soundEnabled;
  }

  function populateGameOver(data) {
    const medal = getMedal(data.score);
    els.goScore.textContent = data.score;
    els.goBest.textContent = data.highScore;
    els.goBonus.textContent = data.bonus > 0 ? `+${data.bonus} ★` : "0";
    els.goMedalIcon.textContent = medal.icon;
    els.goMedalLabel.textContent = medal.label;
    els.goMedalBadge.style.borderColor = medal.color;
    els.goMedalBadge.style.boxShadow = `0 0 28px ${medal.ring}`;
    els.goNewRecordBadge.style.display = data.isNewRecord ? "inline-flex" : "none";

    // Next bird progress
    const nextBird = getNextLockedBird(data.highScore);
    if (data.unlockedBirds && data.unlockedBirds.length > 0) {
      const latest = data.unlockedBirds[data.unlockedBirds.length - 1];
      els.goUnlockBox.style.display = "flex";
      els.goUnlockBox.classList.add("celebrate");
      els.goUnlockImg.src = latest.sprite;
      els.goUnlockText.innerHTML = `<strong>Unlocked ${latest.name}!</strong><span>Equip it now in the Bird Aviary</span>`;
      els.goEquipBtn.style.display = "inline-flex";
      els.goEquipBtn.onclick = () => {
        window.FLAPZO_AUDIO.playClick();
        window.FLAPZO_GAME.selectBird(latest.id);
        refreshMenuSummary();
        els.goEquipBtn.textContent = "Equipped ✓";
        els.goEquipBtn.disabled = true;
      };
      els.goEquipBtn.textContent = "Equip";
      els.goEquipBtn.disabled = false;
    } else if (nextBird) {
      const needed = nextBird.unlockScore - data.highScore;
      els.goUnlockBox.style.display = "flex";
      els.goUnlockBox.classList.remove("celebrate");
      els.goUnlockImg.src = nextBird.sprite;
      els.goUnlockText.innerHTML = `<strong>${needed} more to unlock ${nextBird.name}</strong><span>Level ${nextBird.level} · ${nextBird.rarity}</span>`;
      els.goEquipBtn.style.display = "none";
    } else {
      els.goUnlockBox.style.display = "none";
    }
  }

  function init() {
    els = {
      loader: $("app-loader"),
      loaderBar: $("loader-bar"),
      canvas: $("game-canvas"),
      menuScreen: $("menu-screen"),
      menuCard: $("menu-card"),
      menuBest: $("menu-best"),
      menuBirdImg: $("menu-bird-img"),
      menuBirdName: $("menu-bird-name"),
      menuBirdTier: $("menu-bird-tier"),
      menuUnlockCount: $("menu-unlock-count"),
      nextUnlockWrap: $("next-unlock-wrap"),
      nextUnlockLabel: $("next-unlock-label"),
      nextUnlockBar: $("next-unlock-bar"),
      playBtn: $("play-btn"),
      openAviaryBtn: $("open-aviary-btn"),
      menuBirdBtn: $("menu-bird-btn"),
      hud: $("hud"),
      hudScore: $("hud-score"),
      hudBest: $("hud-best"),
      hudBiome: $("hud-biome"),
      pauseBtn: $("pause-btn"),
      soundBtn: $("sound-btn"),
      readyPrompt: $("ready-prompt"),
      pauseOverlay: $("pause-overlay"),
      resumeBtn: $("resume-btn"),
      restartPauseBtn: $("restart-pause-btn"),
      menuPauseBtn: $("menu-pause-btn"),
      gameOverOverlay: $("gameover-overlay"),
      goCard: $("gameover-card"),
      goScore: $("go-score"),
      goBest: $("go-best"),
      goBonus: $("go-bonus"),
      goMedalBadge: $("go-medal-badge"),
      goMedalIcon: $("go-medal-icon"),
      goMedalLabel: $("go-medal-label"),
      goNewRecordBadge: $("go-new-record"),
      goUnlockBox: $("go-unlock-box"),
      goUnlockImg: $("go-unlock-img"),
      goUnlockText: $("go-unlock-text"),
      goEquipBtn: $("go-equip-btn"),
      playAgainBtn: $("play-again-btn"),
      goAviaryBtn: $("go-aviary-btn"),
      goMenuBtn: $("go-menu-btn"),
      aviaryModal: $("aviary-modal"),
      aviaryCloseBtn: $("aviary-close-btn"),
      aviaryGrid: $("aviary-grid"),
      aviaryProgress: $("aviary-progress"),
      soundToggle: $("sound-toggle"),
      hapticsToggle: $("haptics-toggle"),
      toast: $("unlock-toast"),
      toastImg: $("toast-img"),
      toastEyebrow: $("toast-eyebrow"),
      toastMsg: $("toast-msg")
    };

    // Only show splash overlay if initial load takes >160ms; avoids mid-fade flash on fast devices
    let assetsReady = false;
    const hideLoader = () => {
      assetsReady = true;
      els.loader.classList.remove("loading");
      els.loader.style.display = "none";
    };
    const showLoaderTimer = setTimeout(() => {
      if (!assetsReady) els.loader.classList.add("loading");
    }, 160);
    setTimeout(() => {
      clearTimeout(showLoaderTimer);
      hideLoader();
    }, 900);

    window.FLAPZO_GAME.init(
      els.canvas,
      {
        onStateChange: showScreen,
        onScoreChange: (score, best) => {
          els.hudScore.textContent = score;
          els.hudBest.textContent = best;
          els.hudScore.classList.remove("pop");
          void els.hudScore.offsetWidth;
          els.hudScore.classList.add("pop");
        },
        onBiomeChange: (name) => {
          els.hudBiome.textContent = name;
        },
        onUnlock: (bird) => {
          showToast(`${bird.name} (LV ${bird.level} ${bird.rarity}) is now yours!`, bird.sprite, "New Bird Unlocked!");
        },
        onGameOver: populateGameOver
      },
      (done, total) => {
        const pct = Math.round((done / total) * 100);
        els.loaderBar.style.width = `${pct}%`;
        // Release loader as soon as first 3 birds are ready — rest stream in smoothly
        if (done >= 3) {
          setTimeout(hideLoader, 120);
        }
      }
    );

    // 3D tilt hover effect on desktop cards
    apply3DTilt(els.menuCard);
    apply3DTilt(els.goCard);

    // Difficulty buttons
    document.querySelectorAll(".diff-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.FLAPZO_AUDIO.playClick();
        window.FLAPZO_GAME.setDifficulty(btn.dataset.diff);
        refreshMenuSummary();
      });
    });

    // Primary navigation buttons
    els.playBtn.addEventListener("click", () => {
      window.FLAPZO_AUDIO.playClick();
      window.FLAPZO_GAME.startReady();
    });
    els.openAviaryBtn.addEventListener("click", openAviary);
    els.menuBirdBtn.addEventListener("click", openAviary);
    els.aviaryCloseBtn.addEventListener("click", closeAviary);
    els.aviaryModal.addEventListener("click", (e) => {
      if (e.target === els.aviaryModal) closeAviary();
    });

    // HUD controls
    els.pauseBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      window.FLAPZO_AUDIO.playClick();
      window.FLAPZO_GAME.togglePause();
    });
    els.soundBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const next = !window.FLAPZO_GAME.getState().soundEnabled;
      window.FLAPZO_GAME.setSoundEnabled(next);
      syncSettingButtons();
      if (next) window.FLAPZO_AUDIO.playClick();
    });

    // Pause overlay buttons
    els.resumeBtn.addEventListener("click", () => {
      window.FLAPZO_AUDIO.playClick();
      window.FLAPZO_GAME.togglePause();
    });
    els.restartPauseBtn.addEventListener("click", () => {
      window.FLAPZO_AUDIO.playClick();
      window.FLAPZO_GAME.startReady();
    });
    els.menuPauseBtn.addEventListener("click", () => {
      window.FLAPZO_AUDIO.playClick();
      window.FLAPZO_GAME.goToMenu();
    });

    // Game Over buttons
    els.playAgainBtn.addEventListener("click", () => {
      window.FLAPZO_AUDIO.playClick();
      window.FLAPZO_GAME.startReady();
    });
    els.goAviaryBtn.addEventListener("click", openAviary);
    els.goMenuBtn.addEventListener("click", () => {
      window.FLAPZO_AUDIO.playClick();
      window.FLAPZO_GAME.goToMenu();
    });

    // Settings toggles inside Aviary footer
    els.soundToggle.addEventListener("change", () => {
      window.FLAPZO_GAME.setSoundEnabled(els.soundToggle.checked);
      syncSettingButtons();
      if (els.soundToggle.checked) window.FLAPZO_AUDIO.playClick();
    });
    els.hapticsToggle.addEventListener("change", () => {
      window.FLAPZO_GAME.setHapticsEnabled(els.hapticsToggle.checked);
      window.FLAPZO_AUDIO.playClick();
    });

    syncSettingButtons();
    refreshMenuSummary();
    showScreen("menu");

    // Initialize PWA & mobile/tablet install popup
    window.FLAPZO_PWA.init();
  }

  document.addEventListener("DOMContentLoaded", init);

  return { openAviary, closeAviary, showToast };
})();
