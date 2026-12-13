"""Render an arcade preview and activity chart from GitHub's contribution data."""
from collections import deque
from datetime import timedelta
from html import escape
import json
import os
from random import Random
from urllib.error import URLError
from urllib.request import Request, urlopen

# GitHub Dark theme palette paired with Retro CRT styling
LEVELS = ("#161b22", "#0e4429", "#006d32", "#26a641", "#39d353")
WEAPON_COLORS = {
    "plasma": ("#39d353", "#56d364", "#dcffe4"),
    "triple": ("#58a6ff", "#79c0ff", "#f0f6fc"),
    "overdrive": ("#e3b341", "#f0883e", "#fff8c5"),
}
QUERY = """
query($login: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $login) {
    contributionsCollection(from: $from, to: $to) {
      contributionCalendar {
        weeks {
          contributionDays { date contributionCount contributionLevel weekday }
        }
      }
    }
  }
}
"""


def get_contributions(login, start, today):
    token = os.environ.get("CONTRIBUTIONS_TOKEN") or os.environ["GITHUB_TOKEN"]
    variables = {"login": login, "from": f"{start}T00:00:00Z",
                 "to": f"{today + timedelta(days=1)}T00:00:00Z"}
    request = Request(
        "https://api.github.com/graphql",
        data=json.dumps({"query": QUERY, "variables": variables}).encode(),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json",
                 "User-Agent": f"{login}-profile"},
    )
    with urlopen(request, timeout=30) as response:
        payload = json.load(response)
    if payload.get("errors") or not payload.get("data", {}).get("user"):
        raise RuntimeError(f"GitHub contributions unavailable: {payload.get('errors', [])}")
    return payload["data"]["user"]["contributionsCollection"]


def write_svg(path, width, height, title, content, defs="", raw=False):
    if raw:
        body = f'{defs}{content}'
    else:
        body = (
            f'{defs}<rect width="{width}" height="{height}" rx="14" fill="#0d1117"/>'
            f'<g font-family="monospace">{content}</g>'
        )
    path.write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" role="img">'
        f'<title>{escape(title)}</title>{body}</svg>\n',
        encoding="utf-8",
    )


def text(x, y, value, size=15, align="start", fill="#e6edf3"):
    return (f'<text x="{x}" y="{y}" font-size="{size}" text-anchor="{align}" '
            f'fill="{fill}">{escape(str(value))}</text>')


def _fmt_kt(times):
    """Ensure strictly valid monotonic keyTimes starting at 0 and ending at 1."""
    clamped = [max(0.0, min(1.0, t)) for t in times]
    clamped[0] = 0.0
    clamped[-1] = 1.0
    for i in range(1, len(clamped) - 1):
        if clamped[i] <= clamped[i - 1]:
            clamped[i] = min(1.0 - 1e-5 * (len(clamped) - 1 - i), clamped[i - 1] + 1e-5)
    return ";".join(f"{t:.5f}" for t in clamped)


def firing_route(cells, seed):
    rows = [deque() for _ in range(7)]
    for col, row, count, _ in sorted(cells):
        if count == 0:
            rows[row].append(col)
    random = Random(seed)
    row = 3
    time = 0.70
    volley = 0
    while any(rows):
        available = [candidate for candidate, targets in enumerate(rows) if targets]
        nearby = [candidate for candidate in available if 0 < abs(candidate - row) <= 2]
        if nearby:
            available = nearby
        elif row in available:
            available = [row]
        target = random.choice(available)
        time += 0.115 * abs(target - row)
        row = target
        volley += 1

        neighbors = [r for r in (row - 1, row + 1) if 0 <= r < 7 and rows[r]]
        if len(rows[row]) >= 4 and volley % 11 == 0:
            count = min(len(rows[row]), random.randint(4, 5))
            targets = [rows[row].popleft() for _ in range(count)]
            yield ("overdrive", time, row, targets)
            time += 0.55
        elif neighbors and volley % 6 == 0:
            for _ in range(2):
                if not rows[row]:
                    break
                cur_neighbors = [r for r in (row - 1, row + 1) if 0 <= r < 7 and rows[r]]
                if not cur_neighbors:
                    break
                burst = [(row, rows[row].popleft())]
                for nr in cur_neighbors:
                    if rows[nr]:
                        burst.append((nr, rows[nr].popleft()))
                yield ("triple", time, row, burst)
                time += 0.34
        else:
            for _ in range(random.randint(3, 5)):
                if not rows[row]:
                    break
                yield ("plasma", time, row, [(row, rows[row].popleft())])
                time += 0.145
            time += 0.12


