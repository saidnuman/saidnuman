const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");
const status = document.querySelector("#status");
const start = document.querySelector("#start");
const visitors = document.querySelector("#visitors");
const palette = ["#25334b", "#14564e", "#147d70", "#23b29d", "#69eac7"];
const rowY = row => 29 + row * 29;
const columnX = col => 66 + col * 16;
let row = 3;
let cells = [];
let shots = [];
let cleared = 0;
let remaining = 0;
let running = false;
let previousFrame = 0;
let lastShot = 0;

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (const cell of cells) {
    ctx.fillStyle = palette[cell.level];
    if (cell.destroyed) {
      ctx.globalAlpha = .25;
      ctx.strokeStyle = palette[0];
      ctx.strokeRect(cell.x + 3, cell.y - 4, 7, 8);
      ctx.globalAlpha = 1;
      continue;
    }
    ctx.fillRect(cell.x, cell.y - 8, 12, 16);
  }
  ctx.fillStyle = "#9af3db";
  ctx.beginPath();
  ctx.moveTo(20, rowY(row) - 9);
  ctx.lineTo(48, rowY(row));
  ctx.lineTo(20, rowY(row) + 9);
  ctx.lineTo(26, rowY(row));
  ctx.fill();
  ctx.fillStyle = "#fff5ba";
  for (const shot of shots) ctx.fillRect(shot.x, rowY(shot.row) - 1, 9, 2);
}

function frame(now) {
  if (!running) return;
  const delta = Math.min(now - previousFrame, 45) / 1000;
  previousFrame = now;
  for (const shot of shots) {
    const nextX = shot.x + delta * 600;
    const target = cells.find(cell => cell.row === shot.row && cell.count === 0 &&
      !cell.destroyed && cell.x >= shot.x && cell.x <= nextX);
    if (target) {
      target.destroyed = true;
      shot.x = canvas.width;
      cleared++;
      remaining--;
    } else {
      shot.x = nextX;
    }
  }
  shots = shots.filter(shot => shot.x < canvas.width);
  if (!remaining) {
    running = false;
    status.textContent = `Sector cleared. ${cleared} empty squares removed.`;
    start.textContent = "Play again";
  }
  draw();
  if (running) requestAnimationFrame(frame);
}

function move(direction) {
  if (running) row = Math.max(0, Math.min(6, row + direction));
}

function fire() {
  const now = performance.now();
  if (!running || now - lastShot < 85) return;
  lastShot = now;
  shots.push({ x: 48, row });
}

start.addEventListener("click", () => {
  if (!cells.some(cell => cell.count === 0)) return;
  const wasRunning = running;
  for (const cell of cells) cell.destroyed = false;
  shots = [];
  row = 3;
  cleared = 0;
  remaining = cells.filter(cell => cell.count === 0).length;
  lastShot = -Infinity;
  start.textContent = "Restart round";
  running = true;
  previousFrame = performance.now();
  status.textContent = "Round in progress";
  draw();
  if (!wasRunning) requestAnimationFrame(frame);
});

for (const button of document.querySelectorAll("[data-move]")) {
  button.addEventListener("click", () => move(Number(button.dataset.move)));
}
document.querySelector("#fire").addEventListener("click", fire);
window.addEventListener("keydown", event => {
  if (!running) return;
  if (event.code === "ArrowUp" || event.code === "ArrowDown") {
    event.preventDefault();
    move(event.code === "ArrowUp" ? -1 : 1);
  }
  if (event.code === "Space") {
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
      visitors.textContent = `Unique arcade browsers · ${unique.toLocaleString()}`;
      visitors.hidden = false;
    }
  } catch (error) {
    console.warn("Arcade visitor counter unavailable", error);
  }
}

async function load() {
  const response = await fetch("./contributions.json", { cache: "no-cache" });
  if (!response.ok) throw new Error("Contribution calendar unavailable");
  const { cells: calendar, asOf, counterUrl } = await response.json();
  cells = calendar.map(([col, row, count, level]) => ({
    x: columnX(col), y: rowY(row), row, count, level, destroyed: false,
  }));
  remaining = cells.filter(cell => cell.count === 0).length;
  start.disabled = !remaining;
  status.textContent = remaining ? `Calendar updated ${asOf}. ${remaining} empty squares.`
    : "Every square is an active day.";
  draw();
  void countVisit(counterUrl);
}

load().catch(error => {
  console.error(error);
  status.textContent = "The contribution calendar is temporarily unavailable.";
});
