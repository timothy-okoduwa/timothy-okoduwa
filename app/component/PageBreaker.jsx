/** @format */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const BEST_STORAGE_KEY = "page-breaker-best";
const HUD_HEIGHT = 48;
const BOTTOM_BAR_HEIGHT = 36;

const POWERUPS = [
  { key: "M", label: "Multiball", color: "#91a9ee" },
  { key: "W", label: "Wide paddle", color: "#b69bd4" },
  { key: "S", label: "Slow motion", color: "#d6b06c" },
  { key: "F", label: "Fireball", color: "#edaa72" },
];

function padScore(val) {
  return String(Math.max(0, Math.floor(val))).padStart(4, "0");
}

function captureWordBricks() {
  const main = document.querySelector("main") || document.body;
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue || !node.nodeValue.trim()) {
        return NodeFilter.FILTER_REJECT;
      }
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      const style = window.getComputedStyle(parent);
      if (
        style.display === "none" ||
        style.visibility === "hidden" ||
        parseFloat(style.opacity) === 0
      ) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  const bricks = [];
  const maxBottom = window.innerHeight - BOTTOM_BAR_HEIGHT - 84;
  const minTop = HUD_HEIGHT + 8;

  let textNode;
  while ((textNode = walker.nextNode())) {
    const parent = textNode.parentElement;
    const style = window.getComputedStyle(parent);
    const fontSize = parseFloat(style.fontSize) || 16;
    const fontWeight = style.fontWeight || "400";
    const fontFamily =
      style.fontFamily || "ui-sans-serif, system-ui, sans-serif";
    const color = style.color || "#edece6";
    const text = textNode.nodeValue;
    const wordRegex = /\S+/g;
    let match;

    while ((match = wordRegex.exec(text))) {
      const range = document.createRange();
      range.setStart(textNode, match.index);
      range.setEnd(textNode, match.index + match[0].length);
      const rects = range.getClientRects();

      for (const rect of rects) {
        if (rect.width < 2 || rect.height < 2) continue;
        if (rect.top < minTop || rect.bottom > maxBottom) continue;

        bricks.push({
          x: rect.left,
          y: rect.top - HUD_HEIGHT,
          w: rect.width,
          h: rect.height,
          word: match[0],
          fontSize,
          fontWeight,
          fontFamily,
          color,
          alive: true,
        });
        break;
      }
    }
  }

  // Fallback bricks if user triggered while scrolled past content
  if (bricks.length === 0) {
    const stageW = window.innerWidth;
    const cols = Math.min(8, Math.max(4, Math.floor((stageW - 64) / 88)));
    const brickW = Math.min(84, (stageW - 64 - (cols - 1) * 10) / cols);
    const startX = (stageW - (cols * brickW + (cols - 1) * 10)) / 2;
    const words = [
      "TIMOTHY",
      "OKODUWA",
      "CODE",
      "BUILD",
      "DESIGN",
      "SHIP",
      "INKCLASH",
      "FREEDOM",
      "CLOAK",
      "CANVOO",
      "VAULTENV",
      "POWFU",
      "CRAFT",
      "FIX",
      "WEB",
      "MACOS",
    ];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < cols; c++) {
        bricks.push({
          x: startX + c * (brickW + 10),
          y: 48 + r * 36,
          w: brickW,
          h: 22,
          word: words[(r * cols + c) % words.length],
          fontSize: 13,
          fontWeight: "600",
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          color: "#edece6",
          alive: true,
        });
      }
    }
  }

  return bricks;
}

function createSoundEngine() {
  let ctx = null;

  const ensureCtx = () => {
    if (typeof window === "undefined") return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  };

  const tone = (freq, dur, type = "sine", gainVal = 0.06, endFreq = null) => {
    const audio = ensureCtx();
    if (!audio) return;
    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
    }
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + dur);
  };

  return {
    unlock: ensureCtx,
    paddle: () => tone(330, 0.07, "triangle", 0.06, 440),
    wall: () => tone(240, 0.05, "sine", 0.035),
    brick: (combo = 1) =>
      tone(Math.min(920, 420 + combo * 28), 0.08, "triangle", 0.055),
    powerup: () => {
      tone(523.25, 0.08, "sine", 0.06);
      setTimeout(() => tone(659.25, 0.1, "sine", 0.06), 60);
    },
    loseLife: () => tone(220, 0.24, "sawtooth", 0.05, 95),
    win: () => {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        setTimeout(() => tone(f, 0.14, "triangle", 0.06), idx * 75);
      });
    },
  };
}

