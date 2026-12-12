const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");
const statusEl = document.querySelector("#status");
const startBtn = document.querySelector("#start");
const visitorsEl = document.querySelector("#visitors");
const clearedEl = document.querySelector("#hud-cleared");
const remainingEl = document.querySelector("#hud-remaining");
const timeEl = document.querySelector("#hud-time");
const themeToggleBtn = document.querySelector("#theme-toggle");
const themeLabelEl = document.querySelector("#theme-label");

const THEME_STORAGE_KEY = "saidnuman.gaming.theme";
const rowY = row => 32 + row * 32;
const columnX = col => 74 + col * 16;

// Starfield / ambient particle seeds
const stars = Array.from({ length: 70 }, (_, i) => ({
  x: (i * 137.5) % canvas.width,
  y: (i * 89.3) % canvas.height,
  r: 0.6 + (i % 3) * 0.55,
  speed: 8 + (i % 4) * 9,
  phase: i * 0.7,
}));

function roundRectPath(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.lineTo(x + w - r, y);
  c.quadraticCurveTo(x + w, y, x + w, y + r);
  c.lineTo(x + w, y + h - r);
  c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  c.lineTo(x + r, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - r);
  c.lineTo(x, y + r);
  c.quadraticCurveTo(x, y, x + r, y);
  c.closePath();
}

