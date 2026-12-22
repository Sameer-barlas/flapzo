# Flapzo — Flappy Bird Evolution

A fast, mobile-ready, 3D-styled redesign of **myflappybird** — zero frameworks, zero build step, instant offline PWA play.

**Live Game (Vercel):** https://flapzo.vercel.app/  
**Live Game (GitHub Pages):** https://sameer-barlas.github.io/myflappybird/

## Highlights
- **5 Dynamic Parallax Biomes**: Smoothly transitions from *Sunlit Meadow* → *Sunset Coast* → *Neon Twilight* → *Aurora Frost* → *Cosmic Nebula* as your score rises.
- **10 Level-Wise Unlockable 3D Birds**: Custom mascot sprites optimized to **124 KB total** in transparent WebP format, complete with unique trail effects and an interactive Bird Aviary.
- **3D Visuals & Juice**: Cylindrical 3D-shaded pipes, velocity pitch tilt, squash-and-stretch flaps, glowing auras, spinning golden star rings, screen shake, confetti bursts, and 3D glassmorphic tilt cards.
- **Progressive Difficulty**: Choose **Easy**, **Classic**, or **Pro** — starts friendly and smoothly ramps up speed, gap tension, and moving pipes the deeper you fly.
- **Mobile & Tablet Installable App (PWA)**: Responsive `100dvh` safe-area layout, offline Service Worker caching, and an automatic install-app popup on mobile/tablet (Android one-tap install + iOS Safari guide).
- **Procedural Web Audio SFX**: Zero external audio downloads for near-instant loading, with sound and mobile vibration toggles.

## Bird Unlock Roster
| Level | Bird | Unlock Best Score | Rarity |
|---:|---|---:|---|
| 1 | Sunny Pip | 0 (Starter) | Common |
| 2 | Azure Dart | 5 | Common |
| 3 | Emerald Crest | 12 | Uncommon |
| 4 | Coral Spark | 20 | Uncommon |
| 5 | Amethyst Wing | 30 | Rare |
| 6 | Frost Owl | 45 | Rare |
| 7 | Magma Phoenix | 65 | Epic |
| 8 | Volt Falcon | 90 | Epic |
| 9 | Astral Swan | 120 | Legendary |
| 10 | Solar Sovereign | 160 | Mythic |

## Controls
- **Desktop**: `Space`, `↑`, `W`, or Left-Click anywhere on the canvas (`P`/`Esc` to pause, `R` to restart)
- **Mobile / Tablet**: Tap anywhere on the screen

## Run Locally
```bash
python -m http.server 8080
```
Then open `http://localhost:8080` in your browser.