export default function PageBreaker() {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState("intro"); // 'intro' | 'playing' | 'paused' | 'gameover' | 'won'
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [lives, setLives] = useState(3);
  const [clearedCount, setClearedCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [muted, setMuted] = useState(false);

  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const soundRef = useRef(null);
  const mutedRef = useRef(false);
  const phaseRef = useRef("intro");
  const gameRef = useRef(null);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    try {
      const saved = parseInt(localStorage.getItem(BEST_STORAGE_KEY) || "0", 10);
      if (Number.isFinite(saved) && saved > 0) setBest(saved);
    } catch {}
  }, []);

  const updateBest = useCallback((nextScore) => {
    setBest((prev) => {
      const updated = Math.max(prev, nextScore);
      if (updated > prev) {
        try {
          localStorage.setItem(BEST_STORAGE_KEY, String(updated));
        } catch {}
      }
      return updated;
    });
  }, []);

  const initGame = useCallback((capturedBricks) => {
    const stage = stageRef.current;
    const width = stage ? stage.clientWidth : window.innerWidth;
    const height = stage
      ? stage.clientHeight
      : window.innerHeight - HUD_HEIGHT - BOTTOM_BAR_HEIGHT;

    const basePaddleW = Math.min(126, Math.max(84, width * 0.16));
    const paddleY = height - 28;

    gameRef.current = {
      width,
      height,
      bricks: capturedBricks.map((b) => ({ ...b, alive: true })),
      paddle: {
        x: (width - basePaddleW) / 2,
        y: paddleY,
        w: basePaddleW,
        baseW: basePaddleW,
        h: 10,
      },
      balls: [
        {
          x: width / 2,
          y: paddleY - 9,
          vx: 220,
          vy: -320,
          r: 6,
          stuck: true,
        },
      ],
      particles: [],
      drops: [],
      keys: { left: false, right: false },
      timers: { wide: 0, slow: 0, fireball: 0 },
      score: 0,
      lives: 3,
      combo: 0,
      cleared: 0,
      total: capturedBricks.length,
    };

    setScore(0);
    setLives(3);
    setClearedCount(0);
    setTotalCount(capturedBricks.length);
  }, []);

  const launchGameOverlay = useCallback(() => {
    if (open) return;
    const bricks = captureWordBricks();
    soundRef.current = soundRef.current || createSoundEngine();
    setOpen(true);
    setPhase("intro");
    requestAnimationFrame(() => {
      initGame(bricks);
    });
  }, [initGame, open]);

  const closeGameOverlay = useCallback(() => {
    setOpen(false);
    setPhase("intro");
    gameRef.current = null;
  }, []);

  const startPlaying = useCallback(() => {
    soundRef.current?.unlock();
    const g = gameRef.current;
    if (g) {
      g.balls.forEach((b) => {
        if (b.stuck) {
          b.stuck = false;
          const angle = (Math.random() - 0.5) * 0.7;
          const speed = 390;
          b.vx = Math.sin(angle) * speed;
          b.vy = -Math.cos(angle) * speed;
        }
      });
    }
    setPhase("playing");
  }, []);

  const restartGame = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    initGame(g.bricks);
    setPhase("playing");
    requestAnimationFrame(() => {
      const ng = gameRef.current;
      if (ng && ng.balls[0]) {
        ng.balls[0].stuck = false;
        ng.balls[0].vx = 180;
        ng.balls[0].vy = -360;
      }
    });
  }, [initGame]);

  // ── 4 Global Activation Triggers ──
  useEffect(() => {
    let lastTwoTime = 0;
    let marginClicks = 0;
    let marginTimer = null;
    let longPressTimer = null;

    const isEditableTarget = (el) => {
      if (!el) return false;
      const tag = el.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || el.isContentEditable;
    };

    const onKeyDown = (e) => {
      if (open) return;
      if (isEditableTarget(e.target)) return;
      if (e.key === "2" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const now = Date.now();
        if (now - lastTwoTime <= 1200) {
          lastTwoTime = 0;
          launchGameOverlay();
        } else {
          lastTwoTime = now;
        }
      }
    };

    const onDblClick = (e) => {
      if (open) return;
      if (e.target.closest("[data-breaker-trigger='true']")) {
        e.preventDefault();
        launchGameOverlay();
      }
    };

    const onPointerDown = (e) => {
      if (open) return;
      if (e.target.closest("[data-breaker-trigger='true']")) {
        clearTimeout(longPressTimer);
        longPressTimer = setTimeout(() => {
          launchGameOverlay();
        }, 1800);
      }

      const shell = document.querySelector(".site-shell");
      if (shell && !shell.contains(e.target)) {
        marginClicks += 1;
        clearTimeout(marginTimer);
        if (marginClicks >= 22) {
          marginClicks = 0;
          launchGameOverlay();
        } else {
          marginTimer = setTimeout(() => {
            marginClicks = 0;
          }, 3000);
        }
      }
    };

    const cancelLongPress = () => {
      clearTimeout(longPressTimer);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("dblclick", onDblClick);
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointerup", cancelLongPress);
    window.addEventListener("pointercancel", cancelLongPress);

    return () => {
      clearTimeout(marginTimer);
      clearTimeout(longPressTimer);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("dblclick", onDblClick);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", cancelLongPress);
      window.removeEventListener("pointercancel", cancelLongPress);
    };
  }, [launchGameOverlay, open]);

  // ── Lock body scroll while overlay is open ──
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  // ── In-game Keyboard Controls ──
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e) => {
      const g = gameRef.current;
      if (e.key === "Escape") {
        e.preventDefault();
        closeGameOverlay();
        return;
      }
      if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        setMuted((m) => !m);
        return;
      }
      if (e.key === "p" || e.key === "P") {
        e.preventDefault();
        if (phaseRef.current === "playing") setPhase("paused");
        else if (phaseRef.current === "paused") setPhase("playing");
        return;
      }
      if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        if (phaseRef.current === "intro") {
          startPlaying();
        } else if (phaseRef.current === "gameover" || phaseRef.current === "won") {
          restartGame();
        } else if (phaseRef.current === "playing" && g) {
          g.balls.forEach((b) => {
            if (b.stuck) {
              b.stuck = false;
              b.vx = 180;
              b.vy = -360;
            }
          });
        }
        return;
      }

      if (!g) return;
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
        g.keys.left = true;
      }
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
        g.keys.right = true;
      }
    };

    const onKeyUp = (e) => {
      const g = gameRef.current;
      if (!g) return;
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
        g.keys.left = false;
      }
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
        g.keys.right = false;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [closeGameOverlay, open, restartGame, startPlaying]);

  // ── Main Canvas Game Loop ──
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

    const ctx = canvas.getContext("2d");
    let rafId;
    let lastTime = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (gameRef.current) {
        gameRef.current.width = w;
        gameRef.current.height = h;
        gameRef.current.paddle.y = h - 28;
        gameRef.current.paddle.x = Math.min(
          w - gameRef.current.paddle.w,
          Math.max(0, gameRef.current.paddle.x),
        );
      }
    };

    resize();
    window.addEventListener("resize", resize);

    const playSfx = (fn, ...args) => {
      if (!mutedRef.current && soundRef.current) {
        soundRef.current[fn](...args);
      }
    };

    const spawnParticles = (brick) => {
      const g = gameRef.current;
      if (!g) return;
      for (let i = 0; i < 8; i++) {
        g.particles.push({
          x: brick.x + brick.w / 2,
          y: brick.y + brick.h / 2,
          vx: (Math.random() - 0.5) * 180,
          vy: (Math.random() - 0.5) * 180,
          life: 0.45 + Math.random() * 0.25,
          maxLife: 0.7,
          color: Math.random() > 0.4 ? "#b794f4" : "#edece6",
          size: 2 + Math.random() * 2,
        });
      }
    };

    const maybeDropPowerup = (brick) => {
      const g = gameRef.current;
      if (!g || Math.random() > 0.18) return;
      const pick = POWERUPS[Math.floor(Math.random() * POWERUPS.length)];
      g.drops.push({
        x: brick.x + brick.w / 2,
        y: brick.y + brick.h / 2,
        vy: 145,
        key: pick.key,
        color: pick.color,
        r: 10,
      });
    };

    const applyPowerup = (key) => {
      const g = gameRef.current;
      if (!g) return;
      playSfx("powerup");
      if (key === "M") {
        const refBall = g.balls[0];
        if (refBall && g.balls.length < 6) {
          g.balls.push(
            {
              ...refBall,
              vx: refBall.vx * 0.8 + 110,
              vy: -Math.abs(refBall.vy),
              stuck: false,
            },
            {
              ...refBall,
              vx: refBall.vx * 0.8 - 110,
              vy: -Math.abs(refBall.vy),
              stuck: false,
            },
          );
        }
      } else if (key === "W") {
        g.timers.wide = 10;
        g.paddle.w = Math.min(g.width * 0.36, g.paddle.baseW * 1.6);
      } else if (key === "S") {
        g.timers.slow = 8;
      } else if (key === "F") {
        g.timers.fireball = 7;
      }
    };

    const step = (now) => {
      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;
      const g = gameRef.current;

      if (g) {
        if (phaseRef.current === "playing") {
          // Timers
          if (g.timers.wide > 0) {
            g.timers.wide -= dt;
            if (g.timers.wide <= 0) {
              g.paddle.w = g.paddle.baseW;
            }
          }
          if (g.timers.slow > 0) g.timers.slow -= dt;
          if (g.timers.fireball > 0) g.timers.fireball -= dt;

          // Paddle keyboard movement
          const paddleSpeed = 540;
          if (g.keys.left) g.paddle.x -= paddleSpeed * dt;
          if (g.keys.right) g.paddle.x += paddleSpeed * dt;
          g.paddle.x = Math.max(
            6,
            Math.min(g.width - g.paddle.w - 6, g.paddle.x),
          );

          const speedScale = g.timers.slow > 0 ? 0.65 : 1;

          // Update balls
          for (let i = g.balls.length - 1; i >= 0; i--) {
            const b = g.balls[i];
            if (b.stuck) {
              b.x = g.paddle.x + g.paddle.w / 2;
              b.y = g.paddle.y - b.r - 2;
              continue;
            }

            b.x += b.vx * speedScale * dt;
            b.y += b.vy * speedScale * dt;

            if (b.x - b.r <= 0) {
              b.x = b.r;
              b.vx = Math.abs(b.vx);
              playSfx("wall");
            } else if (b.x + b.r >= g.width) {
              b.x = g.width - b.r;
              b.vx = -Math.abs(b.vx);
              playSfx("wall");
            }

            if (b.y - b.r <= 0) {
              b.y = b.r;
              b.vy = Math.abs(b.vy);
              playSfx("wall");
            }

            // Paddle collision
            if (
              b.vy > 0 &&
              b.x + b.r >= g.paddle.x &&
              b.x - b.r <= g.paddle.x + g.paddle.w &&
              b.y + b.r >= g.paddle.y &&
              b.y - b.r <= g.paddle.y + g.paddle.h
            ) {
              const hitPos =
                (b.x - (g.paddle.x + g.paddle.w / 2)) / (g.paddle.w / 2);
              const clampedHit = Math.max(-0.92, Math.min(0.92, hitPos));
              const speed = Math.min(540, Math.hypot(b.vx, b.vy) * 1.015);
              const angle = clampedHit * (Math.PI / 3);
              b.vx = Math.sin(angle) * speed;
              b.vy = -Math.cos(angle) * speed;
              b.y = g.paddle.y - b.r - 1;
              g.combo = 0;
              playSfx("paddle");
            }

            // Brick collisions
            for (const brick of g.bricks) {
              if (!brick.alive) continue;
              const closestX = Math.max(
                brick.x,
                Math.min(b.x, brick.x + brick.w),
              );
              const closestY = Math.max(
                brick.y,
                Math.min(b.y, brick.y + brick.h),
              );
              const dx = b.x - closestX;
              const dy = b.y - closestY;

              if (dx * dx + dy * dy <= b.r * b.r) {
                brick.alive = false;
                g.cleared += 1;
                g.combo += 1;
                g.score += 10 * g.combo;
                setScore(g.score);
                setClearedCount(g.cleared);
                updateBest(g.score);
                playSfx("brick", g.combo);
                spawnParticles(brick);
                maybeDropPowerup(brick);

                if (g.timers.fireball <= 0) {
                  const overlapLeft = b.x + b.r - brick.x;
                  const overlapRight = brick.x + brick.w - (b.x - b.r);
                  const overlapTop = b.y + b.r - brick.y;
                  const overlapBottom = brick.y + brick.h - (b.y - b.r);
                  const minX = Math.min(overlapLeft, overlapRight);
                  const minY = Math.min(overlapTop, overlapBottom);
                  if (minX < minY) b.vx = -b.vx;
                  else b.vy = -b.vy;
                }
                break;
              }
            }

            // Bottom out
            if (b.y - b.r > g.height) {
              g.balls.splice(i, 1);
            }
          }

          // Check all balls lost
          if (g.balls.length === 0) {
            g.lives -= 1;
            setLives(g.lives);
            g.combo = 0;
            playSfx("loseLife");
            if (g.lives <= 0) {
              setPhase("gameover");
            } else {
              g.balls.push({
                x: g.paddle.x + g.paddle.w / 2,
                y: g.paddle.y - 9,
                vx: 180,
                vy: -360,
                r: 6,
                stuck: true,
              });
            }
          }

          // Check victory
          if (g.cleared >= g.total && g.total > 0) {
            playSfx("win");
            setPhase("won");
          }

          // Update drops
          for (let i = g.drops.length - 1; i >= 0; i--) {
            const d = g.drops[i];
            d.y += d.vy * dt;
            if (
              d.x + d.r >= g.paddle.x &&
              d.x - d.r <= g.paddle.x + g.paddle.w &&
              d.y + d.r >= g.paddle.y &&
              d.y - d.r <= g.paddle.y + g.paddle.h
            ) {
              applyPowerup(d.key);
              g.drops.splice(i, 1);
              continue;
            }
            if (d.y - d.r > g.height) {
              g.drops.splice(i, 1);
            }
          }

          // Update particles
          for (let i = g.particles.length - 1; i >= 0; i--) {
            const p = g.particles[i];
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.life -= dt;
            if (p.life <= 0) g.particles.splice(i, 1);
          }
        }

        // ── Render ──
        ctx.clearRect(0, 0, g.width, g.height);

        // Draw bricks
        for (const brick of g.bricks) {
          if (!brick.alive) continue;
          ctx.fillStyle = "rgba(31, 33, 29, 0.72)";
          ctx.strokeStyle = "#31332e";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(
            brick.x - 2,
            brick.y - 1,
            brick.w + 4,
            brick.h + 2,
            3,
          );
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = brick.color;
          ctx.font = `${brick.fontWeight} ${brick.fontSize}px ${brick.fontFamily}`;
          ctx.textBaseline = "middle";
          ctx.textAlign = "left";
          ctx.fillText(brick.word, brick.x, brick.y + brick.h / 2 + 1);
        }

        // Draw drops
        for (const d of g.drops) {
          ctx.fillStyle = d.color;
          ctx.beginPath();
          ctx.roundRect(d.x - 10, d.y - 10, 20, 20, 5);
          ctx.fill();
          ctx.fillStyle = "#101010";
          ctx.font = "700 11px ui-monospace, monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(d.key, d.x, d.y + 0.5);
        }

        // Draw particles
        for (const p of g.particles) {
          ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x, p.y, p.size, p.size);
        }
        ctx.globalAlpha = 1;

        // Draw paddle
        ctx.fillStyle = g.timers.wide > 0 ? "#d8b4fe" : "#edece6";
        ctx.beginPath();
        ctx.roundRect(g.paddle.x, g.paddle.y, g.paddle.w, g.paddle.h, 5);
        ctx.fill();

        // Draw balls
        for (const b of g.balls) {
          ctx.fillStyle = g.timers.fireball > 0 ? "#edaa72" : "#b794f4";
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [open, updateBest]);

  const handleStagePointerMove = (e) => {
    const g = gameRef.current;
    const stage = stageRef.current;
    if (!g || !stage) return;
    const rect = stage.getBoundingClientRect();
    const x = e.clientX - rect.left;
    g.paddle.x = Math.max(
      6,
      Math.min(g.width - g.paddle.w - 6, x - g.paddle.w / 2),
    );
  };

  const handleStageClick = () => {
    const g = gameRef.current;
    if (!g || phaseRef.current !== "playing") return;
    soundRef.current?.unlock();
    g.balls.forEach((b) => {
      if (b.stuck) {
        b.stuck = false;
        b.vx = 180;
        b.vy = -360;
      }
    });
  };

  if (!open) return null;

  const progressPct = totalCount > 0 ? (clearedCount / totalCount) * 100 : 0;

  return (
    <div
      className="pb-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Page Breaker game"
    >
      {/* Top HUD */}
      <div className="pb-hud">
        <div className="pb-hud-left">
          <span className="pb-badge-22">22</span>
          <span className="pb-hud-title">PAGE BREAKER</span>
        </div>

        <div className="pb-hud-stats">
          <span>
            SCORE <span className="pb-stat-val">{padScore(score)}</span>
          </span>
          <span className="pb-hide-sm">
            BEST <span className="pb-stat-val">{padScore(best)}</span>
          </span>
          <span className="pb-lives" aria-label={`${lives} lives remaining`}>
            <span className="pb-hide-sm">LIVES</span>
            {[0, 1, 2].map((idx) => (
              <span
                key={idx}
                className={`pb-life-dot ${idx >= lives ? "lost" : ""}`}
              />
            ))}
          </span>
        </div>

        <div className="pb-hud-actions">
          <button
            type="button"
            className="pb-hud-btn"
            onClick={() => setMuted((m) => !m)}
            title="Toggle sound (M)"
          >
            {muted ? "Sound Off" : "Sound On"}
          </button>
          {(phase === "playing" || phase === "paused") && (
            <button
              type="button"
              className="pb-hud-btn"
              onClick={() =>
                setPhase((p) => (p === "playing" ? "paused" : "playing"))
              }
              title="Pause (P)"
            >
              {phase === "paused" ? "Resume" : "Pause"}
            </button>
          )}
          <button
            type="button"
            className="pb-hud-btn pb-hide-sm"
            onClick={restartGame}
          >
            Restart
          </button>
          <button
            type="button"
            className="pb-hud-btn"
            onClick={closeGameOverlay}
            aria-label="Close Page Breaker"
          >
            ×
          </button>
        </div>

        <div className="pb-progress-track">
          <div
            className="pb-progress-fill"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Stage */}
      <div
        ref={stageRef}
        className="pb-stage"
        onPointerMove={handleStagePointerMove}
        onClick={handleStageClick}
      >
        <canvas ref={canvasRef} className="pb-canvas" />

        {phase === "intro" && (
          <div className="pb-center-card">
            <p className="pb-eyebrow">A SMALL BREAK FROM THE INTERNET</p>
            <h2 className="pb-card-heading">This page is the game.</h2>
            <p className="pb-card-copy">
              Break the words. Catch the power-ups. Try to leave nothing behind.
            </p>
            <div className="pb-powerups">
              {POWERUPS.map((pu) => (
                <div key={pu.key} className="pb-powerup-pill">
                  <span
                    className="pb-powerup-key"
                    style={{ backgroundColor: pu.color }}
                  >
                    {pu.key}
                  </span>
                  <span>{pu.label}</span>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="pb-play-btn"
              onClick={startPlaying}
            >
              <span>Play</span>
              <span className="pb-space-tag">SPACE</span>
            </button>
          </div>
        )}

        {phase === "paused" && (
          <div className="pb-center-card">
            <p className="pb-eyebrow">PAUSED</p>
            <h2 className="pb-card-heading">Take a breather.</h2>
            <p className="pb-card-copy">
              {clearedCount} of {totalCount} words cleared so far.
            </p>
            <button
              type="button"
              className="pb-play-btn"
              onClick={() => setPhase("playing")}
            >
              Resume
            </button>
          </div>
        )}

        {(phase === "gameover" || phase === "won") && (
          <div className="pb-center-card">
            <p className="pb-eyebrow">
              {phase === "won" ? "ALL WORDS CLEARED" : "GAME OVER"}
            </p>
            <h2 className="pb-card-heading">
              {phase === "won" ? "Page cleared!" : "Out of lives."}
            </h2>
            <p className="pb-card-copy">
              Final score: {padScore(score)} · {clearedCount} / {totalCount}{" "}
              cleared
            </p>
            <button
              type="button"
              className="pb-play-btn"
              onClick={restartGame}
            >
              Play again
            </button>
          </div>
        )}
      </div>

      {/* Bottom Controls Bar */}
      <div className="pb-bottom-bar">
        <span>← → move · Space launch · P pause · Esc leave</span>
        <span>
          {clearedCount} / {totalCount} cleared
        </span>
      </div>
    </div>
  );
}