// Modular ship renderers — add new spaceship designs here later
const SHIPS = {
  neon(c, x, y, t, recoil) {
    const sx = x - recoil;
    const flame = 8 + Math.sin(t * 28) * 3.5;

    // Twin plasma thrusters
    c.save();
    c.shadowBlur = 12;
    c.shadowColor = "#e879f9";
    c.fillStyle = "#e879f9";
    c.beginPath();
    c.moveTo(sx - 12, y - 6);
    c.lineTo(sx - 12 - flame, y - 4);
    c.lineTo(sx - 12, y - 2);
    c.moveTo(sx - 12, y + 2);
    c.lineTo(sx - 12 - flame, y + 4);
    c.lineTo(sx - 12, y + 6);
    c.fill();

    // Swept cyber-interceptor hull
    c.shadowBlur = 14;
    c.shadowColor = "#5eead4";
    c.fillStyle = "#16384d";
    c.strokeStyle = "#5eead4";
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(sx + 20, y);
    c.lineTo(sx - 2, y - 5);
    c.lineTo(sx - 14, y - 12);
    c.lineTo(sx - 9, y - 3);
    c.lineTo(sx - 13, y);
    c.lineTo(sx - 9, y + 3);
    c.lineTo(sx - 14, y + 12);
    c.lineTo(sx - 2, y + 5);
    c.closePath();
    c.fill();
    c.stroke();

    // Cockpit canopy
    c.fillStyle = "#a5f3fc";
    c.beginPath();
    c.ellipse(sx + 3, y, 5.5, 2.5, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  },

  tactical(c, x, y, t, recoil) {
    const sx = x - recoil;
    const plume = 7 + Math.sin(t * 24) * 2.5;

    c.save();
    // Vector thruster
    c.strokeStyle = "#38bdf8";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(sx - 12, y);
    c.lineTo(sx - 12 - plume, y);
    c.stroke();

    // Angular aerospace craft
    c.fillStyle = "#152b3b";
    c.strokeStyle = "#5eead4";
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(sx + 21, y);
    c.lineTo(sx + 6, y - 5);
    c.lineTo(sx - 8, y - 11);
    c.lineTo(sx - 12, y - 7);
    c.lineTo(sx - 10, y - 3);
    c.lineTo(sx - 13, y);
    c.lineTo(sx - 10, y + 3);
    c.lineTo(sx - 12, y + 7);
    c.lineTo(sx - 8, y + 11);
    c.lineTo(sx + 6, y + 5);
    c.closePath();
    c.fill();
    c.stroke();

    // Telemetry line + visor
    c.fillStyle = "#5eead4";
    c.fillRect(sx - 2, y - 1.5, 9, 3);
    c.strokeStyle = "rgba(94, 234, 212, 0.4)";
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(sx + 24, y);
    c.lineTo(sx + 40, y);
    c.stroke();
    c.restore();
  },

  retro(c, x, y, t, recoil) {
    const sx = Math.round(x - recoil);
    const sy = Math.round(y);
    const p = 2; // pixel unit
    const flicker = Math.floor(t * 18) % 2 === 0;

    c.save();
    // Exhaust pixels
    c.fillStyle = flicker ? "#ffb000" : "#ff5500";
    c.fillRect(sx - 7 * p, sy - p, 2 * p, 2 * p);
    if (flicker) c.fillRect(sx - 9 * p, sy - Math.floor(p / 2), 2 * p, p);

    // 8-bit starfighter body
    c.fillStyle = "#39ff14";
    const rows = [
      [-4, -5, 3],
      [-5, -4, 5],
      [-5, -3, 7],
      [-4, -2, 10],
      [-3, -1, 12],
      [-3, 0, 12],
      [-4, 1, 10],
      [-5, 2, 7],
      [-5, 3, 5],
      [-4, 4, 3],
    ];
    for (const [rx, ry, rw] of rows) {
      c.fillRect(sx + rx * p, sy + ry * p, rw * p, p);
    }
    // Cockpit highlight
    c.fillStyle = "#e4ffe0";
    c.fillRect(sx + p, sy - p, 3 * p, 2 * p);
    c.restore();
  },

  minimal(c, x, y, t, recoil) {
    const sx = x - recoil;
    const trail = 10 + Math.sin(t * 14) * 2;

    c.save();
    // Soft light trail
    const grad = c.createLinearGradient(sx - 10 - trail, y, sx - 8, y);
    grad.addColorStop(0, "rgba(125, 211, 252, 0)");
    grad.addColorStop(1, "rgba(125, 211, 252, 0.55)");
    c.strokeStyle = grad;
    c.lineWidth = 4;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(sx - 10 - trail, y);
    c.lineTo(sx - 8, y);
    c.stroke();

    // Sleek minimal delta ship
    c.fillStyle = "#e2e8f0";
    c.beginPath();
    c.moveTo(sx + 19, y);
    c.lineTo(sx - 10, y - 9);
    c.lineTo(sx - 6, y);
    c.lineTo(sx - 10, y + 9);
    c.closePath();
    c.fill();

    // Subtle accent core
    c.fillStyle = "#7dd3fc";
    c.beginPath();
    c.arc(sx + 1, y, 2.4, 0, Math.PI * 2);
    c.fill();
    c.restore();
  },
};

const THEMES = [
  {
    id: "neon",
    name: "Neon Cyber",
    smoothMove: true,
    palette: ["#1e2942", "#0f5156", "#0d7c74", "#1ec8ad", "#67f7dc"],
    particleColors: ["#5eead4", "#e879f9", "#fde047"],
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
    drawBackground(c, w, h, t) {
      const grad = c.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, "#070d1d");
      grad.addColorStop(0.55, "#0b1428");
      grad.addColorStop(1, "#120c24");
      c.fillStyle = grad;
      c.fillRect(0, 0, w, h);

      for (const s of stars) {
        const sx = (s.x - t * s.speed) % w;
        const px = sx < 0 ? sx + w : sx;
        const alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.5 + s.phase));
        c.fillStyle = `rgba(186, 230, 253, ${alpha.toFixed(2)})`;
        c.beginPath();
        c.arc(px, s.y, s.r, 0, Math.PI * 2);
        c.fill();
      }
    },
    drawBlock(c, cell, t) {
      const x = cell.x;
      const y = cell.y - 8;
      if (cell.destroyed) {
        c.strokeStyle = "rgba(94, 234, 212, 0.16)";
        c.lineWidth = 1;
        roundRectPath(c, x + 2.5, y + 3, 7, 10, 2);
        c.stroke();
        return;
      }
      c.save();
      if (cell.level > 0) {
        c.shadowBlur = cell.level >= 3 ? 10 : 5;
        c.shadowColor = this.palette[cell.level];
      }
      c.fillStyle = this.palette[cell.level];
      roundRectPath(c, x, y, 12, 16, 3);
      c.fill();
      if (cell.level === 0) {
        c.strokeStyle = "rgba(125, 211, 252, 0.28)";
        c.lineWidth = 1;
        c.stroke();
      }
      c.restore();
    },
    drawShot(c, shot) {
      const sy = rowY(shot.row);
      c.save();
      c.shadowBlur = 10;
      c.shadowColor = "#fef08a";
      const grad = c.createLinearGradient(shot.x - 10, sy, shot.x + 8, sy);
      grad.addColorStop(0, "rgba(232, 121, 249, 0)");
      grad.addColorStop(0.5, "#e879f9");
      grad.addColorStop(1, "#fef9c3");
      c.strokeStyle = grad;
      c.lineWidth = 3;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(shot.x - 10, sy);
      c.lineTo(shot.x + 8, sy);
      c.stroke();
      c.restore();
    },
  },
  {
    id: "tactical",
    name: "Tactical HUD",
    smoothMove: true,
    palette: ["#1b2838", "#124c4a", "#14756c", "#21ae9b", "#5eead4"],
    particleColors: ["#5eead4", "#38bdf8", "#cbd5e1"],
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><line x1="12" y1="3" x2="12" y2="7"/><line x1="12" y1="17" x2="12" y2="21"/><line x1="3" y1="12" x2="7" y2="12"/><line x1="17" y1="12" x2="21" y2="12"/></svg>`,
    drawBackground(c, w, h, t) {
      c.fillStyle = "#0b121b";
      c.fillRect(0, 0, w, h);

      // Precision grid
      c.strokeStyle = "rgba(94, 234, 212, 0.06)";
      c.lineWidth = 1;
      for (let gx = 0; gx < w; gx += 32) {
        c.beginPath();
        c.moveTo(gx + 0.5, 0);
        c.lineTo(gx + 0.5, h);
        c.stroke();
      }
      for (let gy = 0; gy < h; gy += 32) {
        c.beginPath();
        c.moveTo(0, gy + 0.5);
        c.lineTo(w, gy + 0.5);
        c.stroke();
      }

      // Sweeping scanner beam
      const sweepX = (t * 95) % (w + 120) - 60;
      const grad = c.createLinearGradient(sweepX - 50, 0, sweepX + 10, 0);
      grad.addColorStop(0, "rgba(94, 234, 212, 0)");
      grad.addColorStop(1, "rgba(94, 234, 212, 0.09)");
      c.fillStyle = grad;
      c.fillRect(sweepX - 50, 0, 60, h);
    },
    drawBlock(c, cell) {
      const x = cell.x;
      const y = cell.y - 8;
      if (cell.destroyed) {
        c.strokeStyle = "rgba(94, 234, 212, 0.22)";
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(x + 3, y + 8);
        c.lineTo(x + 9, y + 8);
        c.moveTo(x + 6, y + 5);
        c.lineTo(x + 6, y + 11);
        c.stroke();
        return;
      }
      c.fillStyle = this.palette[cell.level];
      c.beginPath();
      c.moveTo(x + 2, y);
      c.lineTo(x + 12, y);
      c.lineTo(x + 12, y + 14);
      c.lineTo(x + 10, y + 16);
      c.lineTo(x, y + 16);
      c.lineTo(x, y + 2);
      c.closePath();
      c.fill();
      if (cell.level === 0) {
        c.strokeStyle = "rgba(94, 234, 212, 0.2)";
        c.lineWidth = 1;
        c.stroke();
      } else {
        c.fillStyle = "rgba(255,255,255,0.28)";
        c.fillRect(x + 2, y + 2, 3, 2);
      }
    },
    drawShot(c, shot) {
      const sy = rowY(shot.row);
      c.fillStyle = "#5eead4";
      c.fillRect(shot.x - 4, sy - 1, 14, 2);
      c.fillStyle = "#ffffff";
      c.fillRect(shot.x + 6, sy - 1, 4, 2);
    },
  },
  {
    id: "retro",
    name: "Retro CRT",
    smoothMove: false,
    palette: ["#1a2b1a", "#195c19", "#248f24", "#30cc20", "#6bff4a"],
    particleColors: ["#39ff14", "#ffb000", "#ffffff"],
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"><rect x="3" y="4" width="18" height="14" rx="1"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="18" x2="12" y2="21"/></svg>`,
    drawBackground(c, w, h, t) {
      c.fillStyle = "#060b06";
      c.fillRect(0, 0, w, h);

      for (const s of stars) {
        const sx = Math.floor(((s.x - t * (s.speed * 1.3)) % w + w) % w);
        const sy = Math.floor(s.y);
        c.fillStyle = s.r > 1.2 ? "rgba(57, 255, 20, 0.35)" : "rgba(255, 176, 0, 0.28)";
        c.fillRect(sx, sy, 2, 2);
      }
    },
    drawBlock(c, cell) {
      const x = Math.round(cell.x);
      const y = Math.round(cell.y - 8);
      if (cell.destroyed) {
        c.fillStyle = "rgba(57, 255, 20, 0.16)";
        c.fillRect(x + 5, y + 7, 2, 2);
        return;
      }
      c.fillStyle = this.palette[cell.level];
      c.fillRect(x, y, 12, 16);
      // 8-bit bevel highlight & shadow
      c.fillStyle = "rgba(255, 255, 255, 0.22)";
      c.fillRect(x, y, 12, 2);
      c.fillRect(x, y, 2, 16);
      c.fillStyle = "rgba(0, 0, 0, 0.35)";
      c.fillRect(x, y + 14, 12, 2);
      c.fillRect(x + 10, y, 2, 16);
    },
    drawShot(c, shot) {
      const sy = Math.round(rowY(shot.row));
      c.fillStyle = "#ffb000";
      c.fillRect(Math.round(shot.x), sy - 2, 10, 4);
      c.fillStyle = "#ffffff";
      c.fillRect(Math.round(shot.x) + 6, sy - 1, 4, 2);
    },
  },
  {
    id: "minimal",
    name: "Minimal Sci-Fi",
    smoothMove: true,
    palette: ["#222c3c", "#1e4b63", "#256f91", "#3ba1c7", "#7dd3fc"],
    particleColors: ["#e2e8f0", "#7dd3fc", "#94a3b8"],
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41"/></svg>`,
    drawBackground(c, w, h, t) {
      const grad = c.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, "#121924");
      grad.addColorStop(1, "#0d121b");
      c.fillStyle = grad;
      c.fillRect(0, 0, w, h);

      for (const s of stars) {
        const sx = (s.x - t * (s.speed * 0.4)) % w;
        const px = sx < 0 ? sx + w : sx;
        c.fillStyle = "rgba(226, 232, 240, 0.14)";
        c.beginPath();
        c.arc(px, s.y, s.r * 0.9, 0, Math.PI * 2);
        c.fill();
      }
    },
    drawBlock(c, cell) {
      const x = cell.x;
      const y = cell.y - 8;
      if (cell.destroyed) {
        c.fillStyle = "rgba(148, 163, 184, 0.16)";
        c.beginPath();
        c.arc(x + 6, y + 8, 1.8, 0, Math.PI * 2);
        c.fill();
        return;
      }
      c.fillStyle = this.palette[cell.level];
      roundRectPath(c, x + 0.5, y + 0.5, 11, 15, 4);
      c.fill();
      if (cell.level > 0) {
        c.fillStyle = "rgba(255, 255, 255, 0.14)";
        roundRectPath(c, x + 2, y + 2, 8, 3, 1.5);
        c.fill();
      }
    },
    drawShot(c, shot) {
      const sy = rowY(shot.row);
      const grad = c.createLinearGradient(shot.x - 12, sy, shot.x + 8, sy);
      grad.addColorStop(0, "rgba(125, 211, 252, 0)");
      grad.addColorStop(1, "#e0f2fe");
      c.strokeStyle = grad;
      c.lineWidth = 2.5;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(shot.x - 12, sy);
      c.lineTo(shot.x + 8, sy);
      c.stroke();
    },
  },
];