def _starfield(seed, height=176):
    rng = Random(f"gh-dark-stars-{seed}")
    far = []
    near = []
    for _ in range(34):
        sx = rng.randint(4, 996)
        sy = rng.randint(6, height - 6)
        s = rng.choice((1.2, 1.6))
        op = rng.choice(("0.18", "0.28", "0.40"))
        far.append(f'<rect x="{sx}" y="{sy}" width="{s}" height="{s}" fill="#8b949e" opacity="{op}"/>')
    for _ in range(18):
        sx = rng.randint(4, 996)
        sy = rng.randint(8, height - 8)
        color = rng.choice(("#58a6ff", "#39d353", "#e6edf3", "#e3b341"))
        s = rng.choice((1.5, 2.0))
        near.append(f'<rect x="{sx}" y="{sy}" width="{s}" height="{s}" fill="{color}" opacity="0.52"/>')
    for _ in range(5):
        sx = rng.randint(20, 960)
        sy = rng.randint(16, height - 16)
        w = rng.randint(10, 22)
        color = rng.choice(("#58a6ff", "#39d353"))
        near.append(f'<rect x="{sx}" y="{sy}" width="{w}" height="1.2" fill="{color}" opacity="0.20"/>')
    far_str = "".join(far)
    near_str = "".join(near)
    return (
        f'<g><g>{far_str}</g><g transform="translate(1000 0)">{far_str}</g>'
        f'<animateTransform attributeName="transform" type="translate" from="0 0" to="-1000 0" '
        f'dur="42s" repeatCount="indefinite"/></g>'
        f'<g><g>{near_str}</g><g transform="translate(1000 0)">{near_str}</g>'
        f'<animateTransform attributeName="transform" type="translate" from="0 0" to="-1000 0" '
        f'dur="20s" repeatCount="indefinite"/></g>'
    )


def _explosion(cx, cy, hit_time, mode, total_dur):
    glow, mid, tip = WEAPON_COLORS[mode]
    ring_r = "15" if mode == "overdrive" else ("12" if mode == "triple" else "9.5")
    edur = 0.44 if mode == "overdrive" else 0.34
    t0 = hit_time / total_dur
    t1 = min(0.995, (hit_time + edur) / total_dur)
    t_flash = min(0.995, (hit_time + 0.16) / total_dur)
    eps = 1e-4

    kt_exp = _fmt_kt([0.0, max(eps, t0 - eps), t0, t1, min(0.999, t1 + eps), 1.0])
    kt_fl = _fmt_kt([0.0, max(eps, t0 - eps), t0, t_flash, min(0.999, t_flash + eps), 1.0])

    ring = (
        f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="2" fill="none" stroke="{mid}" stroke-width="1.6" opacity="0">'
        f'<animate attributeName="r" values="2;2;2;{ring_r};{ring_r};2" keyTimes="{kt_exp}" dur="{total_dur:.2f}s" repeatCount="indefinite"/>'
        f'<animate attributeName="opacity" values="0;0;0.95;0;0;0" keyTimes="{kt_exp}" dur="{total_dur:.2f}s" repeatCount="indefinite"/>'
        f'</circle>'
    )
    sparks = (
        f'<g transform="translate({cx:.1f} {cy:.1f})">'
        f'<g stroke="{glow}" stroke-width="1.4" stroke-linecap="square" opacity="0">'
        f'<path d="M-2 -2l-4 -3M2 -2l4 -3M-2 2l-4 3M2 2l4 3"/>'
        f'<animate attributeName="opacity" values="0;0;0.95;0;0;0" keyTimes="{kt_exp}" dur="{total_dur:.2f}s" repeatCount="indefinite"/>'
        f'<animateTransform attributeName="transform" type="scale" values="0.4;0.4;0.4;1.5;1.5;0.4" '
        f'keyTimes="{kt_exp}" dur="{total_dur:.2f}s" repeatCount="indefinite"/>'
        f'</g></g>'
    )
    flash = (
        f'<rect x="{cx - 4:.1f}" y="{cy - 4:.1f}" width="8" height="8" rx="1" fill="{tip}" opacity="0">'
        f'<animate attributeName="opacity" values="0;0;0.95;0;0;0" keyTimes="{kt_fl}" dur="{total_dur:.2f}s" repeatCount="indefinite"/>'
        f'</rect>'
    )
    return flash + ring + sparks


