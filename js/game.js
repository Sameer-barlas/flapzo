/* Decoupled delta-time game engine: smooth physics, progressive difficulty, unlocks & particles */
window.FLAPZO_GAME = (() => {
  const { BIRDS, DIFFICULTIES, getBirdById } = window.FLAPZO_CONFIG;

  let canvas = null;
  let ctx = null;
  let rafId = null;
  let lastTs = 0;

  // Viewport logical dimensions
  let viewW = 480;
  let viewH = 720;
  let groundY = 632;

  // Callbacks supplied by ui.js
  let callbacks = {
    onStateChange: () => {},
    onScoreChange: () => {},
    onBiomeChange: () => {},
    onUnlock: () => {},
    onGameOver: () => {}
  };

  // Persistent state snapshot
  let mode = "menu"; // menu | ready | playing | paused | gameover
  let difficultyId = "classic";
  let highScore = 0;
  let selectedBirdId = "bird-01";
  let soundEnabled = true;
  let hapticsEnabled = true;

  // Run state
  let score = 0;
  let runBonus = 0;
  let runNewRecord = false;
  let newRecordTriggered = false;
  let runUnlockedIds = [];
  let currentBiomeName = "Sunlit Meadow";
  let time = 0;
  let scrollX = 0;
  let spawnTimer = 0;
  let pipesSpawned = 0;
  let hitStopTimer = 0;
  let shakeTimer = 0;
  let shakeMag = 0;
  let flashAlpha = 0;

  let pipes = [];
  let rings = [];
  let particles = [];
  let floatingTexts = [];
  let trailAccum = 0;

  const bird = {
    x: 130,
    y: 260,
    vy: 0,
    size: 56,
    angle: 0,
    scaleX: 1,
    scaleY: 1,
    flapPulse: 0,
    wingPhase: 0,
    wingAngle: 0,
    wingScaleY: 1,
    wingSkew: 0,
    flapBoost: 0,
    swooshAlpha: 0
  };

  function resize() {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = Math.max(320, window.innerWidth);
    viewH = Math.max(460, window.innerHeight);
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    canvas.style.width = `${viewW}px`;
    canvas.style.height = `${viewH}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const groundH = Math.max(70, Math.min(104, viewH * 0.135));
    groundY = viewH - groundH;
    bird.size = Math.max(48, Math.min(64, Math.min(viewW, viewH) * 0.095));
    bird.x = Math.round(Math.max(82, Math.min(viewW * 0.28, 260)));
    if (mode === "menu" || mode === "ready") {
      bird.y = groundY * 0.44;
    }
  }

  function getDiffConfig() {
    return DIFFICULTIES[difficultyId] || DIFFICULTIES.classic;
  }

  function getCurrentSpeed() {
    const d = getDiffConfig();
    // Smooth logarithmic-like ramp — gentle at first, exhilarating deep in a run
    const progress = 1 - Math.exp(-score / 38);
    return d.baseSpeed + (d.maxSpeed - d.baseSpeed) * progress;
  }

  function getCurrentGap() {
    const d = getDiffConfig();
    // Gentle forgiveness on first 2 pipes
    const introBonus = pipesSpawned < 2 ? 0.045 : 0;
    const progress = 1 - Math.exp(-score / 34);
    const ratio = d.baseGapRatio - (d.baseGapRatio - d.minGapRatio) * progress + introBonus;
    return Math.max(bird.size * 2.55, Math.min(groundY * 0.44, groundY * ratio));
  }

  function getCurrentSpacing() {
    const d = getDiffConfig();
    const progress = 1 - Math.exp(-score / 42);
    return d.pipeSpacingBase - (d.pipeSpacingBase - d.pipeSpacingMin) * progress;
  }

  function spawnTrailParticle() {
    const b = getBirdById(selectedBirdId);
    const color = b.trailColors[Math.floor(Math.random() * b.trailColors.length)];
    const shapeMap = {
      leaf: "leaf",
      star: "star",
      solar: "star",
      spark: "star",
      volt: "star"
    };
    const shape = shapeMap[b.trailType] || "circle";
    particles.push({
      x: bird.x - bird.size * 0.38 + (Math.random() - 0.5) * 10,
      y: bird.y + (Math.random() - 0.5) * 16,
      vx: -getCurrentSpeed() * (0.4 + Math.random() * 0.35),
      vy: (Math.random() - 0.5) * 48 + (b.trailType === "snow" ? 28 : b.trailType === "ember" ? -38 : 0),
      size: 3 + Math.random() * (shape === "star" ? 4.5 : 3.2),
      color,
      life: 0.45 + Math.random() * 0.35,
      maxLife: 0.8,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 6,
      shape,
      shrink: shape === "circle"
    });
  }

  function spawnBurst(x, y, colors, count = 18, shape = "circle") {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 70 + Math.random() * 210;
      const life = 0.5 + Math.random() * 0.5;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (shape === "confetti" ? 120 : 0),
        size: shape === "confetti" ? 5 + Math.random() * 4 : 3.5 + Math.random() * 4,
        color: colors[i % colors.length],
        life,
        maxLife: life,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 12,
        gravity: shape === "confetti" ? 420 : 120,
        shape,
        shrink: shape === "circle"
      });
    }
  }

  function spawnFloatingText(x, y, text, color = "#ffffff", size = 24) {
    floatingTexts.push({
      x,
      y,
      text,
      color,
      size,
      life: 0.95,
      maxLife: 0.95,
      vy: -68
    });
  }

  function spawnPipe() {
    const diff = getDiffConfig();
    const pipeWidth = Math.max(58, Math.min(78, viewW * 0.13));
    const gap = getCurrentGap();
    const minTop = Math.max(56, groundY * 0.11);
    const maxTop = groundY - gap - Math.max(66, groundY * 0.12);

    // Keep consecutive pipe height changes fair & fun to read
    let baseTop = minTop + Math.random() * Math.max(20, maxTop - minTop);
    if (pipes.length > 0) {
      const prev = pipes[pipes.length - 1];
      const maxJump = Math.min(185, groundY * 0.31);
      baseTop = Math.max(minTop, Math.min(maxTop, Math.max(prev.baseTop - maxJump, Math.min(prev.baseTop + maxJump, baseTop))));
    }

    const canMove = pipesSpawned >= 3 && score >= diff.movingPipeScore && Math.random() < 0.34;
    const pipe = {
      x: viewW + pipeWidth + 24,
      width: pipeWidth,
      baseTop,
      topHeight: baseTop,
      gap,
      passed: false,
      moving: canMove,
      moveAmp: canMove ? Math.min(48, Math.max(22, (maxTop - minTop) * 0.25)) : 0,
      moveSpeed: canMove ? 1.55 + Math.random() * 0.85 : 0,
      movePhase: Math.random() * Math.PI * 2,
      minTop,
      maxTop
    };
    pipes.push(pipe);

    // Bonus golden star ring inside select gaps
    if (pipesSpawned >= 1 && Math.random() < diff.bonusRingChance) {
      rings.push({
        x: pipe.x + pipeWidth / 2,
        y: baseTop + gap / 2,
        radius: Math.max(15, Math.min(22, gap * 0.12)),
        collected: false,
        phase: Math.random() * Math.PI * 2,
        pipeRef: pipe
      });
    }

    pipesSpawned++;
  }

  function vibrate(ms) {
    if (!hapticsEnabled) return;
    try {
      if (navigator.vibrate) navigator.vibrate(ms);
    } catch {
      // Ignore unsupported vibrate
    }
  }

  function flap() {
    window.FLAPZO_AUDIO.unlock();

    if (mode === "ready") {
      mode = "playing";
      spawnTimer = 0.65;
      callbacks.onStateChange(mode);
    }
    if (mode !== "playing") return;

    const diff = getDiffConfig();
    bird.vy = diff.jumpVelocity;
    bird.scaleX = 0.86;
    bird.scaleY = 1.18;
    bird.flapPulse = 0;
    // Kick off a snappy 3D wing downstroke
    bird.wingPhase = 0.15;
    bird.flapBoost = 1.0;
    bird.swooshAlpha = 0.85;

    window.FLAPZO_AUDIO.playFlap();
    vibrate(8);

    const bCfg = getBirdById(selectedBirdId);
    // Crisp air puff ring under bird
    particles.push({
      x: bird.x - 4,
      y: bird.y + bird.size * 0.22,
      vx: -40,
      vy: 40,
      size: 10,
      color: bCfg.trailColors[0],
      life: 0.28,
      maxLife: 0.28,
      rot: 0,
      vRot: 0,
      shape: "ring",
      shrink: false
    });
  }

  function handlePointEarned(amount, x, y, isBonus = false) {
    score += amount;
    if (isBonus) {
      runBonus += amount;
      window.FLAPZO_AUDIO.playBonusRing();
      vibrate(14);
      spawnBurst(x, y, ["#fef08a", "#fbbf24", "#ffffff"], 14, "star");
      spawnFloatingText(x, y - 22, `+${amount} ★`, "#fde047", 26);
    } else {
      window.FLAPZO_AUDIO.playScore(score);
      spawnFloatingText(bird.x + 12, bird.y - 34, "+1", "#ffffff", 20);
    }

    // Check high score & instant unlocks
    if (score > highScore) {
      highScore = score;
      runNewRecord = true;
      window.FLAPZO_STORAGE.update({ highScore });

      if (!newRecordTriggered && highScore >= 3) {
        newRecordTriggered = true;
        window.FLAPZO_AUDIO.playNewRecord();
        spawnBurst(bird.x + 20, bird.y - 20, ["#fde047", "#fb7185", "#38bdf8", "#4ade80"], 26, "confetti");
        spawnFloatingText(viewW * 0.5, groundY * 0.26, "NEW RECORD!", "#fde047", 30);
      }

      // Check newly unlocked birds
      for (const b of BIRDS) {
        if (b.unlockScore > 0 && highScore >= b.unlockScore && !runUnlockedIds.includes(b.id)) {
          // Was it locked before this run?
          if (score - amount < b.unlockScore) {
            runUnlockedIds.push(b.id);
            window.FLAPZO_AUDIO.playUnlock();
            spawnBurst(viewW * 0.5, groundY * 0.34, ["#fde047", b.accent, "#ffffff"], 32, "confetti");
            callbacks.onUnlock(b);
          }
        }
      }
    }

    callbacks.onScoreChange(score, highScore, runNewRecord);
  }

  function triggerGameOver() {
    if (mode === "gameover") return;
    mode = "gameover";
    hitStopTimer = 0.055;
    shakeTimer = 0.34;
    shakeMag = 11;
    flashAlpha = 0.72;

    window.FLAPZO_AUDIO.playHit();
    vibrate([25, 30, 45]);

    const bCfg = getBirdById(selectedBirdId);
    spawnBurst(bird.x, bird.y, [...bCfg.trailColors, "#ffffff"], 22, "circle");

    const st = window.FLAPZO_STORAGE.load();
    window.FLAPZO_STORAGE.update({
      highScore,
      totalGames: (st.totalGames || 0) + 1,
      totalPipes: (st.totalPipes || 0) + score
    });

    callbacks.onStateChange(mode);
    callbacks.onGameOver({
      score,
      highScore,
      bonus: runBonus,
      isNewRecord: runNewRecord,
      unlockedBirds: runUnlockedIds.map((id) => getBirdById(id)),
      difficultyId
    });
  }

  function checkCollisions() {
    const r = bird.size * 0.3; // Generous fair circular hitbox

    // Ground & ceiling
    if (bird.y + r >= groundY) {
      bird.y = groundY - r;
      triggerGameOver();
      return;
    }
    if (bird.y - r <= 4) {
      bird.y = r + 4;
      if (bird.vy < 0) bird.vy = 0;
    }

    // Pipes (circle vs AABB)
    for (const p of pipes) {
      const topRect = { x: p.x - 4, y: 0, w: p.width + 8, h: p.topHeight };
      const botY = p.topHeight + p.gap;
      const botRect = { x: p.x - 4, y: botY, w: p.width + 8, h: groundY - botY };

      if (circleHitsRect(bird.x, bird.y, r, topRect) || circleHitsRect(bird.x, bird.y, r, botRect)) {
        triggerGameOver();
        return;
      }
    }
  }

  function circleHitsRect(cx, cy, r, rect) {
    const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
    const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy < r * r;
  }

  function update(dt) {
    if (hitStopTimer > 0) {
      hitStopTimer -= dt;
      return;
    }

    time += dt;
    flashAlpha = Math.max(0, flashAlpha - dt * 2.8);
    if (shakeTimer > 0) {
      shakeTimer = Math.max(0, shakeTimer - dt);
    }

    // Update particles & floating texts in all non-paused states
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.gravity) p.vy += p.gravity * dt;
      p.rot += p.vRot * dt;
    }

    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
    }

    // Recover bird squash-and-stretch smoothly
    bird.scaleX += (1 - bird.scaleX) * Math.min(1, dt * 11);
    bird.scaleY += (1 - bird.scaleY) * Math.min(1, dt * 11);
    bird.flapPulse += dt * 12;
    bird.flapBoost = Math.max(0, bird.flapBoost - dt * 2.4);
    bird.swooshAlpha = Math.max(0, bird.swooshAlpha - dt * 3.8);

    // 3D wing-flap kinematics: brisk on tap/climb, gentle while hovering/gliding
    if (mode === "menu" || mode === "ready") {
      bird.wingPhase += dt * 7.2;
      const s = Math.sin(bird.wingPhase);
      bird.wingAngle = (s * 0.5 + 0.5) * -0.58 + 0.12; // swings smoothly from raised to lowered
      bird.wingScaleY = 0.82 + 0.18 * Math.cos(bird.wingPhase);
      bird.wingSkew = s * 0.1;

      const idleSpeed = 85;
      scrollX += idleSpeed * dt;
      bird.y = groundY * 0.44 + Math.sin(time * 2.8) * 14;
      bird.angle = Math.sin(time * 2.8 - 0.6) * 0.14;
      bird.x = mode === "menu"
        ? Math.round(viewW * (viewW < 700 ? 0.5 : 0.22))
        : Math.round(Math.max(82, Math.min(viewW * 0.28, 260)));

      trailAccum += dt;
      if (trailAccum > 0.085) {
        trailAccum = 0;
        spawnTrailParticle();
      }
      return;
    }

    if (mode !== "playing") {
      if (mode === "gameover" && bird.y < groundY - bird.size * 0.3) {
        bird.vy += 1200 * dt;
        bird.y = Math.min(groundY - bird.size * 0.3, bird.y + bird.vy * dt);
        bird.angle = Math.min(1.25, bird.angle + dt * 5);
        // Wings flutter loosely on tumble
        bird.wingPhase += dt * 10;
        bird.wingAngle = -0.35 + Math.sin(bird.wingPhase) * 0.22;
        bird.wingScaleY = 0.86;
        bird.wingSkew = 0.06;
      }
      return;
    }

    const diff = getDiffConfig();
    const speed = getCurrentSpeed();
    scrollX += speed * dt;

    // Physics
    bird.vy += diff.gravity * dt;
    bird.vy = Math.min(bird.vy, 760);
    bird.y += bird.vy * dt;

    // Dynamic wing motion tied to tap boost + vertical velocity
    const isClimbing = bird.vy < -40;
    const flapSpeed = bird.flapBoost > 0.15 ? 21 : isClimbing ? 13 : 6.2;
    bird.wingPhase += dt * flapSpeed;
    const wave = Math.sin(bird.wingPhase);
    const cosWave = Math.cos(bird.wingPhase);

    if (bird.flapBoost > 0.1) {
      // Strong, sweeping downstroke on tap with 3D foreshortening
      const power = 0.55 + bird.flapBoost * 0.45;
      const targetWingAngle = -0.95 * power + Math.max(0, wave) * 0.45 * power;
      bird.wingAngle += (targetWingAngle - bird.wingAngle) * Math.min(1, dt * 22);
      bird.wingScaleY = 0.52 + 0.48 * Math.abs(cosWave);
      bird.wingSkew = 0.18 * bird.flapBoost + wave * 0.08;
    } else if (isClimbing) {
      const targetWingAngle = -0.52 + wave * 0.42;
      bird.wingAngle += (targetWingAngle - bird.wingAngle) * Math.min(1, dt * 14);
      bird.wingScaleY = 0.72 + 0.28 * Math.abs(cosWave);
      bird.wingSkew = wave * 0.12;
    } else {
      // Glide posture with subtle aerodynamic flutter as the bird descends
      const glideAngle = 0.08 + wave * 0.14;
      bird.wingAngle += (glideAngle - bird.wingAngle) * Math.min(1, dt * 9);
      bird.wingScaleY = 0.9 + 0.1 * cosWave;
      bird.wingSkew = -0.04 + wave * 0.04;
    }

    // Velocity-based smooth pitch tilt
    const targetAngle = Math.max(-0.48, Math.min(1.12, bird.vy / 560));
    bird.angle += (targetAngle - bird.angle) * Math.min(1, dt * 12);

    // Trail particles
    trailAccum += dt;
    if (trailAccum > 0.048) {
      trailAccum = 0;
      spawnTrailParticle();
    }

    // Spawn pipes by distance spacing (keeps rhythm consistent as speed rises!)
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnPipe();
      spawnTimer = getCurrentSpacing() / speed;
    }

    // Move pipes & check scoring
    for (let i = pipes.length - 1; i >= 0; i--) {
      const p = pipes[i];
      p.x -= speed * dt;

      if (p.moving) {
        p.topHeight = Math.max(
          p.minTop,
          Math.min(p.maxTop, p.baseTop + Math.sin(time * p.moveSpeed + p.movePhase) * p.moveAmp)
        );
      }

      if (!p.passed && p.x + p.width < bird.x - bird.size * 0.1) {
        p.passed = true;
        handlePointEarned(1, bird.x, bird.y, false);
      }

      if (p.x + p.width < -40) {
        pipes.splice(i, 1);
      }
    }

    // Move & collect bonus star rings
    for (let i = rings.length - 1; i >= 0; i--) {
      const ring = rings[i];
      ring.x -= speed * dt;
      if (ring.pipeRef && ring.pipeRef.moving) {
        ring.y = ring.pipeRef.topHeight + ring.pipeRef.gap / 2;
      }

      if (!ring.collected) {
        const dx = bird.x - ring.x;
        const dy = bird.y - ring.y;
        const hitDist = ring.radius + bird.size * 0.36;
        if (dx * dx + dy * dy <= hitDist * hitDist) {
          ring.collected = true;
          handlePointEarned(2, ring.x, ring.y, true);
        }
      }

      if (ring.x < -50) {
        rings.splice(i, 1);
      }
    }

    checkCollisions();
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    const rawDt = (ts - lastTs) / 1000;
    lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    if (mode !== "paused") {
      update(dt);
    }

    const shakeX = shakeTimer > 0 ? (Math.random() - 0.5) * shakeMag * (shakeTimer / 0.34) * 2 : 0;
    const shakeY = shakeTimer > 0 ? (Math.random() - 0.5) * shakeMag * (shakeTimer / 0.34) * 2 : 0;

    const biomeName = window.FLAPZO_RENDERER.render(ctx, {
      w: viewW,
      h: viewH,
      groundY,
      time,
      scrollX,
      score,
      pipes,
      rings,
      birdCfg: getBirdById(selectedBirdId),
      bird,
      particles,
      floatingTexts,
      shakeX,
      shakeY,
      flashAlpha
    });

    if (biomeName !== currentBiomeName) {
      currentBiomeName = biomeName;
      callbacks.onBiomeChange(biomeName);
    }

    rafId = requestAnimationFrame(loop);
  }

  function resetRun() {
    score = 0;
    runBonus = 0;
    runNewRecord = false;
    newRecordTriggered = false;
    runUnlockedIds = [];
    pipes = [];
    rings = [];
    particles = [];
    floatingTexts = [];
    pipesSpawned = 0;
    spawnTimer = 0.7;
    bird.vy = 0;
    bird.angle = 0;
    bird.scaleX = 1;
    bird.scaleY = 1;
    bird.wingPhase = 0;
    bird.wingAngle = 0;
    bird.wingScaleY = 1;
    bird.wingSkew = 0;
    bird.flapBoost = 0;
    bird.swooshAlpha = 0;
    bird.x = Math.round(Math.max(82, Math.min(viewW * 0.28, 260)));
    bird.y = groundY * 0.44;
    shakeTimer = 0;
    flashAlpha = 0;
    callbacks.onScoreChange(0, highScore, false);
  }

  function startReady() {
    window.FLAPZO_AUDIO.unlock();
    resetRun();
    mode = "ready";
    callbacks.onStateChange(mode);
  }

  function goToMenu() {
    resetRun();
    mode = "menu";
    callbacks.onStateChange(mode);
  }

  function togglePause() {
    if (mode === "playing") {
      mode = "paused";
      callbacks.onStateChange(mode);
    } else if (mode === "paused") {
      mode = "playing";
      lastTs = 0;
      callbacks.onStateChange(mode);
    }
  }

  function setDifficulty(id) {
    if (!DIFFICULTIES[id]) return;
    difficultyId = id;
    window.FLAPZO_STORAGE.update({ difficulty: id });
  }

  function selectBird(id) {
    const b = getBirdById(id);
    if (highScore < b.unlockScore) return false;
    selectedBirdId = b.id;
    window.FLAPZO_STORAGE.update({ selectedBirdId: b.id });
    return true;
  }

  function setSoundEnabled(val) {
    soundEnabled = Boolean(val);
    window.FLAPZO_AUDIO.setEnabled(soundEnabled);
    window.FLAPZO_STORAGE.update({ soundEnabled });
  }

  function setHapticsEnabled(val) {
    hapticsEnabled = Boolean(val);
    window.FLAPZO_STORAGE.update({ hapticsEnabled });
  }

  function init(canvasEl, cbs, onAssetProgress) {
    canvas = canvasEl;
    ctx = canvas.getContext("2d", { alpha: false });
    if (cbs) callbacks = { ...callbacks, ...cbs };

    const st = window.FLAPZO_STORAGE.load();
    highScore = st.highScore || 0;
    difficultyId = st.difficulty || "classic";
    soundEnabled = st.soundEnabled !== false;
    hapticsEnabled = st.hapticsEnabled !== false;
    window.FLAPZO_AUDIO.setEnabled(soundEnabled);

    // Ensure selected bird is actually unlocked
    const candidate = getBirdById(st.selectedBirdId);
    selectedBirdId = highScore >= candidate.unlockScore ? candidate.id : "bird-01";

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("orientationchange", () => setTimeout(resize, 120));

    window.FLAPZO_RENDERER.preloadSprites(onAssetProgress);

    // Keyboard controls
    document.addEventListener("keydown", (e) => {
      if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
        if (mode === "ready" || mode === "playing") {
          e.preventDefault();
          flap();
        } else if (mode === "gameover") {
          e.preventDefault();
          startReady();
        }
      } else if (e.code === "KeyP" || e.code === "Escape") {
        if (mode === "playing" || mode === "paused") {
          e.preventDefault();
          togglePause();
        }
      } else if (e.code === "KeyR") {
        if (mode === "gameover" || mode === "playing" || mode === "paused") {
          e.preventDefault();
          startReady();
        }
      }
    });

    // Unified pointer control (mouse + touch + stylus) directly on canvas
    canvas.addEventListener("pointerdown", (e) => {
      if (mode === "ready" || mode === "playing") {
        e.preventDefault();
        flap();
      }
    });

    lastTs = 0;
    rafId = requestAnimationFrame(loop);
  }

  return {
    init,
    startReady,
    goToMenu,
    flap,
    togglePause,
    setDifficulty,
    selectBird,
    setSoundEnabled,
    setHapticsEnabled,
    getState: () => ({
      mode,
      score,
      highScore,
      difficultyId,
      selectedBirdId,
      soundEnabled,
      hapticsEnabled,
      biomeName: currentBiomeName
    })
  };
})();