let themeIndex = 0;
let row = 3;
let shipY = rowY(3);
let shipRecoil = 0;
let cells = [];
let shots = [];
let particles = [];
let cleared = 0;
let remaining = 0;
let running = false;
let roundStart = 0;
let elapsedMs = 0;
let previousFrame = performance.now();
let lastShot = 0;

function activeTheme() {
  return THEMES[themeIndex];
}

function applyTheme(index, persist = true) {
  themeIndex = (index + THEMES.length) % THEMES.length;
  const theme = activeTheme();
  document.documentElement.dataset.theme = theme.id;
  themeLabelEl.textContent = theme.name;
  themeToggleBtn.innerHTML = theme.icon;
  const nextName = THEMES[(themeIndex + 1) % THEMES.length].name;
  themeToggleBtn.title = `Theme: ${theme.name} — Click for ${nextName} (T)`;
  themeToggleBtn.setAttribute("aria-label", `Switch theme (current: ${theme.name}, next: ${nextName})`);
  if (persist) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme.id);
    } catch {
      // Ignore storage errors
    }
  }
}

function cycleTheme() {
  applyTheme(themeIndex + 1, true);
}

function formatTime(ms) {
  const totalSec = Math.floor(ms / 1000);
  const mins = String(Math.floor(totalSec / 60)).padStart(2, "0");
  const secs = String(totalSec % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function updateHud() {
  clearedEl.textContent = String(cleared);
  remainingEl.textContent = String(remaining);
  timeEl.textContent = formatTime(elapsedMs);
}

function spawnParticles(x, y) {
  const theme = activeTheme();
  const count = theme.id === "retro" ? 7 : 11;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
    const speed = 35 + Math.random() * 110;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.25 + Math.random() * 0.25,
      maxLife: 0.5,
      size: theme.id === "retro" ? 3 : 2 + Math.random() * 2,
      color: theme.particleColors[i % theme.particleColors.length],
    });
  }
}