def arcade_play_button(path):
    """Render a standalone GitHub Dark + Retro CRT PLAY button SVG."""
    defs = (
        '<defs>'
        '<linearGradient id="pbg" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0%" stop-color="#1f6feb" stop-opacity="0.24"/>'
        '<stop offset="100%" stop-color="#161b22"/>'
        '</linearGradient>'
        '<linearGradient id="pbrd" x1="0" y1="0" x2="1" y2="0">'
        '<stop offset="0%" stop-color="#58a6ff"/>'
        '<stop offset="100%" stop-color="#39d353"/>'
        '</linearGradient>'
        '<pattern id="pscan" width="4" height="3" patternUnits="userSpaceOnUse">'
        '<rect width="4" height="1" fill="#010409" opacity="0.22"/>'
        '</pattern>'
        '<filter id="pglw" x="-20%" y="-20%" width="140%" height="140%">'
        '<feGaussianBlur stdDeviation="1.8" result="b"/>'
        '<feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>'
        '</filter>'
        '</defs>'
    )
    body = (
        '<rect x="1.5" y="1.5" width="177" height="39" rx="9" fill="#0d1117"/>'
        '<rect x="1.5" y="1.5" width="177" height="39" rx="9" fill="url(#pbg)"/>'
        '<rect x="1.5" y="1.5" width="177" height="39" rx="9" fill="url(#pscan)"/>'
        '<rect x="1.5" y="1.5" width="177" height="39" rx="9" fill="none" stroke="url(#pbrd)" stroke-width="1.5" filter="url(#pglw)">'
        '<animate attributeName="stroke-opacity" values="0.6;1;0.6" dur="1.8s" repeatCount="indefinite"/>'
        '</rect>'
        '<circle cx="30" cy="21" r="3.5" fill="#39d353" filter="url(#pglw)">'
        '<animate attributeName="opacity" values="1;0.3;1" dur="1.5s" repeatCount="indefinite"/>'
        '</circle>'
        '<text x="98" y="25.5" font-family="ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace" '
        'font-size="14" font-weight="700" text-anchor="middle" letter-spacing="1.6" fill="#f0f6fc">PLAY ▶</text>'
    )
    write_svg(path, 180, 42, "Play Contribution Arcade", body, defs=defs, raw=True)


