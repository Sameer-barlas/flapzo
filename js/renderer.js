/* High-DPI HTML5 Canvas Renderer: 5 smooth biomes, 3D pipes, birds, aurora, particles */
window.FLAPZO_RENDERER = (() => {
  const { BIOMES, BIRDS } = window.FLAPZO_CONFIG;

  const spriteCache = new Map();
  const rigCache = new Map();
  let loadedCount = 0;

  // Per-bird normalized wing shoulder pivot & polygon mask (0..1 sprite coords)
  // Carefully avoids each bird's crest, crown, head, and tail
  const DEFAULT_WING_RIG = {
    pivotX: 0.47,
    pivotY: 0.47,
    poly: [
      [0.0, 0.0],
      [0.49, 0.0],
      [0.51, 0.34],
      [0.48, 0.49],
      [0.37, 0.54],
      [0.18, 0.53],
      [0.0, 0.46]
    ]
  };

  const BIRD_WING_RIGS = {
    "bird-01": {
      pivotX: 0.47,
      pivotY: 0.46,
      poly: [[0, 0], [0.5, 0], [0.51, 0.34], [0.48, 0.49], [0.36, 0.52], [0.16, 0.49], [0, 0.45]]
    },
    "bird-02": {
      pivotX: 0.46,
      pivotY: 0.47,
      poly: [[0, 0], [0.49, 0], [0.5, 0.34], [0.47, 0.49], [0.36, 0.52], [0.14, 0.48], [0, 0.44]]
    },
    "bird-03": {
      pivotX: 0.45,
      pivotY: 0.48,
      poly: [[0, 0], [0.47, 0], [0.48, 0.32], [0.46, 0.5], [0.36, 0.58], [0.14, 0.54], [0, 0.48]]
    },
    "bird-04": {
      pivotX: 0.47,
      pivotY: 0.46,
      poly: [[0, 0], [0.5, 0], [0.5, 0.34], [0.48, 0.49], [0.38, 0.51], [0.16, 0.48], [0, 0.44]]
    },
    "bird-05": {
      pivotX: 0.47,
      pivotY: 0.48,
      poly: [[0, 0], [0.49, 0], [0.5, 0.35], [0.48, 0.51], [0.37, 0.55], [0.16, 0.51], [0, 0.46]]
    },
    "bird-06": {
      pivotX: 0.46,
      pivotY: 0.46,
      poly: [[0, 0], [0.49, 0], [0.49, 0.33], [0.47, 0.48], [0.36, 0.51], [0.14, 0.47], [0, 0.43]]
    },
    "bird-07": {
      pivotX: 0.47,
      pivotY: 0.47,
      poly: [[0, 0], [0.5, 0], [0.5, 0.33], [0.48, 0.49], [0.37, 0.54], [0.14, 0.5], [0, 0.46]]
    },
    "bird-08": {
      pivotX: 0.48,
      pivotY: 0.47,
      poly: [[0, 0], [0.5, 0], [0.5, 0.34], [0.48, 0.5], [0.38, 0.55], [0.14, 0.52], [0, 0.48]]
    },
    "bird-09": {
      pivotX: 0.47,
      pivotY: 0.51,
      poly: [[0, 0], [0.49, 0], [0.49, 0.38], [0.48, 0.54], [0.37, 0.6], [0.14, 0.57], [0, 0.52]]
    },
    "bird-10": {
      pivotX: 0.47,
      pivotY: 0.48,
      poly: [[0, 0], [0.51, 0], [0.51, 0.34], [0.48, 0.5], [0.37, 0.56], [0.14, 0.52], [0, 0.48]]
    }
  };

  function traceWingMask(c, w, h, rig) {
    const pts = rig.poly;
    c.beginPath();
    c.moveTo(pts[0][0] * w, pts[0][1] * h);
    for (let i = 1; i < pts.length; i++) {
      c.lineTo(pts[i][0] * w, pts[i][1] * h);
    }
    c.closePath();
  }

  function buildBirdRig(birdId, img) {
    if (!img || !img.complete || img.naturalWidth === 0) return null;
    try {
      const rig = BIRD_WING_RIGS[birdId] || DEFAULT_WING_RIG;
      const w = img.naturalWidth;
      const h = img.naturalHeight;

      // Body layer (whole bird with upper wing erased cleanly)
      const bodyCanvas = document.createElement("canvas");
      bodyCanvas.width = w;
      bodyCanvas.height = h;
      const bCtx = bodyCanvas.getContext("2d");
      bCtx.drawImage(img, 0, 0, w, h);
      bCtx.globalCompositeOperation = "destination-out";
      // Soft feather edge on the body cutout so shoulder stays smooth
      bCtx.filter = "blur(2.5px)";
      traceWingMask(bCtx, w, h, rig);
      bCtx.fill();
      bCtx.filter = "none";
      // Keep a tiny rounded shoulder anchor intact on the body
      bCtx.globalCompositeOperation = "source-over";
      bCtx.save();
      bCtx.beginPath();
      bCtx.ellipse(rig.pivotX * w + w * 0.025, rig.pivotY * h + h * 0.03, w * 0.085, h * 0.075, -0.35, 0, Math.PI * 2);
      bCtx.clip();
      bCtx.drawImage(img, 0, 0, w, h);
      bCtx.restore();

      // Wing layer (isolated upper-left wing with crisp feathered pivot base)
      const wingCanvas = document.createElement("canvas");
      wingCanvas.width = w;
      wingCanvas.height = h;
      const wCtx = wingCanvas.getContext("2d");
      wCtx.drawImage(img, 0, 0, w, h);
      wCtx.globalCompositeOperation = "destination-in";
      wCtx.filter = "blur(1.5px)";
      traceWingMask(wCtx, w, h, rig);
      wCtx.fill();
      wCtx.filter = "none";

      // Dimmed back-wing silhouette for true 3D depth during flapping
      const backWingCanvas = document.createElement("canvas");
      backWingCanvas.width = w;
      backWingCanvas.height = h;
      const bwCtx = backWingCanvas.getContext("2d");
      bwCtx.drawImage(wingCanvas, 0, 0);
      bwCtx.globalCompositeOperation = "source-atop";
      bwCtx.fillStyle = "rgba(15, 23, 42, 0.28)";
      bwCtx.fillRect(0, 0, w, h);

      const built = { bodyCanvas, wingCanvas, backWingCanvas, rig, w, h };
      rigCache.set(birdId, built);
      return built;
    } catch {
      return null;
    }
  }

  function preloadSprites(onProgress) {
    BIRDS.forEach((b) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        buildBirdRig(b.id, img);
        loadedCount++;
        if (onProgress) onProgress(loadedCount, BIRDS.length);
      };
      img.onerror = () => {
        loadedCount++;
        if (onProgress) onProgress(loadedCount, BIRDS.length);
      };
      img.src = b.sprite;
      spriteCache.set(b.id, img);
    });
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function lerpRGB(c1, c2, t) {
    const r = Math.round(lerp(c1[0], c2[0], t));
    const g = Math.round(lerp(c1[1], c2[1], t));
    const b = Math.round(lerp(c1[2], c2[2], t));
    return `rgb(${r},${g},${b})`;
  }

  function hexToRgba(hex, alpha) {
    const clean = hex.replace("#", "");
    const num = parseInt(clean, 16);
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return `rgba(${r},${g},${b},${alpha})`;
  }

  // Deterministic pseudo-random stars & clouds
  const stars = Array.from({ length: 75 }, (_, i) => ({
    x: ((i * 197.3) % 100) / 100,
    y: ((i * 83.7) % 62) / 100,
    r: 0.7 + ((i * 31) % 19) / 10,
    phase: i * 1.13,
    speed: 1.4 + (i % 5) * 0.45
  }));

  const clouds = Array.from({ length: 8 }, (_, i) => ({
    x: (i / 8) * 1.25,
    y: 0.09 + ((i * 17) % 34) / 100,
    scale: 0.65 + (i % 4) * 0.24,
    speed: 0.012 + (i % 3) * 0.009
  }));

  const skylineBuildings = Array.from({ length: 24 }, (_, i) => ({
    w: 32 + ((i * 19) % 38),
    h: 58 + ((i * 53) % 135),
    litSeed: (i * 37) % 100
  }));

  function getActiveBiomePair(score) {
    let idx = 0;
    for (let i = 0; i < BIOMES.length; i++) {
      if (score >= BIOMES[i].minScore) idx = i;
    }
    const curr = BIOMES[idx];
    const next = BIOMES[Math.min(BIOMES.length - 1, idx + 1)];
    if (curr === next) return { a: curr, b: curr, t: 0, primary: curr };
    const span = next.minScore - curr.minScore;
    const progress = Math.max(0, Math.min(1, (score - curr.minScore) / span));
    // Smooth cross-fade starts during the last 35% of the biome
    const t = progress > 0.65 ? (progress - 0.65) / 0.35 : 0;
    return { a: curr, b: next, t, primary: t > 0.5 ? next : curr };
  }

  function drawSkyAndAtmosphere(ctx, w, h, groundY, time, scrollX, biomePair) {
    const { a, b, t, primary } = biomePair;

    const grad = ctx.createLinearGradient(0, 0, 0, groundY);
    grad.addColorStop(0, lerpRGB(a.skyTop, b.skyTop, t));
    grad.addColorStop(0.55, lerpRGB(a.skyMid, b.skyMid, t));
    grad.addColorStop(1, lerpRGB(a.skyBot, b.skyBot, t));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, groundY);

    // Stars
    const starAlpha = lerp(a.starAlpha, b.starAlpha, t);
    if (starAlpha > 0.02) {
      ctx.save();
      for (const s of stars) {
        const twinkle = 0.45 + 0.55 * Math.sin(time * s.speed + s.phase);
        ctx.fillStyle = `rgba(255,255,255,${starAlpha * twinkle})`;
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * groundY, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Subtle shooting star
      const shootCycle = time % 7.5;
      if (shootCycle < 0.7 && starAlpha > 0.5) {
        const p = shootCycle / 0.7;
        const sx = w * (0.2 + p * 0.45);
        const sy = groundY * (0.08 + p * 0.22);
        const sg = ctx.createLinearGradient(sx, sy, sx - 65, sy - 26);
        sg.addColorStop(0, `rgba(255,255,255,${(1 - p) * 0.85 * starAlpha})`);
        sg.addColorStop(1, "rgba(255,255,255,0)");
        ctx.strokeStyle = sg;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - 65, sy - 26);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Animated Aurora ribbons
    const auroraAlpha = lerp(a.auroraAlpha, b.auroraAlpha, t);
    if (auroraAlpha > 0.03) {
      ctx.save();
      for (let band = 0; band < 2; band++) {
        const ag = ctx.createLinearGradient(0, groundY * 0.05, 0, groundY * 0.55);
        if (band === 0) {
          ag.addColorStop(0, `rgba(52,211,153,0)`);
          ag.addColorStop(0.5, `rgba(45,212,191,${0.26 * auroraAlpha})`);
          ag.addColorStop(1, `rgba(56,189,248,0)`);
        } else {
          ag.addColorStop(0, `rgba(192,132,252,0)`);
          ag.addColorStop(0.5, `rgba(192,132,252,${0.22 * auroraAlpha})`);
          ag.addColorStop(1, `rgba(45,212,191,0)`);
        }
        ctx.fillStyle = ag;
        ctx.beginPath();
        ctx.moveTo(0, groundY * 0.5);
        const step = 36;
        for (let x = 0; x <= w + step; x += step) {
          const wave = Math.sin(x * 0.006 + time * (0.65 + band * 0.3) + band * 2) * 34;
          const wave2 = Math.cos(x * 0.011 - time * 0.4) * 16;
          ctx.lineTo(x, groundY * (0.2 + band * 0.08) + wave + wave2);
        }
        ctx.lineTo(w, groundY * 0.55);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Celestial body (Sun, Sunset Sun, Moon, or Ringed Cosmic Planet)
    const cx = w * 0.78;
    const cy = primary.celestial === "sun-low" ? groundY * 0.62 : groundY * 0.2;
    const cr = Math.min(w, h) * 0.068;

    ctx.save();
    const glowGrad = ctx.createRadialGradient(cx, cy, cr * 0.4, cx, cy, cr * 3.1);
    glowGrad.addColorStop(0, hexToRgba(primary.celestialColor, 0.52));
    glowGrad.addColorStop(0.4, hexToRgba(primary.celestialColor, 0.16));
    glowGrad.addColorStop(1, hexToRgba(primary.celestialColor, 0));
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, cr * 3.1, 0, Math.PI * 2);
    ctx.fill();

    // Soft rotating sunbeams in sunlit biome
    if (primary.celestial === "sun" || primary.celestial === "sun-low") {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(time * 0.08);
      ctx.fillStyle = "rgba(255,248,200,0.08)";
      for (let i = 0; i < 8; i++) {
        ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-cr * 0.35, -cr * 3.2);
        ctx.lineTo(cr * 0.35, -cr * 3.2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Main disc
    const discGrad = ctx.createRadialGradient(cx - cr * 0.25, cy - cr * 0.25, cr * 0.1, cx, cy, cr);
    discGrad.addColorStop(0, "#ffffff");
    discGrad.addColorStop(1, primary.celestialColor);
    ctx.fillStyle = discGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, cr, 0, Math.PI * 2);
    ctx.fill();

    if (primary.celestial === "ringed-planet") {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.32);
      ctx.strokeStyle = "rgba(240,171,252,0.58)";
      ctx.lineWidth = cr * 0.19;
      ctx.beginPath();
      ctx.ellipse(0, 0, cr * 1.9, cr * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // Soft parallax clouds
    const cloudAlpha = lerp(a.cloudAlpha, b.cloudAlpha, t);
    if (cloudAlpha > 0.04) {
      ctx.save();
      ctx.globalAlpha = cloudAlpha;
      for (const c of clouds) {
        const px = ((c.x - time * c.speed) % 1.3 + 1.3) % 1.3 - 0.15;
        drawCloud(ctx, px * w, c.y * groundY, 44 * c.scale, primary.cloudColor);
      }
      ctx.restore();
    }

    // Far parallax hills
    drawHills(ctx, w, groundY, scrollX * 0.12, primary.farHill, 130, 0.0042, 42);

    // Optional glowing city skyline in Neon Twilight
    if (primary.cityMode) {
      drawSkyline(ctx, w, groundY, scrollX * 0.22);
    }

    // Mid parallax hills
    drawHills(ctx, w, groundY, scrollX * 0.28, primary.midHill, 72, 0.0068, 28);
  }

  function drawCloud(ctx, x, y, size, color) {
    // Soft underside shadow pass
    ctx.save();
    ctx.fillStyle = "rgba(18, 48, 86, 0.08)";
    ctx.beginPath();
    ctx.ellipse(x + size * 0.24, y + size * 0.26, size * 1.05, size * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();

    // Fluffy cloud body
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x - size * 0.48, y + size * 0.08, size * 0.34, 0, Math.PI * 2);
    ctx.arc(x - size * 0.06, y - size * 0.04, size * 0.48, 0, Math.PI * 2);
    ctx.arc(x + size * 0.44, y - size * 0.16, size * 0.46, 0, Math.PI * 2);
    ctx.arc(x + size * 0.88, y + size * 0.06, size * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x - size * 0.72, y + size * 0.06, size * 1.88, size * 0.36, size * 0.2);
    ctx.fill();
    ctx.restore();
  }

  function drawHills(ctx, w, groundY, offset, color, baseHeight, freq, amp) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    const step = 18;
    for (let x = 0; x <= w + step; x += step) {
      const y =
        groundY -
        baseHeight +
        Math.sin((x + offset) * freq) * amp +
        Math.cos((x + offset) * freq * 2.15) * (amp * 0.38);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, groundY);
    ctx.closePath();
    ctx.fill();
  }

  function drawSkyline(ctx, w, groundY, offset) {
    const totalW = skylineBuildings.reduce((acc, b) => acc + b.w + 8, 0);
    let x = -(offset % totalW) - totalW;
    ctx.save();
    while (x < w + totalW) {
      for (const b of skylineBuildings) {
        if (x + b.w >= -10 && x <= w + 10) {
          ctx.fillStyle = "#121738";
          ctx.fillRect(x, groundY - b.h, b.w, b.h);
          ctx.fillStyle = "rgba(56,189,248,0.22)";
          ctx.fillRect(x, groundY - b.h, b.w, 3);
          // Tiny lit windows
          ctx.fillStyle = "rgba(253,224,71,0.52)";
          for (let wy = groundY - b.h + 14; wy < groundY - 22; wy += 16) {
            for (let wx = x + 6; wx < x + b.w - 8; wx += 11) {
              if (((wx * 13 + wy * 7 + b.litSeed) % 11) > 6) {
                ctx.fillRect(wx, wy, 4, 6);
              }
            }
          }
        }
        x += b.w + 8;
      }
    }
    ctx.restore();
  }

  function drawPipe3D(ctx, pipe, groundY, biome, time) {
    const { x, width, topHeight, gap, moving, movePhase } = pipe;
    const bottomY = topHeight + gap;
    const bottomHeight = Math.max(0, groundY - bottomY);
    const capH = 28;
    const capOverhang = 7;

    // Cylindrical 3D shading gradient
    const makeBodyGrad = (px, pw) => {
      const g = ctx.createLinearGradient(px, 0, px + pw, 0);
      g.addColorStop(0, biome.pipeLeft);
      g.addColorStop(0.28, biome.pipeMid);
      g.addColorStop(0.42, biome.pipeTrim);
      g.addColorStop(0.62, biome.pipeMid);
      g.addColorStop(1, biome.pipeRight);
      return g;
    };

    const drawSegment = (px, py, pw, ph, isCap) => {
      if (ph <= 0) return;
      ctx.fillStyle = makeBodyGrad(px, pw);
      if (isCap) {
        ctx.beginPath();
        ctx.roundRect(px, py, pw, ph, 7);
        ctx.fill();
        ctx.strokeStyle = "rgba(0,0,0,0.34)";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Top gloss rim highlight
        ctx.fillStyle = "rgba(255,255,255,0.28)";
        ctx.fillRect(px + 6, py + 3, pw - 12, 4);
      } else {
        ctx.fillRect(px, py, pw, ph);
        ctx.strokeStyle = "rgba(0,0,0,0.28)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px, py + ph);
        ctx.moveTo(px + pw, py);
        ctx.lineTo(px + pw, py + ph);
        ctx.stroke();
      }
    };

    ctx.save();
    // Subtle soft ground-direction drop shadow
    ctx.fillStyle = "rgba(0,0,0,0.16)";
    ctx.fillRect(x + 8, 0, width, Math.max(0, topHeight - capH));
    ctx.fillRect(x + 8, bottomY + capH, width, Math.max(0, bottomHeight - capH));

    // Top pipe body + cap
    drawSegment(x, 0, width, Math.max(0, topHeight - capH), false);
    // Cast shadow just above cap lip
    ctx.fillStyle = "rgba(0,0,0,0.2)";
    ctx.fillRect(x, Math.max(0, topHeight - capH - 6), width, 6);
    drawSegment(x - capOverhang, topHeight - capH, width + capOverhang * 2, capH, true);

    // Bottom pipe body + cap
    drawSegment(x, bottomY + capH, width, Math.max(0, bottomHeight - capH), false);
    // Cast shadow just below cap lip
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fillRect(x, bottomY + capH, width, 7);
    drawSegment(x - capOverhang, bottomY, width + capOverhang * 2, capH, true);

    // Moving pipe visual indicator shimmer
    if (moving) {
      const pulse = 0.45 + 0.55 * Math.sin(time * 6 + movePhase);
      ctx.fillStyle = `rgba(255,255,255,${pulse * 0.65})`;
      const midX = x + width / 2;
      // Subtle chevron on bottom cap
      ctx.beginPath();
      ctx.moveTo(midX - 6, bottomY + 14);
      ctx.lineTo(midX, bottomY + 8);
      ctx.lineTo(midX + 6, bottomY + 14);
      ctx.strokeStyle = `rgba(255,255,255,${pulse * 0.85})`;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawBonusRing(ctx, ring, time) {
    if (ring.collected) return;
    const pulse = Math.sin(time * 5 + ring.phase);
    const spinWidth = Math.max(0.28, Math.abs(Math.cos(time * 3.1 + ring.phase)));
    const r = ring.radius;

    ctx.save();
    ctx.translate(ring.x, ring.y + pulse * 4);

    // Halo glow
    const gg = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.9);
    gg.addColorStop(0, "rgba(253,224,71,0.55)");
    gg.addColorStop(1, "rgba(253,224,71,0)");
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2);
    ctx.fill();

    // 3D spinning gold star ring
    ctx.scale(spinWidth, 1);
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "#fef9c3";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r - 2.5, -Math.PI * 0.7, -Math.PI * 0.15);
    ctx.stroke();

    // Center diamond star
    ctx.fillStyle = "#fef08a";
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.45);
    ctx.lineTo(r * 0.35, 0);
    ctx.lineTo(0, r * 0.45);
    ctx.lineTo(-r * 0.35, 0);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawGround(ctx, w, h, groundY, scrollX, biome) {
    const gh = h - groundY;
    // Main dirt/stone body
    const bodyGrad = ctx.createLinearGradient(0, groundY, 0, h);
    bodyGrad.addColorStop(0, biome.groundSide);
    bodyGrad.addColorStop(1, biome.groundDark);
    ctx.fillStyle = bodyGrad;
    ctx.fillRect(0, groundY, w, gh);

    // Subtle diagonal scrolling stripes for crisp speed perception
    const stripeW = 34;
    const off = scrollX % (stripeW * 2);
    ctx.fillStyle = "rgba(0,0,0,0.08)";
    for (let x = -off - stripeW * 2; x < w + stripeW * 2; x += stripeW * 2) {
      ctx.beginPath();
      ctx.moveTo(x, groundY + 18);
      ctx.lineTo(x + stripeW, groundY + 18);
      ctx.lineTo(x + stripeW - 18, h);
      ctx.lineTo(x - 18, h);
      ctx.closePath();
      ctx.fill();
    }

    // Top 3D grass/turf/crystal strip
    ctx.fillStyle = biome.groundTop;
    ctx.fillRect(0, groundY, w, 18);
    ctx.fillStyle = "rgba(255,255,255,0.28)";
    ctx.fillRect(0, groundY, w, 4);
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fillRect(0, groundY + 16, w, 3);

    // Scrolling chevron accents on turf edge
    const tickStep = 40;
    const tickOff = scrollX % tickStep;
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    for (let x = -tickOff - tickStep; x < w + tickStep; x += tickStep) {
      ctx.fillRect(x, groundY + 6, 16, 6);
    }
  }

  function drawBird(ctx, birdCfg, birdState, time) {
    const {
      x,
      y,
      size,
      angle,
      scaleX,
      scaleY,
      flapPulse,
      wingAngle = 0,
      wingScaleY = 1,
      wingSkew = 0,
      swooshAlpha = 0
    } = birdState;
    const img = spriteCache.get(birdCfg.id);
    const rigData = rigCache.get(birdCfg.id) || (img && img.complete && img.naturalWidth > 0 ? buildBirdRig(birdCfg.id, img) : null);

    ctx.save();
    ctx.translate(x, y);

    // Soft glowing tier aura behind bird
    const auraRadius = size * (birdCfg.halo ? 1.1 : 0.82);
    const ag = ctx.createRadialGradient(0, 0, size * 0.12, 0, 0, auraRadius);
    ag.addColorStop(0, birdCfg.glow);
    ag.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.arc(0, 0, auraRadius, 0, Math.PI * 2);
    ctx.fill();

    // Mythic Osairam rotating halo rays
    if (birdCfg.halo) {
      ctx.save();
      ctx.rotate(time * 0.9);
      ctx.strokeStyle = "rgba(254,240,138,0.65)";
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 10; i++) {
        ctx.rotate((Math.PI * 2) / 10);
        ctx.beginPath();
        ctx.moveTo(size * 0.56, 0);
        ctx.lineTo(size * 0.78, 0);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Dynamic 3D pitch/roll + flap squash-and-stretch
    ctx.rotate(angle);
    const bobStretch = 1 + Math.sin(flapPulse) * 0.05;
    const bodyBank = 1 + Math.abs(wingAngle) * 0.05;
    ctx.scale((scaleX / bobStretch) * bodyBank, scaleY * bobStretch);

    const drawSize = size * 1.24;
    const halfDraw = drawSize * 0.5;

    // Tactile wing-swoosh motion arc behind bird on tap
    if (swooshAlpha > 0.04) {
      ctx.save();
      ctx.globalAlpha = swooshAlpha * 0.72;
      ctx.strokeStyle = birdCfg.trailColors[0] || "#ffffff";
      ctx.lineWidth = Math.max(2, size * 0.055);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(-size * 0.14, -size * 0.08, size * 0.56, Math.PI * 0.95, Math.PI * 1.48);
      ctx.stroke();
      ctx.restore();
    }

    if (rigData) {
      const { bodyCanvas, wingCanvas, backWingCanvas, rig } = rigData;
      const px = -halfDraw + rig.pivotX * drawSize;
      const py = -halfDraw + rig.pivotY * drawSize;

      // 1) Back wing (offset behind body, slightly out of phase for 3D depth)
      ctx.save();
      ctx.translate(px + size * 0.075, py - size * 0.045);
      ctx.rotate(wingAngle * 0.9 - 0.12);
      ctx.transform(1, 0, wingSkew * 0.7, Math.max(0.45, wingScaleY * 0.94), 0, 0);
      ctx.drawImage(backWingCanvas, -rig.pivotX * drawSize, -rig.pivotY * drawSize, drawSize, drawSize);
      ctx.restore();

      // 2) Bird body with crisp drop shadow
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.3)";
      ctx.shadowBlur = 9;
      ctx.shadowOffsetY = 5;
      ctx.drawImage(bodyCanvas, -halfDraw, -halfDraw, drawSize, drawSize);
      ctx.restore();

      // 3) Front wing with full 3D downstroke rotation, foreshortening & skew
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(wingAngle);
      ctx.transform(1, 0, wingSkew, Math.max(0.42, wingScaleY), 0, 0);
      ctx.shadowColor = "rgba(0,0,0,0.18)";
      ctx.shadowBlur = 5;
      ctx.shadowOffsetY = 2;
      ctx.drawImage(wingCanvas, -rig.pivotX * drawSize, -rig.pivotY * drawSize, drawSize, drawSize);
      ctx.restore();
    } else if (img && img.complete && img.naturalWidth > 0) {
      ctx.shadowColor = "rgba(0,0,0,0.32)";
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 5;
      ctx.drawImage(img, -halfDraw, -halfDraw, drawSize, drawSize);
    } else {
      // Crisp instant procedural fallback while sprite decodes
      ctx.fillStyle = birdCfg.fallbackColor;
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(size * 0.14, -size * 0.1, size * 0.13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#111827";
      ctx.beginPath();
      ctx.arc(size * 0.18, -size * 0.1, size * 0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f97316";
      ctx.beginPath();
      ctx.moveTo(size * 0.34, -size * 0.02);
      ctx.lineTo(size * 0.58, size * 0.08);
      ctx.lineTo(size * 0.34, size * 0.18);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  function drawParticles(ctx, particles) {
    ctx.save();
    for (const p of particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;

      if (p.shape === "ring") {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.5, 4 * alpha);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 + (1 - alpha) * 2.2), 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.shape === "star") {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          ctx.lineTo(0, -p.size);
          ctx.lineTo(p.size * 0.35, -p.size * 0.35);
          ctx.rotate(Math.PI / 2);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (p.shape === "confetti") {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size);
        ctx.restore();
      } else if (p.shape === "leaf") {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.25, p.size * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (p.shrink ? alpha : 1), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawFloatingTexts(ctx, floatingTexts) {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const ft of floatingTexts) {
      const progress = 1 - ft.life / ft.maxLife;
      const alpha = Math.max(0, ft.life / ft.maxLife);
      const scale = progress < 0.2 ? 0.7 + progress * 2.5 : 1.15 - (progress - 0.2) * 0.25;
      ctx.save();
      ctx.translate(ft.x, ft.y);
      ctx.scale(scale, scale);
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${ft.size}px "Segoe UI", system-ui, -apple-system, sans-serif`;
      ctx.lineWidth = 5;
      ctx.strokeStyle = "rgba(15, 23, 42, 0.78)";
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  function render(ctx, state) {
    const { w, h, groundY, time, scrollX, score, pipes, rings, birdCfg, bird, particles, floatingTexts, shakeX, shakeY, flashAlpha } = state;
    const biomePair = getActiveBiomePair(score);

    ctx.save();
    if (shakeX || shakeY) {
      ctx.translate(shakeX, shakeY);
    }

    drawSkyAndAtmosphere(ctx, w, h, groundY, time, scrollX, biomePair);

    for (const pipe of pipes) {
      drawPipe3D(ctx, pipe, groundY, biomePair.primary, time);
    }
    for (const ring of rings) {
      drawBonusRing(ctx, ring, time);
    }

    drawParticles(ctx, particles);
    drawBird(ctx, birdCfg, bird, time);
    drawGround(ctx, w, h, groundY, scrollX, biomePair.primary);
    drawFloatingTexts(ctx, floatingTexts);

    // Impact white flash
    if (flashAlpha > 0.01) {
      ctx.fillStyle = `rgba(255,255,255,${flashAlpha})`;
      ctx.fillRect(-20, -20, w + 40, h + 40);
    }

    ctx.restore();
    return biomePair.primary.name;
  }

  return {
    preloadSprites,
    render
  };
})();
