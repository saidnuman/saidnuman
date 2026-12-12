const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");
const statusEl = document.querySelector("#status");
const startBtn = document.querySelector("#start");
const visitorsEl = document.querySelector("#visitors");
const scoreEl = document.querySelector("#hud-score");
const timeEl = document.querySelector("#hud-time");
const themeToggleBtn = document.querySelector("#theme-toggle");
const themeLabelEl = document.querySelector("#theme-label");
const winBannerEl = document.querySelector("#win-banner");
const winScoreEl = document.querySelector("#win-score");
const winSubEl = document.querySelector("#win-sub");
const winReplayBtn = document.querySelector("#win-replay");
const shipButtons = [...document.querySelectorAll(".ship-btn")];

const THEME_STORAGE_KEY = "saidnuman.gaming.theme";
const SHIP_STORAGE_KEY = "saidnuman.gaming.ship";

// Stage geometry (1120 x 320)
const rowY = row => 42 + row * 39;
const columnX = col => 192 + col * 17;
const SHIP_MIN_X = 34;
const SHIP_MAX_X = 148;
const SHIP_MIN_Y = rowY(0);
const SHIP_MAX_Y = rowY(6);
const FLIGHT_ZONE_X = 174;
const SHOT_SPEED_X = 820;
const DROP_SPEED_X = 135;

// Per-ship movement speed, weapon layout, and fire rate
// Dual barrels stay within +/-5..6px so shots remain cleanly inside the 18px target row bounds
const SHIP_SPECS = [
  // 0: Interceptor (medium size, balanced speed, alternating twin wing cannons)
  { name: "Interceptor", speedX: 255, speedY: 270, cooldown: 92, barrels: [-5, 5], width: 2.8, length: 15 },
  // 1: Vanguard (heavy cruiser, slower/steadier, alternating heavy twin cannons)
  { name: "Vanguard", speedX: 195, speedY: 210, cooldown: 105, barrels: [-6, 6], width: 3.4, length: 17 },
  // 2: Delta (lightest/fastest dart, single rapid center cannon)
  { name: "Delta", speedX: 325, speedY: 345, cooldown: 72, barrels: [0], width: 2.3, length: 16 },
];

// Per-theme, per-ship laser colors [tail/glow, core]
const SHIP_SHOT_COLORS = {
  neon: [
    { glow: "#5eead4", mid: "#22d3ee", tip: "#ecfeff" }, // Interceptor: cyan plasma
    { glow: "#e879f9", mid: "#d946ef", tip: "#fdf4ff" }, // Vanguard: magenta heavy plasma
    { glow: "#facc15", mid: "#fde047", tip: "#fefce8" }, // Delta: solar gold needle
  ],
  tactical: [
    { glow: "#5eead4", mid: "#2dd4bf", tip: "#ffffff" }, // Interceptor: teal railgun
    { glow: "#38bdf8", mid: "#0ea5e9", tip: "#e0f2fe" }, // Vanguard: cobalt heavy slug
    { glow: "#a7f3d0", mid: "#6ee7b7", tip: "#ffffff" }, // Delta: emerald tracer
  ],
  retro: [
    { glow: "#ffb000", mid: "#ffb000", tip: "#ffffff" }, // Interceptor: arcade amber
    { glow: "#39ff14", mid: "#39ff14", tip: "#e4ffe0" }, // Vanguard: phosphor green
    { glow: "#ff5500", mid: "#ff6b1a", tip: "#fff3b0" }, // Delta: retro orange-red
  ],
  minimal: [
    { glow: "#7dd3fc", mid: "#7dd3fc", tip: "#f0f9ff" }, // Interceptor: ice blue
    { glow: "#c4b5fd", mid: "#a78bfa", tip: "#f5f3ff" }, // Vanguard: soft violet
    { glow: "#e2e8f0", mid: "#cbd5e1", tip: "#ffffff" }, // Delta: pearl white
  ],
};