def arcade_preview(path, cells, seed):
    height = 176
    y_base = 24
    defs = (
        '<defs>'
        f'<clipPath id="f"><rect width="1000" height="{height}" rx="14"/></clipPath>'
        '<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0%" stop-color="#0d1117"/>'
        '<stop offset="55%" stop-color="#111722"/>'
        '<stop offset="100%" stop-color="#0b0f14"/>'
        '</linearGradient>'
        '<radialGradient id="crt" cx="50%" cy="50%" r="68%">'
        '<stop offset="0%" stop-color="#39d353" stop-opacity="0.07"/>'
        '<stop offset="72%" stop-color="#0d1117" stop-opacity="0"/>'
        '<stop offset="100%" stop-color="#010409" stop-opacity="0.48"/>'
        '</radialGradient>'
        '<linearGradient id="sweep" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0%" stop-color="#58a6ff" stop-opacity="0"/>'
        '<stop offset="50%" stop-color="#58a6ff" stop-opacity="0.06"/>'
        '<stop offset="100%" stop-color="#58a6ff" stop-opacity="0"/>'
        '</linearGradient>'
        '<linearGradient id="brd" x1="0" y1="0" x2="1" y2="0">'
        '<stop offset="0%" stop-color="#30363d"/>'
        '<stop offset="50%" stop-color="#58a6ff" stop-opacity="0.55"/>'
        '<stop offset="100%" stop-color="#39d353" stop-opacity="0.60"/>'
        '</linearGradient>'
        '<linearGradient id="hull" x1="0" y1="0" x2="1" y2="0">'
        '<stop offset="0%" stop-color="#1f6feb"/>'
        '<stop offset="65%" stop-color="#58a6ff"/>'
        '<stop offset="100%" stop-color="#f0f6fc"/>'
        '</linearGradient>'
        '<linearGradient id="flame" x1="1" y1="0" x2="0" y2="0">'
        '<stop offset="0%" stop-color="#f0f6fc"/>'
        '<stop offset="45%" stop-color="#58a6ff"/>'
        '<stop offset="100%" stop-color="#39d353" stop-opacity="0"/>'
        '</linearGradient>'
        '<pattern id="scan" width="4" height="3" patternUnits="userSpaceOnUse">'
        '<rect width="4" height="1" fill="#010409" opacity="0.24"/>'
        '</pattern>'
        '<filter id="glw" x="-30%" y="-30%" width="160%" height="160%">'
        '<feGaussianBlur stdDeviation="2.0" result="b"/>'
        '<feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>'
        '</filter>'
        '</defs>'
    )

    bg_layer = (
        f'<rect width="1000" height="{height}" fill="url(#bg)"/>'
        f'{_starfield(seed, height)}'
        f'<rect width="1000" height="{height}" fill="url(#crt)"/>'
        f'<rect x="0" y="-36" width="1000" height="36" fill="url(#sweep)">'
        f'<animateTransform attributeName="transform" type="translate" from="0 0" to="0 {height + 36}" '
        f'dur="7.5s" repeatCount="indefinite"/></rect>'
        f'<line x1="68" y1="18" x2="68" y2="{height - 18}" stroke="#30363d" stroke-opacity="0.9" '
        f'stroke-width="1" stroke-dasharray="3 5"/>'
    )

    route = list(firing_route(cells, seed))
    hits = {}
    motion = [(0.0, 3)]
    previous_shot = 0.0
    raw_shots = []
    max_event_t = 1.0

    for mode, fired, ship_row, targets in route:
        if ship_row != motion[-1][1]:
            travel = 0.115 * abs(ship_row - motion[-1][1])
            motion.append((max(previous_shot, fired - travel), motion[-1][1]))
            motion.append((fired, ship_row))
        previous_shot = fired

        ship_y = y_base + 6.5 + ship_row * 19
        if mode == "overdrive":
            max_col = max(targets)
            end_x = 79 + max_col * 16 + 10
            beam_len = end_x - 54
            beam_dur = max(0.32, beam_len / 900)
            for col in targets:
                tx = 79 + col * 16
                hit_t = fired + (tx - 54) / 900
                hits[col, ship_row] = (hit_t, "overdrive")
                max_event_t = max(max_event_t, hit_t + 0.45)
            raw_shots.append(("overdrive", fired, beam_dur, ship_y, end_x))
        elif mode == "triple":
            for target_row, col in targets:
                tx = 79 + col * 16
                ty = y_base + 6.5 + target_row * 19
                dist = ((tx - 54) ** 2 + (ty - ship_y) ** 2) ** 0.5
                flight = max(0.08, dist / 460)
                hit_t = fired + flight
                hits[col, target_row] = (hit_t, "triple")
                max_event_t = max(max_event_t, hit_t + 0.35)
                raw_shots.append(("triple", fired, flight, ship_y, tx - 54, ty - ship_y))
        else:
            target_row, col = targets[0]
            tx = 79 + col * 16
            ty = y_base + 6.5 + target_row * 19
            flight = max(0.08, (tx - 54) / 480)
            hit_t = fired + flight
            hits[col, target_row] = (hit_t, "plasma")
            max_event_t = max(max_event_t, hit_t + 0.35)
            raw_shots.append(("plasma", fired, flight, ty, tx - 54))

    hold_end = max_event_t + 3.5
    total_dur = hold_end + 1.0
    eps = 1e-4

    projectiles = []
    for shot in raw_shots:
        mode = shot[0]
        glow, mid, tip = WEAPON_COLORS[mode]
        if mode == "overdrive":
            _, fired, beam_dur, ship_y, end_x = shot
            t0 = fired / total_dur
            t1 = (fired + beam_dur) / total_dur
            t2 = min(0.995, (fired + beam_dur + 0.14) / total_dur)
            kt = _fmt_kt([0.0, max(eps, t0 - eps), t0, t1, t2, 1.0])
            projectiles.append(
                f'<g opacity="0">'
                f'<line x1="54" y1="{ship_y:.1f}" x2="{end_x}" y2="{ship_y:.1f}" '
                f'stroke="{glow}" stroke-width="6.5" stroke-linecap="square" opacity="0.48"/>'
                f'<line x1="54" y1="{ship_y:.1f}" x2="{end_x}" y2="{ship_y:.1f}" '
                f'stroke="{tip}" stroke-width="2.2" stroke-linecap="square"/>'
                f'<animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="{kt}" '
                f'dur="{total_dur:.2f}s" repeatCount="indefinite"/>'
                f'</g>'
            )
        elif mode == "triple":
            _, fired, flight, ship_y, dx, dy = shot
            t0 = fired / total_dur
            t1 = (fired + flight) / total_dur
            kt_op = _fmt_kt([0.0, max(eps, t0 - eps), t0, t1, min(0.999, t1 + eps), 1.0])
            kt_mv = _fmt_kt([0.0, t0, t1, 1.0])
            projectiles.append(
                f'<g opacity="0">'
                f'<rect x="48" y="{ship_y - 2:.1f}" width="11" height="4" rx="1" fill="{glow}" opacity="0.6"/>'
                f'<rect x="50" y="{ship_y - 1:.1f}" width="9" height="2" fill="{tip}"/>'
                f'<animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="{kt_op}" '
                f'dur="{total_dur:.2f}s" repeatCount="indefinite"/>'
                f'<animateTransform attributeName="transform" type="translate" '
                f'values="0 0;0 0;{dx:.1f} {dy:.1f};{dx:.1f} {dy:.1f}" keyTimes="{kt_mv}" '
                f'dur="{total_dur:.2f}s" repeatCount="indefinite"/>'
                f'</g>'
            )
        else:
            _, fired, flight, ty, dx = shot
            t0 = fired / total_dur
            t1 = (fired + flight) / total_dur
            kt_op = _fmt_kt([0.0, max(eps, t0 - eps), t0, t1, min(0.999, t1 + eps), 1.0])
            kt_mv = _fmt_kt([0.0, t0, t1, 1.0])
            projectiles.append(
                f'<g opacity="0">'
                f'<line x1="48" y1="{ty - 2.2:.1f}" x2="58" y2="{ty - 2.2:.1f}" stroke="{glow}" stroke-width="2.2"/>'
                f'<line x1="48" y1="{ty + 2.2:.1f}" x2="58" y2="{ty + 2.2:.1f}" stroke="{tip}" stroke-width="1.6"/>'
                f'<animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="{kt_op}" '
                f'dur="{total_dur:.2f}s" repeatCount="indefinite"/>'
                f'<animateTransform attributeName="transform" type="translate" '
                f'values="0 0;0 0;{dx:.1f} 0;{dx:.1f} 0" keyTimes="{kt_mv}" '
                f'dur="{total_dur:.2f}s" repeatCount="indefinite"/>'
                f'</g>'
            )

    grid_parts = []
    explosion_parts = []
    reset_t = hold_end / total_dur
    for col, row, count, level in cells:
        x, y = 79 + col * 16, y_base + row * 19
        hit_info = hits.get((col, row))
        if level == 0:
            if hit_info is not None:
                th = hit_info[0] / total_dur
                kt_cell = _fmt_kt([0.0, max(eps, th - eps), th, reset_t, 1.0])
                shatter = (
                    f'<animate attributeName="opacity" values="1;1;0;0;1" '
                    f'keyTimes="{kt_cell}" dur="{total_dur:.2f}s" repeatCount="indefinite"/>'
                )
                explosion_parts.append(_explosion(x + 6, y + 6.5, hit_info[0], hit_info[1], total_dur))
            else:
                shatter = ""
            grid_parts.append(
                f'<rect x="{x}" y="{y}" width="12" height="13" rx="2" '
                f'fill="{LEVELS[0]}" stroke="#30363d" stroke-width="0.8">{shatter}</rect>'
            )
        else:
            extra = ' filter="url(#glw)"' if level >= 3 else ""
            grid_parts.append(
                f'<rect x="{x}" y="{y}" width="12" height="13" rx="2" fill="{LEVELS[level]}"{extra}/>'
            )
            if level >= 2:
                grid_parts.append(
                    f'<rect x="{x + 2.5}" y="{y + 2}" width="7" height="2" rx="0.8" fill="#dcffe4" opacity="0.35"/>'
                )

    if len(motion) > 1:
        motion.append((hold_end, motion[-1][1]))
        motion.append((total_dur, 3))
        times = _fmt_kt([when / total_dur for when, _ in motion])
        values = ";".join(f"0 {row * 19}" for _, row in motion)
        ship_anim = (
            f'<animateTransform attributeName="transform" type="translate" '
            f'values="{values}" keyTimes="{times}" dur="{total_dur:.2f}s" repeatCount="indefinite"/>'
        )
    else:
        ship_anim = '<set attributeName="transform" to="translate(0 57)"/>'

    sy0 = y_base + 6.5
    ship_layer = (
        f'<g>'
        f'{ship_anim}'
        f'<path d="M23 {sy0 - 3}L10 {sy0}L23 {sy0 + 3}Z" fill="url(#flame)" filter="url(#glw)">'
        f'<animate attributeName="opacity" values="0.6;1;0.72;0.95" dur="0.26s" repeatCount="indefinite"/>'
        f'</path>'
        f'<path d="M20 {sy0 - 11.5}L32 {sy0 - 6.5}L26 {sy0 - 4.5}L18 {sy0 - 8.5}Z" fill="#39d353" opacity="0.92"/>'
        f'<path d="M20 {sy0 + 11.5}L32 {sy0 + 6.5}L26 {sy0 + 4.5}L18 {sy0 + 8.5}Z" fill="#39d353" opacity="0.92"/>'
        f'<path d="M22 {sy0 - 8.5}L54 {sy0}L22 {sy0 + 8.5}L29 {sy0}Z" fill="url(#hull)" stroke="#f0f6fc" stroke-opacity="0.55" stroke-width="0.7" filter="url(#glw)"/>'
        f'<rect x="33" y="{sy0 - 1.8}" width="9" height="3.6" rx="1" fill="#0d1117" stroke="#58a6ff" stroke-width="0.9"/>'
        f'<rect x="35.5" y="{sy0 - 1.0}" width="4.5" height="1.5" fill="#f0f6fc" opacity="0.9"/>'
        f'</g>'
    )

    scanlines_overlay = f'<rect width="1000" height="{height}" fill="url(#scan)"/>'
    border = f'<rect x="1" y="1" width="998" height="{height - 2}" rx="13" fill="none" stroke="url(#brd)" stroke-width="1.2"/>'
    scene = (
        f'<g clip-path="url(#f)">'
        f'{bg_layer}'
        f'{"".join(grid_parts)}'
        f'{"".join(projectiles)}'
        f'{"".join(explosion_parts)}'
        f'{ship_layer}'
        f'{scanlines_overlay}'
        f'</g>{border}'
    )
    write_svg(path, 1000, height, "Gaming preview", scene, defs=defs, raw=True)


