"""Render an arcade preview and activity chart from GitHub's contribution data."""
from datetime import timedelta
from html import escape
import json
import os
from urllib.error import URLError
from urllib.request import Request, urlopen

KINDS = ("Commits", "Issues", "Pull requests", "Code review")
FIELDS = ("totalCommitContributions", "totalIssueContributions",
          "totalPullRequestContributions", "totalPullRequestReviewContributions")
LEVELS = ("#25334b", "#14564e", "#147d70", "#23b29d", "#69eac7")
QUERY = """
query($login: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $login) {
    contributionsCollection(from: $from, to: $to) {
      totalCommitContributions
      totalIssueContributions
      totalPullRequestContributions
      totalPullRequestReviewContributions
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


def activity_chart(path, totals):
    total = sum(totals)
    shares = [value / total if total else 0 for value in totals]
    content = text(24, 34, "CONTRIBUTION ACTIVITY", 18)
    content += '<path d="M218 156H542 M380 74V238" stroke="#375748" stroke-width="2"/>'
    for name, value, share, (dx, dy) in zip(
        KINDS, totals, shares, ((-162, 0), (162, 0), (0, 82), (0, -82))
    ):
        x, y = 380 + dx * share, 156 + dy * share
        if share:
            content += (f'<path d="M380 156L{x} {y}" stroke="#46cf93" stroke-width="3"/>'
                        f'<circle cx="{x}" cy="{y}" r="4" fill="#a8facc"/>')
        lx, ly = 380 + dx * 1.32, 156 + dy * 1.27
        content += text(lx, ly - 3, name, 14, "middle")
        content += text(lx, ly + 15, f"{share:.1%} · {value}", 12, "middle")
    write_svg(path, 760, 285, "Contribution activity by type", content)


def arcade_preview(path, cells):
    content = text(24, 34, "CONTRIBUTION ARCADE", 18)
    content += text(976, 34, "PLAY →", 15, "end")
    content += text(24, 222, "Clear empty days · Keep contribution days lit", 13)
    for col, row, count, level in cells:
        x, y = 79 + col * 16, 63 + row * 19
        hit = "" if count else (
            f'<animate attributeName="opacity" from="1" to=".1" '
            f'begin="{0.65 + row * 0.4 + col * .031:.3f}s" dur=".22s" fill="freeze"/>'
        )
        content += (f'<rect x="{x}" y="{y}" width="12" height="13" rx="2" '
                    f'fill="{LEVELS[level]}">{hit}</rect>')
    for row in range(7):
        y = 69.5 + row * 19
        start = 0.6 + row * .4
        content += (f'<rect x="58" y="{y}" width="14" height="2" fill="#d7fffd" opacity="0">'
                    f'<set attributeName="opacity" to="1" begin="{start}s" dur="1.7s"/>'
                    f'<animate attributeName="x" from="58" to="939" begin="{start}s" dur="1.7s"/></rect>')
    content += ('<path d="M22 60L53 69L22 78L29 69Z" fill="#75e3db">'
                '<animateTransform attributeName="transform" type="translate" '
                'from="0 0" to="0 114" begin=".6s" dur="2.4s" fill="freeze"/></path>')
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
    arcade_preview(root / "assets" / "contribution-arcade.svg", cells)
    activity_chart(root / "assets" / "contribution-activity.svg", [result[field] for field in FIELDS])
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