// Starfield / ambient particle seeds
const stars = Array.from({ length: 85 }, (_, i) => ({
  x: (i * 151.7) % canvas.width,
  y: (i * 97.3) % canvas.height,
  r: 0.6 + (i % 3) * 0.55,
  speed: 8 + (i % 4) * 10,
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

function drawPolygon(c, cx, cy, r, sides, rotation = 0) {
  c.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rotation + (Math.PI * 2 * i) / sides;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.closePath();
}

// 3 distinct ship designs per theme (12 total)
const SHIPS = {
  neon: [
    // 0: Interceptor
    (c, x, y, t, recoil) => {
      const sx = x - recoil;
      const flame = 8 + Math.sin(t * 28) * 3.5;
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

      c.shadowBlur = 14;
      c.shadowColor = "#5eead4";
      c.fillStyle = "#16384d";
      c.strokeStyle = "#5eead4";
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(sx + 21, y);
      c.lineTo(sx - 1, y - 5);
      c.lineTo(sx - 14, y - 12);
      c.lineTo(sx - 9, y - 3);
      c.lineTo(sx - 13, y);
      c.lineTo(sx - 9, y + 3);
      c.lineTo(sx - 14, y + 12);
      c.lineTo(sx - 1, y + 5);
      c.closePath();
      c.fill();
      c.stroke();

      c.fillStyle = "#a5f3fc";
      c.beginPath();
      c.ellipse(sx + 4, y, 5.5, 2.5, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    },
    // 1: Vanguard (twin-boom heavy cruiser)
    (c, x, y, t, recoil) => {
      const sx = x - recoil;
      const flame = 7 + Math.sin(t * 24) * 3;
      c.save();
      c.shadowBlur = 12;
      c.shadowColor = "#38bdf8";
      c.fillStyle = "#38bdf8";
      c.fillRect(sx - 14 - flame, y - 8, flame, 3);
      c.fillRect(sx - 14 - flame, y + 5, flame, 3);

      c.shadowColor = "#e879f9";
      c.fillStyle = "#1e1b4b";
      c.strokeStyle = "#e879f9";
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(sx + 18, y - 6);
      c.lineTo(sx + 6, y - 11);
      c.lineTo(sx - 14, y - 10);
      c.lineTo(sx - 10, y - 3);
      c.lineTo(sx + 8, y - 3);
      c.lineTo(sx + 8, y + 3);
      c.lineTo(sx - 10, y + 3);
      c.lineTo(sx - 14, y + 10);
      c.lineTo(sx + 6, y + 11);
      c.lineTo(sx + 18, y + 6);
      c.lineTo(sx + 12, y);
      c.closePath();
      c.fill();
      c.stroke();

      c.fillStyle = "#5eead4";
      c.beginPath();
      c.arc(sx + 1, y, 3.2, 0, Math.PI * 2);
      c.fill();
      c.restore();
    },
    // 2: Delta (needle dart)
    (c, x, y, t, recoil) => {
      const sx = x - recoil;
      const flame = 10 + Math.sin(t * 32) * 3;
      c.save();
      c.shadowBlur = 12;
      c.shadowColor = "#fde047";
      c.fillStyle = "#fde047";
      c.beginPath();
      c.moveTo(sx - 11, y - 3);
      c.lineTo(sx - 11 - flame, y);
      c.lineTo(sx - 11, y + 3);
      c.fill();

      c.shadowColor = "#5eead4";
      c.fillStyle = "#0f2f3f";
      c.strokeStyle = "#67f7dc";
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(sx + 23, y);
      c.lineTo(sx - 12, y - 11);
      c.lineTo(sx - 6, y);
      c.lineTo(sx - 12, y + 11);
      c.closePath();
      c.fill();
      c.stroke();

      c.strokeStyle = "#fde047";
      c.beginPath();
      c.moveTo(sx - 4, y);
      c.lineTo(sx + 14, y);
      c.stroke();
      c.restore();
    },
  ],

  tactical: [
    // 0: Interceptor
    (c, x, y, t, recoil) => {
      const sx = x - recoil;
      const plume = 7 + Math.sin(t * 24) * 2.5;
      c.save();
      c.strokeStyle = "#38bdf8";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(sx - 12, y);
      c.lineTo(sx - 12 - plume, y);
      c.stroke();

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

      c.fillStyle = "#5eead4";
      c.fillRect(sx - 2, y - 1.5, 9, 3);
      c.restore();
    },
    // 1: Vanguard (armored gunship)
    (c, x, y, t, recoil) => {
      const sx = x - recoil;
      const plume = 6 + Math.sin(t * 22) * 2;
      c.save();
      c.strokeStyle = "#5eead4";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(sx - 13, y - 5);
      c.lineTo(sx - 13 - plume, y - 5);
      c.moveTo(sx - 13, y + 5);
      c.lineTo(sx - 13 - plume, y + 5);
      c.stroke();

      c.fillStyle = "#122634";
      c.strokeStyle = "#38bdf8";
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(sx + 18, y - 5);
      c.lineTo(sx + 18, y + 5);
      c.lineTo(sx + 5, y + 9);
      c.lineTo(sx - 13, y + 9);
      c.lineTo(sx - 13, y - 9);
      c.lineTo(sx + 5, y - 9);
      c.closePath();
      c.fill();
      c.stroke();

      c.fillStyle = "#38bdf8";
      c.fillRect(sx + 2, y - 3, 7, 6);
      c.restore();
    },
    // 2: Delta (recon drone)
    (c, x, y, t, recoil) => {
      const sx = x - recoil;
      const plume = 8 + Math.sin(t * 26) * 2;
      c.save();
      c.strokeStyle = "#6ee7b7";
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(sx - 9, y);
      c.lineTo(sx - 9 - plume, y);
      c.stroke();

      c.fillStyle = "#102330";
      c.strokeStyle = "#6ee7b7";
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(sx + 22, y);
      c.lineTo(sx - 4, y - 12);
      c.lineTo(sx - 11, y - 8);
      c.lineTo(sx - 7, y);
      c.lineTo(sx - 11, y + 8);
      c.lineTo(sx - 4, y + 12);
      c.closePath();
      c.fill();
      c.stroke();

      c.strokeStyle = "rgba(110, 231, 183, 0.75)";
      c.beginPath();
      c.arc(sx + 2, y, 3, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    },
  ],

  retro: [
    // 0: Classic 8-bit fighter
    (c, x, y, t, recoil) => {
      const sx = Math.round(x - recoil);
      const sy = Math.round(y);
      const p = 2;
      const flicker = Math.floor(t * 18) % 2 === 0;
      c.save();
      c.fillStyle = flicker ? "#ffb000" : "#ff5500";
      c.fillRect(sx - 7 * p, sy - p, 2 * p, 2 * p);
      if (flicker) c.fillRect(sx - 9 * p, sy - 1, 2 * p, p);

      c.fillStyle = "#39ff14";
      const rows = [
        [-4, -5, 3], [-5, -4, 5], [-5, -3, 7], [-4, -2, 10], [-3, -1, 12],
        [-3, 0, 12], [-4, 1, 10], [-5, 2, 7], [-5, 3, 5], [-4, 4, 3],
      ];
      for (const [rx, ry, rw] of rows) c.fillRect(sx + rx * p, sy + ry * p, rw * p, p);
      c.fillStyle = "#e4ffe0";
      c.fillRect(sx + p, sy - p, 3 * p, 2 * p);
      c.restore();
    },
    // 1: 8-bit Twin-Cannon Cruiser
    (c, x, y, t, recoil) => {
      const sx = Math.round(x - recoil);
      const sy = Math.round(y);
      const p = 2;
      const flicker = Math.floor(t * 16) % 2 === 0;
      c.save();
      c.fillStyle = flicker ? "#ffb000" : "#ff5500";
      c.fillRect(sx - 8 * p, sy - 4 * p, 2 * p, 2 * p);
      c.fillRect(sx - 8 * p, sy + 2 * p, 2 * p, 2 * p);

      c.fillStyle = "#ffb000";
      c.fillRect(sx - 6 * p, sy - 5 * p, 12 * p, 3 * p);
      c.fillRect(sx - 6 * p, sy + 2 * p, 12 * p, 3 * p);
      c.fillStyle = "#39ff14";
      c.fillRect(sx - 4 * p, sy - 2 * p, 10 * p, 4 * p);
      c.fillRect(sx + 6 * p, sy - 4 * p, 4 * p, 2 * p);
      c.fillRect(sx + 6 * p, sy + 2 * p, 4 * p, 2 * p);
      c.fillStyle = "#e4ffe0";
      c.fillRect(sx, sy - p, 3 * p, 2 * p);
      c.restore();
    },
    // 2: 8-bit Arrowhead Dart
    (c, x, y, t, recoil) => {
      const sx = Math.round(x - recoil);
      const sy = Math.round(y);
      const p = 2;
      const flicker = Math.floor(t * 20) % 2 === 0;
      c.save();
      c.fillStyle = flicker ? "#ff5500" : "#ffb000";
      c.fillRect(sx - 7 * p, sy - p, 2 * p, 2 * p);

      c.fillStyle = "#6bff4a";
      const rows = [
        [-5, -5, 2], [-5, -4, 4], [-4, -3, 6], [-4, -2, 9], [-3, -1, 12],
        [-3, 0, 12], [-4, 1, 9], [-4, 2, 6], [-5, 3, 4], [-5, 4, 2],
      ];
      for (const [rx, ry, rw] of rows) c.fillRect(sx + rx * p, sy + ry * p, rw * p, p);
      c.fillStyle = "#ff5500";
      c.fillRect(sx + 2 * p, sy - p, 4 * p, 2 * p);
      c.restore();
    },
  ],

  minimal: [
    // 0: Interceptor
    (c, x, y, t, recoil) => {
      const sx = x - recoil;
      const trail = 10 + Math.sin(t * 14) * 2;
      c.save();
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

      c.fillStyle = "#e2e8f0";
      c.beginPath();
      c.moveTo(sx + 20, y);
      c.lineTo(sx - 10, y - 9);
      c.lineTo(sx - 6, y);
      c.lineTo(sx - 10, y + 9);
      c.closePath();
      c.fill();

      c.fillStyle = "#7dd3fc";
      c.beginPath();
      c.arc(sx + 1, y, 2.5, 0, Math.PI * 2);
      c.fill();
      c.restore();
    },
    // 1: Minimal Twin-Wing Glider
    (c, x, y, t, recoil) => {
      const sx = x - recoil;
      c.save();
      c.fillStyle = "#cbd5e1";
      roundRectPath(c, sx - 12, y - 9, 24, 5, 2.5);
      c.fill();
      roundRectPath(c, sx - 12, y + 4, 24, 5, 2.5);
      c.fill();

      c.fillStyle = "#f8fafc";
      c.beginPath();
      c.moveTo(sx + 20, y);
      c.lineTo(sx - 4, y - 5);
      c.lineTo(sx - 8, y);
      c.lineTo(sx - 4, y + 5);
      c.closePath();
      c.fill();

      c.fillStyle = "#a78bfa";
      c.beginPath();
      c.arc(sx + 4, y, 2.2, 0, Math.PI * 2);
      c.fill();
      c.restore();
    },
    // 2: Minimal Needle Spear
    (c, x, y, t, recoil) => {
      const sx = x - recoil;
      c.save();
      c.fillStyle = "#f1f5f9";
      c.beginPath();
      c.moveTo(sx + 22, y);
      c.lineTo(sx + 2, y - 4);
      c.lineTo(sx - 12, y - 10);
      c.lineTo(sx - 9, y);
      c.lineTo(sx - 12, y + 10);
      c.lineTo(sx + 2, y + 4);
      c.closePath();
      c.fill();

      c.strokeStyle = "#e2e8f0";
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(sx - 6, y);
      c.lineTo(sx + 12, y);
      c.stroke();
      c.restore();
    },
  ],
};

const THEMES = [
  {
    id: "neon",
    name: "Neon Cyber",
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

      c.save();
      c.setLineDash([4, 6]);
      c.strokeStyle = "rgba(94, 234, 212, 0.16)";
      c.beginPath();
      c.moveTo(FLIGHT_ZONE_X, 14);
      c.lineTo(FLIGHT_ZONE_X, h - 14);
      c.stroke();
      c.restore();
    },
    drawBlock(c, cell, t) {
      if (cell.destroyed) return;
      const x = cell.x;
      const y = cell.y;
      if (cell.count === 0) {
        c.fillStyle = this.palette[0];
        roundRectPath(c, x, y - 9, 13, 18, 3);
        c.fill();
        c.strokeStyle = "rgba(125, 211, 252, 0.24)";
        c.lineWidth = 1;
        c.stroke();
        return;
      }
      const cx = x + 6.5;
      const pulse = 1 + 0.08 * Math.sin(t * 4 + cell.col * 0.4);
      const r = (5.4 + cell.level * 0.7) * pulse;
      c.save();
      c.shadowBlur = 7 + cell.level * 2;
      c.shadowColor = this.palette[cell.level];
      c.fillStyle = this.palette[cell.level];
      c.beginPath();
      c.moveTo(cx, y - r * 1.25);
      c.lineTo(cx + r * 0.85, y);
      c.lineTo(cx, y + r * 1.25);
      c.lineTo(cx - r * 0.85, y);
      c.closePath();
      c.fill();
      c.fillStyle = "rgba(255, 255, 255, 0.55)";
      c.beginPath();
      c.moveTo(cx, y - r * 0.65);
      c.lineTo(cx + r * 0.35, y);
      c.lineTo(cx, y + r * 0.65);
      c.lineTo(cx - r * 0.35, y);
      c.closePath();
      c.fill();
      c.restore();
    },
    drawDrop(c, drop, t) {
      const bob = Math.sin(t * 9 + drop.phase) * 2.5;
      const dy = drop.y + bob;
      c.save();
      c.shadowBlur = 12;
      c.shadowColor = "#e879f9";
      c.fillStyle = "#e879f9";
      c.beginPath();
      c.moveTo(drop.x, dy - 7);
      c.lineTo(drop.x + 6, dy);
      c.lineTo(drop.x, dy + 7);
      c.lineTo(drop.x - 6, dy);
      c.closePath();
      c.fill();
      c.fillStyle = "#fef9c3";
      c.beginPath();
      c.arc(drop.x, dy, 2.2, 0, Math.PI * 2);
      c.fill();
      c.restore();
    },
    drawShot(c, shot) {
      const colors = SHIP_SHOT_COLORS.neon[shot.shipIdx] || SHIP_SHOT_COLORS.neon[0];
      c.save();
      c.shadowBlur = 10;
      c.shadowColor = colors.glow;
      const grad = c.createLinearGradient(shot.x - shot.length, shot.y, shot.x + 6, shot.y);
      grad.addColorStop(0, "rgba(0, 0, 0, 0)");
      grad.addColorStop(0.55, colors.mid);
      grad.addColorStop(1, colors.tip);
      c.strokeStyle = grad;
      c.lineWidth = shot.width;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(shot.x - shot.length, shot.y);
      c.lineTo(shot.x + 6, shot.y);
      c.stroke();
      c.restore();
    },
  },
  {
    id: "tactical",
    name: "Tactical HUD",
    palette: ["#1b2838", "#124c4a", "#14756c", "#21ae9b", "#5eead4"],
    particleColors: ["#5eead4", "#38bdf8", "#cbd5e1"],
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><line x1="12" y1="3" x2="12" y2="7"/><line x1="12" y1="17" x2="12" y2="21"/><line x1="3" y1="12" x2="7" y2="12"/><line x1="17" y1="12" x2="21" y2="12"/></svg>`,
    drawBackground(c, w, h, t) {
      c.fillStyle = "#0b121b";
      c.fillRect(0, 0, w, h);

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

      const sweepX = (t * 105) % (w + 120) - 60;
      const grad = c.createLinearGradient(sweepX - 50, 0, sweepX + 10, 0);
      grad.addColorStop(0, "rgba(94, 234, 212, 0)");
      grad.addColorStop(1, "rgba(94, 234, 212, 0.09)");
      c.fillStyle = grad;
      c.fillRect(sweepX - 50, 0, 60, h);

      c.save();
      c.setLineDash([6, 4]);
      c.strokeStyle = "rgba(94, 234, 212, 0.24)";
      c.beginPath();
      c.moveTo(FLIGHT_ZONE_X, 12);
      c.lineTo(FLIGHT_ZONE_X, h - 12);
      c.stroke();
      c.restore();
    },
    drawBlock(c, cell) {
      if (cell.destroyed) return;
      const x = cell.x;
      const y = cell.y;
      if (cell.count === 0) {
        c.fillStyle = this.palette[0];
        c.beginPath();
        c.moveTo(x + 2, y - 9);
        c.lineTo(x + 13, y - 9);
        c.lineTo(x + 13, y + 7);
        c.lineTo(x + 11, y + 9);
        c.lineTo(x, y + 9);
        c.lineTo(x, y - 7);
        c.closePath();
        c.fill();
        c.strokeStyle = "rgba(94, 234, 212, 0.18)";
        c.lineWidth = 1;
        c.stroke();
        return;
      }
      const cx = x + 6.5;
      const r = 5.6 + cell.level * 0.55;
      c.fillStyle = this.palette[cell.level];
      drawPolygon(c, cx, y, r, 6, Math.PI / 6);
      c.fill();
      c.strokeStyle = "#5eead4";
      c.lineWidth = 1;
      c.stroke();
      c.fillStyle = "#e0f2fe";
      c.fillRect(cx - 1.5, y - 1.5, 3, 3);
    },
    drawDrop(c, drop, t) {
      const bob = Math.sin(t * 7 + drop.phase) * 2;
      const dy = drop.y + bob;
      c.save();
      c.fillStyle = "#112836";
      c.strokeStyle = "#5eead4";
      c.lineWidth = 1.5;
      drawPolygon(c, drop.x, dy, 6.5, 6, t * 2);
      c.fill();
      c.stroke();
      c.fillStyle = "#38bdf8";
      c.fillRect(drop.x - 1.5, dy - 1.5, 3, 3);
      c.restore();
    },
    drawShot(c, shot) {
      const colors = SHIP_SHOT_COLORS.tactical[shot.shipIdx] || SHIP_SHOT_COLORS.tactical[0];
      const h = Math.max(2, Math.round(shot.width * 0.75));
      c.fillStyle = colors.mid;
      c.fillRect(shot.x - shot.length * 0.4, shot.y - h / 2, shot.length, h);
      c.fillStyle = colors.tip;
      c.fillRect(shot.x + shot.length * 0.35, shot.y - h / 2, 4, h);
    },
  },
  {
    id: "retro",
    name: "Retro CRT",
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

      c.fillStyle = "rgba(57, 255, 20, 0.2)";
      for (let gy = 16; gy < h - 16; gy += 12) {
        c.fillRect(FLIGHT_ZONE_X, gy, 2, 6);
      }
    },
    drawBlock(c, cell, t) {
      if (cell.destroyed) return;
      const x = Math.round(cell.x);
      const y = Math.round(cell.y);
      if (cell.count === 0) {
        c.fillStyle = this.palette[0];
        c.fillRect(x, y - 9, 13, 18);
        c.fillStyle = "rgba(255, 255, 255, 0.18)";
        c.fillRect(x, y - 9, 13, 2);
        c.fillRect(x, y - 9, 2, 18);
        c.fillStyle = "rgba(0, 0, 0, 0.35)";
        c.fillRect(x, y + 7, 13, 2);
        c.fillRect(x + 11, y - 9, 2, 18);
        return;
      }
      const p = 2;
      const ox = x + 1;
      const oy = y - 6;
      const frame = Math.floor(t * 3 + cell.col) % 2;
      c.fillStyle = this.palette[cell.level];
      c.fillRect(ox + p, oy, 4 * p, p);
      c.fillRect(ox, oy + p, 6 * p, 2 * p);
      c.fillRect(ox + p, oy + 3 * p, 4 * p, p);
      if (frame === 0) {
        c.fillRect(ox, oy + 4 * p, p, p);
        c.fillRect(ox + 5 * p, oy + 4 * p, p, p);
      } else {
        c.fillRect(ox + p, oy + 4 * p, p, p);
        c.fillRect(ox + 4 * p, oy + 4 * p, p, p);
      }
      c.fillStyle = "#060b06";
      c.fillRect(ox + p, oy + p, p, p);
      c.fillRect(ox + 4 * p, oy + p, p, p);
    },
    drawDrop(c, drop, t) {
      const dx = Math.round(drop.x);
      const dy = Math.round(drop.y);
      const blink = Math.floor(t * 10 + drop.phase) % 2 === 0;
      c.fillStyle = blink ? "#ffb000" : "#39ff14";
      c.fillRect(dx - 4, dy - 4, 8, 8);
      c.fillStyle = "#ffffff";
      c.fillRect(dx - 2, dy - 2, 4, 4);
    },
    drawShot(c, shot) {
      const colors = SHIP_SHOT_COLORS.retro[shot.shipIdx] || SHIP_SHOT_COLORS.retro[0];
      const sx = Math.round(shot.x);
      const sy = Math.round(shot.y);
      const h = shot.shipIdx === 1 ? 4 : 3;
      const w = Math.round(shot.length * 0.72);
      c.fillStyle = colors.mid;
      c.fillRect(sx, sy - Math.floor(h / 2), w, h);
      c.fillStyle = colors.tip;
      c.fillRect(sx + w - 4, sy - 1, 4, 2);
    },
  },
  {
    id: "minimal",
    name: "Minimal Sci-Fi",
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

      c.strokeStyle = "rgba(148, 163, 184, 0.12)";
      c.beginPath();
      c.moveTo(FLIGHT_ZONE_X, 20);
      c.lineTo(FLIGHT_ZONE_X, h - 20);
      c.stroke();
    },
    drawBlock(c, cell) {
      if (cell.destroyed) return;
      const x = cell.x;
      const y = cell.y;
      if (cell.count === 0) {
        c.fillStyle = this.palette[0];
        roundRectPath(c, x + 0.5, y - 8.5, 12, 17, 4);
        c.fill();
        return;
      }
      const cx = x + 6.5;
      const r = 3.8 + cell.level * 0.6;
      c.save();
      c.strokeStyle = "rgba(125, 211, 252, 0.45)";
      c.lineWidth = 1;
      c.beginPath();
      c.arc(cx, y, r + 2.3, 0, Math.PI * 2);
      c.stroke();

      c.fillStyle = this.palette[cell.level];
      c.beginPath();
      c.arc(cx, y, r, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = "rgba(255, 255, 255, 0.55)";
      c.beginPath();
      c.arc(cx - r * 0.3, y - r * 0.3, r * 0.3, 0, Math.PI * 2);
      c.fill();
      c.restore();
    },
    drawDrop(c, drop, t) {
      const bob = Math.sin(t * 6 + drop.phase) * 2;
      const dy = drop.y + bob;
      c.save();
      c.strokeStyle = "rgba(125, 211, 252, 0.65)";
      c.lineWidth = 1.4;
      c.beginPath();
      c.arc(drop.x, dy, 6.2, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = "#e0f2fe";
      c.beginPath();
      c.arc(drop.x, dy, 3.1, 0, Math.PI * 2);
      c.fill();
      c.restore();
    },
    drawShot(c, shot) {
      const colors = SHIP_SHOT_COLORS.minimal[shot.shipIdx] || SHIP_SHOT_COLORS.minimal[0];
      const grad = c.createLinearGradient(shot.x - shot.length, shot.y, shot.x + 6, shot.y);
      grad.addColorStop(0, "rgba(0, 0, 0, 0)");
      grad.addColorStop(0.6, colors.mid);
      grad.addColorStop(1, colors.tip);
      c.strokeStyle = grad;
      c.lineWidth = shot.width * 0.9;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(shot.x - shot.length, shot.y);
      c.lineTo(shot.x + 6, shot.y);
      c.stroke();
    },
  },
];

let themeIndex = 0;
let shipIndex = 0;
let barrelToggle = 0;
let shipX = 48;
let shipY = rowY(3);
let shipRecoil = 0;
let cells = [];
let shots = [];
let drops = [];
let particles = [];
let popups = [];
let score = 0;
let running = false;
let roundStart = 0;
let elapsedMs = 0;
let previousFrame = performance.now();
let lastShot = 0;

// Continuous input state so all 4 directions & fire work smoothly together
const keysHeld = { up: false, down: false, left: false, right: false, fire: false };

function activeTheme() {
  return THEMES[themeIndex];
}

function activeShipSpec() {
  return SHIP_SPECS[shipIndex] || SHIP_SPECS[0];
}

function renderShipPreviews() {
  const theme = activeTheme();
  const shipList = SHIPS[theme.id] || SHIPS.neon;
  shipButtons.forEach((btn, idx) => {
    btn.classList.toggle("is-active", idx === shipIndex);
    const previewCanvas = btn.querySelector("canvas");
    const pctx = previewCanvas.getContext("2d");
    pctx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
    pctx.save();
    pctx.translate(24, 14);
    pctx.scale(0.82, 0.82);
    shipList[idx](pctx, 0, 0, 1.2, 0);
    pctx.restore();
  });
}

function selectShip(index, persist = true) {
  shipIndex = ((index % 3) + 3) % 3;
  barrelToggle = 0;
  renderShipPreviews();
  if (persist) {
    try {
      localStorage.setItem(SHIP_STORAGE_KEY, String(shipIndex));
    } catch {
      // Ignore storage errors
    }
  }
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
  renderShipPreviews();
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
  scoreEl.textContent = score.toLocaleString();
  timeEl.textContent = formatTime(elapsedMs);
}

function spawnParticles(x, y, countMultiplier = 1) {
  const theme = activeTheme();
  const count = Math.round((theme.id === "retro" ? 7 : 10) * countMultiplier);
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
    const speed = 35 + Math.random() * 120;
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

function spawnPopup(x, y, text, color) {
  popups.push({ x, y, text, color, life: 0.65, maxLife: 0.65 });
}

function tryFire(now) {
  const spec = activeShipSpec();
  if (!running || now - lastShot < spec.cooldown) return;
  lastShot = now;
  shipRecoil = 3.5;
  const barrelOffset = spec.barrels[barrelToggle % spec.barrels.length];
  barrelToggle++;
  const shotY = Math.max(SHIP_MIN_Y - 8, Math.min(SHIP_MAX_Y + 8, shipY + barrelOffset));
  shots.push({
    x: shipX + 21,
    y: shotY,
    shipIdx: shipIndex,
    width: spec.width,
    length: spec.length,
  });
}

function draw(now) {
  const t = now / 1000;
  const theme = activeTheme();

  theme.drawBackground(ctx, canvas.width, canvas.height, t);

  for (const cell of cells) {
    theme.drawBlock(ctx, cell, t);
  }

  for (const drop of drops) {
    theme.drawDrop(ctx, drop, t);
  }

  for (const shot of shots) {
    theme.drawShot(ctx, shot, t);
  }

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

  for (const pop of popups) {
    const alpha = Math.max(0, pop.life / pop.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = "700 12px ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
  }

  const shipList = SHIPS[theme.id] || SHIPS.neon;
  const drawShip = shipList[shipIndex] || shipList[0];
  drawShip(ctx, shipX, shipY, t, shipRecoil);
}

function startRound() {
  if (!cells.length) return;
  for (const cell of cells) cell.destroyed = false;
  shots = [];
  drops = [];
  particles = [];
  popups = [];
  shipX = 48;
  shipY = rowY(3);
  score = 0;
  elapsedMs = 0;
  roundStart = performance.now();
  lastShot = -Infinity;
  winBannerEl.hidden = true;
  startBtn.textContent = "Restart round";
  running = true;
  statusEl.textContent = "Round in progress";
  updateHud();
}

function tick(now) {
  const delta = Math.min(now - previousFrame, 45) / 1000;
  previousFrame = now;

  if (running) {
    const spec = activeShipSpec();
    const dx = (keysHeld.right ? 1 : 0) - (keysHeld.left ? 1 : 0);
    const dy = (keysHeld.down ? 1 : 0) - (keysHeld.up ? 1 : 0);
    if (dx !== 0) {
      shipX = Math.max(SHIP_MIN_X, Math.min(SHIP_MAX_X, shipX + dx * spec.speedX * delta));
    }
    if (dy !== 0) {
      shipY = Math.max(SHIP_MIN_Y, Math.min(SHIP_MAX_Y, shipY + dy * spec.speedY * delta));
    }
    if (keysHeld.fire) {
      tryFire(now);
    }
  }
  shipRecoil = Math.max(0, shipRecoil - delta * 30);

  for (const p of particles) {
    p.x += p.vx * delta;
    p.y += p.vy * delta;
    p.life -= delta;
  }
  particles = particles.filter(p => p.life > 0);

  for (const pop of popups) {
    pop.y -= 28 * delta;
    pop.life -= delta;
  }
  popups = popups.filter(pop => pop.life > 0);

  if (running) {
    elapsedMs = now - roundStart;

    for (const shot of shots) {
      const nextX = shot.x + delta * SHOT_SPEED_X;
      const target = cells.find(
        cell => !cell.destroyed &&
          Math.abs(shot.y - cell.y) <= 11.5 &&
          cell.x + 13 >= shot.x - 4 && cell.x <= nextX + 4
      );
      if (target) {
        target.destroyed = true;
        shot.x = canvas.width + 40;
        const pts = target.count > 0 ? target.count : 1;
        score += pts;
        spawnParticles(target.x + 6, target.y, target.count > 0 ? 1.35 : 0.85);
        spawnPopup(
          target.x + 6,
          target.y - 8,
          `+${pts}`,
          target.count > 0 ? "#fde047" : "#94a3b8"
        );
        if (target.count > 0) {
          drops.push({
            x: target.x + 6,
            y: target.y,
            value: target.count,
            phase: Math.random() * Math.PI * 2,
            collected: false,
          });
        }
      } else {
        shot.x = nextX;
      }
    }
    shots = shots.filter(shot => shot.x < canvas.width);

    for (const drop of drops) {
      drop.x -= DROP_SPEED_X * delta;
      if (Math.abs(drop.x - shipX) < 25 && Math.abs(drop.y - shipY) < 23) {
        drop.collected = true;
        score += drop.value;
        spawnParticles(drop.x, drop.y, 1.2);
        spawnPopup(shipX + 8, shipY - 16, `+${drop.value} BONUS`, "#5eead4");
      }
    }
    drops = drops.filter(drop => !drop.collected && drop.x > -20);

    updateHud();

    const allCleared = cells.length > 0 && cells.every(cell => cell.destroyed);
    if (allCleared && drops.length === 0) {
      running = false;
      const formattedScore = score.toLocaleString();
      statusEl.textContent = `WIN · SCORE = ${formattedScore}`;
      winScoreEl.textContent = `SCORE = ${formattedScore}`;
      winSubEl.textContent = `Cleared in ${formatTime(elapsedMs)}`;
      winBannerEl.hidden = false;
      startBtn.textContent = "Play again";
    }
  }

  draw(now);
  requestAnimationFrame(tick);
}

startBtn.addEventListener("click", startRound);
winReplayBtn.addEventListener("click", startRound);
themeToggleBtn.addEventListener("click", cycleTheme);

shipButtons.forEach(btn => {
  btn.addEventListener("click", () => selectShip(Number(btn.dataset.ship), true));
});

// Continuous press-and-hold support for on-screen buttons
for (const button of document.querySelectorAll("[data-hold]")) {
  const action = button.dataset.hold;
  const startHold = event => {
    event.preventDefault();
    keysHeld[action] = true;
    if (action === "fire") tryFire(performance.now());
  };
  const endHold = () => {
    keysHeld[action] = false;
  };
  button.addEventListener("pointerdown", startHold);
  button.addEventListener("pointerup", endHold);
  button.addEventListener("pointerleave", endHold);
  button.addEventListener("pointercancel", endHold);
}

window.addEventListener("keydown", event => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.code === "KeyT") {
    cycleTheme();
    return;
  }
  if (event.code === "Digit1") { selectShip(0, true); return; }
  if (event.code === "Digit2") { selectShip(1, true); return; }
  if (event.code === "Digit3") { selectShip(2, true); return; }

  if (event.code === "ArrowUp" || event.code === "KeyW") {
    event.preventDefault();
    keysHeld.up = true;
  } else if (event.code === "ArrowDown" || event.code === "KeyS") {
    event.preventDefault();
    keysHeld.down = true;
  } else if (event.code === "ArrowLeft" || event.code === "KeyA") {
    event.preventDefault();
    keysHeld.left = true;
  } else if (event.code === "ArrowRight" || event.code === "KeyD") {
    event.preventDefault();
    keysHeld.right = true;
  } else if (event.code === "Space") {
    event.preventDefault();
    keysHeld.fire = true;
    tryFire(performance.now());
  }
});

window.addEventListener("keyup", event => {
  if (event.code === "ArrowUp" || event.code === "KeyW") keysHeld.up = false;
  if (event.code === "ArrowDown" || event.code === "KeyS") keysHeld.down = false;
  if (event.code === "ArrowLeft" || event.code === "KeyA") keysHeld.left = false;
  if (event.code === "ArrowRight" || event.code === "KeyD") keysHeld.right = false;
  if (event.code === "Space") keysHeld.fire = false;
});

window.addEventListener("blur", () => {
  keysHeld.up = keysHeld.down = keysHeld.left = keysHeld.right = keysHeld.fire = false;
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
  let savedTheme = null;
  let savedShip = null;
  try {
    savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    savedShip = localStorage.getItem(SHIP_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  const initialTheme = Math.max(0, THEMES.findIndex(t => t.id === savedTheme));
  const initialShip = savedShip !== null ? Number(savedShip) : 0;
  shipIndex = Number.isInteger(initialShip) ? ((initialShip % 3) + 3) % 3 : 0;
  applyTheme(initialTheme, false);

  const response = await fetch("./contributions.json", { cache: "no-cache" });
  if (!response.ok) throw new Error("Contribution calendar unavailable");
  const { cells: calendar, asOf, counterUrl } = await response.json();
  cells = calendar.map(([col, r, count, level]) => ({
    col, x: columnX(col), y: rowY(r), row: r, count, level, destroyed: false,
  }));
  startBtn.disabled = !cells.length;
  statusEl.textContent = cells.length
    ? `Calendar updated ${asOf} · Ready to launch.`
    : "No calendar squares available.";
  updateHud();
  void countVisit(counterUrl);
}

requestAnimationFrame(tick);

load().catch(error => {
  console.error(error);
  statusEl.textContent = "The contribution calendar is temporarily unavailable.";
});
