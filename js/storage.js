/* Safe localStorage persistence for high scores, unlocks, and preferences */
window.FLAPZO_STORAGE = (() => {
  const KEY = "flapzo_state_v1";
  const LEGACY_KEY = "skybound_flappy_state_v1";

  const DEFAULTS = {
    highScore: 0,
    selectedBirdId: "bird-01",
    difficulty: "classic",
    totalGames: 0,
    totalPipes: 0,
    soundEnabled: true,
    hapticsEnabled: true,
    installDismissedAt: 0,
    hasSeenInstallHint: false
  };

  let memoryState = { ...DEFAULTS };

  function load() {
    try {
      const raw = localStorage.getItem(KEY) || localStorage.getItem(LEGACY_KEY);
      if (!raw) return { ...DEFAULTS };
      const parsed = JSON.parse(raw);
      return { ...DEFAULTS, ...parsed };
    } catch {
      return { ...memoryState };
    }
  }

  function save(state) {
    memoryState = { ...state };
    try {
      localStorage.setItem(KEY, JSON.stringify(memoryState));
    } catch {
      // Ignore storage quota/private mode errors
    }
    return memoryState;
  }

  function update(patch) {
    const next = { ...load(), ...patch };
    return save(next);
  }

  return {
    KEY,
    DEFAULTS,
    load,
    save,
    update
  };
})();
