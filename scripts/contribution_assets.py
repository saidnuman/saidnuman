"""Render an arcade preview and activity chart from GitHub's contribution data."""
from collections import deque
from datetime import timedelta
from html import escape
import json
import os
from random import Random
from urllib.error import URLError
from urllib.request import Request, urlopen

LEVELS = ("#25334b", "#14564e", "#147d70", "#23b29d", "#69eac7")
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


def write_svg(path, width, height, title, content):
    path.write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" role="img">'
        f'<title>{escape(title)}</title><rect width="{width}" height="{height}" rx="14" fill="#101721"/>'
        f'<g font-family="monospace">{content}</g></svg>\n', encoding="utf-8"
    )


def text(x, y, value, size=15, align="start"):
    return (f'<text x="{x}" y="{y}" font-size="{size}" text-anchor="{align}" '
            f'fill="#d6e2ef">{escape(str(value))}</text>')


def firing_route(cells, seed):
    rows = [deque() for _ in range(7)]
    for col, row, count, _ in sorted(cells):
        if count == 0:
            rows[row].append(col)
    random = Random(seed)
    row = 3
    time = .45
    while any(rows):
        available = [candidate for candidate, targets in enumerate(rows) if targets]
        nearby = [candidate for candidate in available if 0 < abs(candidate - row) <= 2]
        if nearby:
            available = nearby
        elif row in available:
            available = [row]
        target = random.choice(available)
        time += .045 * abs(target - row)
        row = target
        for _ in range(random.randint(2, 4)):
            if not rows[row]:
                break
            yield time, row, rows[row].popleft()
            time += .05


def arcade_preview(path, cells, seed):
    content = text(24, 34, "CONTRIBUTION ARCADE", 18)
    content += text(976, 34, "PLAY →", 15, "end")
    content += text(24, 222, "Clear empty days · Keep contribution days lit", 13)
    route = list(firing_route(cells, seed))
    hits = {}
    motion = [(0, 3)]
    previous_shot = 0
    projectiles = []
    for fired, row, col in route:
        if row != motion[-1][1]:
            motion.append((max(previous_shot, fired - .045 * abs(row - motion[-1][1])), motion[-1][1]))
            motion.append((fired, row))
        previous_shot = fired
        x, y = 79 + col * 16, 69.5 + row * 19
        flight = (x - 58) / 760
        hits[col, row] = fired + flight
        projectiles.append(
            f'<path class="bolt" d="M50 {y}h8" stroke="#d7fffd" stroke-width="2" opacity="0">'
            f'<set attributeName="opacity" to="1" begin="{fired:.3f}s" dur="{flight:.3f}s"/>'
            f'<animateTransform attributeName="transform" type="translate" from="0 0" to="{x - 58} 0" '
            f'begin="{fired:.3f}s" dur="{flight:.3f}s"/></path>'
        )
    for col, row, count, level in cells:
        x, y = 79 + col * 16, 63 + row * 19
        hit = hits.get((col, row))
        shatter = "" if hit is None else (
            f'<set attributeName="opacity" to="0" begin="{hit:.3f}s" fill="freeze"/>'
        )
        content += (f'<rect x="{x}" y="{y}" width="12" height="13" rx="2" '
                    f'fill="{LEVELS[level]}">{shatter}</rect>')
        if hit is not None:
            content += (
                f'<path d="M{x} {y+1}l3 3m3 2l3 -3m2 8l3 2" stroke="#92aaa8" opacity="0">'
                f'<animate attributeName="opacity" values=".9;0" begin="{hit:.3f}s" dur=".16s"/></path>'
            )
    if len(motion) > 1:
        duration = motion[-1][0] + .1
        motion.append((duration, motion[-1][1]))
        times = ";".join(f"{when / duration:.6f}" for when, _ in motion)
        values = ";".join(f"0 {row * 19}" for _, row in motion)
        ship = (f'<animateTransform attributeName="transform" type="translate" values="{values}" '
                f'keyTimes="{times}" dur="{duration:.3f}s" fill="freeze"/>')
    else:
        ship = '<set attributeName="transform" to="translate(0 57)"/>'
    content += "".join(projectiles)
    content += f'<path d="M22 60L53 69L22 78L29 69Z" fill="#75e3db">{ship}</path>'
    write_svg(path, 1000, 244, "Contribution Arcade preview", content)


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
