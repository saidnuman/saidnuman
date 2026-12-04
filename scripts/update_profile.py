"""Refresh selected projects and contribution visuals from public GitHub data."""
import os
import json
import html
import re
import datetime as dt
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import urlencode

from contribution_assets import generate

USER = "saidnuman"
ROOT = Path(__file__).resolve().parents[1]
TODAY = dt.datetime.now(dt.timezone.utc).date()
START = TODAY - dt.timedelta(days=364)
headers = {"Accept": "application/vnd.github+json", "User-Agent": USER+"-profile", "X-GitHub-Api-Version":"2022-11-28"}
if os.getenv("GITHUB_TOKEN"):
    headers["Authorization"] = "Bearer " + os.environ["GITHUB_TOKEN"]

def api(path):
    with urlopen(Request("https://api.github.com"+path, headers=headers), timeout=40) as response:
        return json.load(response)

def pages(path, **params):
    for p in range(1,1001):
        batch = api(path+"?"+urlencode(dict(params,per_page=100,page=p)))
        yield from batch
        if len(batch)<100:
            return
    raise RuntimeError("Pagination limit reached")

def esc(v):
    return html.escape(str(v), quote=True)

def md(v):
    return esc(v).replace("|","&#124;").replace("\n"," ").replace("\r"," ").replace("[","&#91;").replace("]","&#93;").replace("*","&#42;").replace(chr(96),"&#96;")

DESCRIPTIONS = {
    "Arduino":"Stepper motor control, AS5600 encoder feedback and embedded experiments.",
    "ck-web":"Web application with frontend and backend components.",
    "web":"Interactive photo and video layouts.",
    "Workspace":"Desktop applications and utility development."
}
repos = [r for r in pages("/users/"+USER+"/repos",type="owner")
         if not r["private"] and not r["fork"] and r["name"].lower()!=USER.lower()]
repos.sort(key=lambda r:(r["stargazers_count"],r["pushed_at"] or ""),reverse=True)
rows = []
for r in repos:
    path = "/repos/"+r["full_name"]
    ls = api(path+"/languages")
    desc = DESCRIPTIONS.get(r["name"],r["description"] or "Public project repository.")
    stack = ", ".join(sorted(ls,key=ls.get,reverse=True)[:4]) or "Not detected yet"
    rows.append(f'| [**{md(r["name"])}**]({r["html_url"]}) | {md(desc)} | {md(stack)} |')
generate(ROOT, USER, START, TODAY)

readme=ROOT/"README.md"
s=readme.read_text(encoding="utf-8")
table="\n| Project | Engineering focus | Languages |\n| :--- | :--- | :--- |\n"+("\n".join(rows) if rows else "| No public projects yet | — | — |")+"\n"
visitors = ""
if (ROOT / "assets" / "arcade-visitors.svg").exists():
    visitors = '\n![Unique arcade browsers](./assets/arcade-visitors.svg)\n'
for name, body in [("PROJECTS", table), ("VISITORS", visitors)]:
    s,n=re.subn(r"(<!-- "+name+r":START -->).*?(<!-- "+name+r":END -->)",lambda m:m[1]+"\n"+body+"\n"+m[2],s,flags=re.S)
    if n!=1:
        raise RuntimeError("Expected one marker pair: "+name)
readme.write_text(s,encoding="utf-8")
print(f"Refreshed the contribution assets and {len(repos)} public projects.")