def generate(root, login, start, today):
    result = get_contributions(login, start, today)
    levels = {"NONE": 0, "FIRST_QUARTILE": 1, "SECOND_QUARTILE": 2,
              "THIRD_QUARTILE": 3, "FOURTH_QUARTILE": 4}
    weeks = result["contributionCalendar"]["weeks"]
    cells = [
        [column, day["weekday"], day["contributionCount"], levels[day["contributionLevel"]]]
        for column, week in enumerate(weeks)
        for day in week["contributionDays"]
        if str(start) <= day["date"] <= str(today)
    ]
    if not cells:
        raise RuntimeError("GitHub returned an empty contribution calendar")
    counter_url = os.getenv("ARCADE_COUNTER_URL", "").rstrip("/")
    if counter_url and not counter_url.startswith("https://"):
        raise RuntimeError("ARCADE_COUNTER_URL must use HTTPS")
    payload = {"asOf": str(today), "cells": cells, "counterUrl": counter_url}
    (root / "docs" / "contributions.json").write_text(json.dumps(payload) + "\n", encoding="utf-8")
    arcade_preview(root / "assets" / "contribution-arcade.svg", cells, str(today))
    arcade_play_button(root / "assets" / "arcade-play-button.svg")
    badge = root / "assets" / "arcade-visitors.svg"
    if counter_url:
        try:
            with urlopen(counter_url, timeout=10) as response:
                count = json.load(response)["unique"]
            if type(count) is not int or count < 0:
                raise ValueError("Invalid visitor count")
        except (KeyError, TimeoutError, URLError, ValueError) as error:
            print(f"Arcade visitor badge was not refreshed: {error}")
        else:
            write_svg(badge, 310, 36, "Unique arcade browsers",
                      text(12, 24, f"Unique arcade browsers · {count:,}"))
    else:
        badge.unlink(missing_ok=True)