function draw(now) {
  const t = now / 1000;
  const theme = activeTheme();

  theme.drawBackground(ctx, canvas.width, canvas.height, t);

  for (const cell of cells) {
    theme.drawBlock(ctx, cell, t);
  }

  for (const shot of shots) {
    theme.drawShot(ctx, shot, t);
  }

  // Particles
  for (const p of particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    if (theme.id === "retro") {
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Modular ship draw
  const drawShip = SHIPS[theme.id] || SHIPS.neon;
  drawShip(ctx, 34, shipY, t, shipRecoil);
}

function tick(now) {
  const delta = Math.min(now - previousFrame, 45) / 1000;
  previousFrame = now;

  // Ship motion & recoil decay
  const targetY = rowY(row);
  if (activeTheme().smoothMove) {
    shipY += (targetY - shipY) * Math.min(1, delta * 22);
  } else {
    shipY = targetY;
  }
  shipRecoil = Math.max(0, shipRecoil - delta * 28);

  // Update particles
  for (const p of particles) {
    p.x += p.vx * delta;
    p.y += p.vy * delta;
    p.life -= delta;
  }
  particles = particles.filter(p => p.life > 0);

  if (running) {
    elapsedMs = now - roundStart;
    for (const shot of shots) {
      const nextX = shot.x + delta * 640;
      const target = cells.find(
        cell => cell.row === shot.row && cell.count === 0 && !cell.destroyed &&
          cell.x >= shot.x - 4 && cell.x <= nextX
      );
      if (target) {
        target.destroyed = true;
        shot.x = canvas.width + 20;
        cleared++;
        remaining--;
        spawnParticles(target.x + 6, target.y);
      } else {
        shot.x = nextX;
      }
    }
    shots = shots.filter(shot => shot.x < canvas.width);
    updateHud();

    if (!remaining) {
      running = false;
      statusEl.textContent = `Sector cleared in ${formatTime(elapsedMs)} · ${cleared} empty squares removed.`;
      startBtn.textContent = "Play again";
    }
  }

  draw(now);
  requestAnimationFrame(tick);
}

function move(direction) {
  if (running) row = Math.max(0, Math.min(6, row + direction));
}

function fire() {
  const now = performance.now();
  if (!running || now - lastShot < 85) return;
  lastShot = now;
  shipRecoil = 4;
  shots.push({ x: 54, row });
}

startBtn.addEventListener("click", () => {
  if (!cells.some(cell => cell.count === 0)) return;
  for (const cell of cells) cell.destroyed = false;
  shots = [];
  particles = [];
  row = 3;
  shipY = rowY(3);
  cleared = 0;
  remaining = cells.filter(cell => cell.count === 0).length;
  elapsedMs = 0;
  roundStart = performance.now();
  lastShot = -Infinity;
  startBtn.textContent = "Restart round";
  running = true;
  statusEl.textContent = "Round in progress";
  updateHud();
});

themeToggleBtn.addEventListener("click", cycleTheme);

for (const button of document.querySelectorAll("[data-move]")) {
  button.addEventListener("click", () => move(Number(button.dataset.move)));
}
document.querySelector("#fire").addEventListener("click", fire);

window.addEventListener("keydown", event => {
  if (event.code === "KeyT" && !event.metaKey && !event.ctrlKey && !event.altKey) {
    cycleTheme();
    return;
  }
  if (!running) return;
  if (event.code === "ArrowUp" || event.code === "KeyW") {
    event.preventDefault();
    move(-1);
  } else if (event.code === "ArrowDown" || event.code === "KeyS") {
    event.preventDefault();
    move(1);
  } else if (event.code === "Space") {
    event.preventDefault();
    fire();
  }
});

async function countVisit(url) {
  if (!url) return;
  const key = "saidnuman.arcade.browser";
  try {
    let id = localStorage.getItem(key);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(key, id);
    }
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (!response.ok) return;
    const { unique } = await response.json();
    if (Number.isSafeInteger(unique)) {
      visitorsEl.textContent = `Unique players · ${unique.toLocaleString()}`;
      visitorsEl.hidden = false;
    }
  } catch (error) {
    console.warn("Visitor counter unavailable", error);
  }
}

async function load() {
  let saved = null;
  try {
    saved = localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  const initialIndex = Math.max(0, THEMES.findIndex(t => t.id === saved));
  applyTheme(initialIndex, false);

  const response = await fetch("./contributions.json", { cache: "no-cache" });
  if (!response.ok) throw new Error("Contribution calendar unavailable");
  const { cells: calendar, asOf, counterUrl } = await response.json();
  cells = calendar.map(([col, r, count, level]) => ({
    x: columnX(col), y: rowY(r), row: r, count, level, destroyed: false,
  }));
  remaining = cells.filter(cell => cell.count === 0).length;
  startBtn.disabled = !remaining;
  statusEl.textContent = remaining
    ? `Calendar updated ${asOf} · ${remaining} empty squares.`
    : "Every square is an active day.";
  updateHud();
  void countVisit(counterUrl);
}

requestAnimationFrame(tick);

load().catch(error => {
  console.error(error);
  statusEl.textContent = "The contribution calendar is temporarily unavailable.";
});
