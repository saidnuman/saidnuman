"""Generate a self-hosted engineering dashboard from public GitHub data."""
import os
import json
import html
import re
import datetime as dt
from collections import Counter
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import urlencode
from urllib.error import HTTPError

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
days, langs = Counter(), Counter()
seen = set()
rows = []
for r in repos:
    path = "/repos/"+r["full_name"]
    ls = api(path+"/languages")
    langs.update(ls)
    if r["size"] > 0:
        try:
            for c in pages(path+"/commits",sha=r["default_branch"],author=USER,since=START.isoformat()+"T00:00:00Z"):
                d = dt.datetime.fromisoformat(c["commit"]["author"]["date"].replace("Z","+00:00")).date()
                if START<=d<=TODAY and c["sha"] not in seen:
                    days[d]+=1
                    seen.add(c["sha"])
        except HTTPError as e:
            if e.code!=409:
                raise
    desc = DESCRIPTIONS.get(r["name"],r["description"] or "Public project repository.")
    stack = ", ".join(sorted(ls,key=ls.get,reverse=True)[:4]) or "Not detected yet"
    rows.append(f'| [**{md(r["name"])}**]({r["html_url"]}) | {md(desc)} | {md(stack)} |')
def txt(x,y,v,s=13,c="#a5b9cb",a=""):
    return f'<text x="{x}" y="{y}" font-size="{s}" fill="{c}" {a}>{esc(v)}</text>'
def rect(x,y,w,h,c,rx=4,a=""):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{c}" {a}/>'
def save(name,height,parts):
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="{height}" viewBox="0 0 1000 {height}" role="img"><defs><linearGradient id="bg"><stop stop-color="#081321"/><stop offset="1" stop-color="#142838"/></linearGradient></defs>'+rect(1,1,998,height-2,"url(#bg)",14,'stroke="#284354"')+'<g font-family="Arial, sans-serif">'+''.join(parts)+'</g></svg>\n'
    (ROOT/"assets"/name).write_text(svg,encoding="utf-8")

p = [txt(28,36,"DEVELOPMENT DASHBOARD",20,"#f1f5f9",'font-weight="700"'),txt(28,57,f"Public projects / 365-day commit window / {TODAY.isoformat()}",12)]
metrics = [("Public projects",len(repos)),("Project commits",sum(days.values())),("Active days",len(days)),("Stars",sum(r["stargazers_count"] for r in repos)),("Forks",sum(r["forks_count"] for r in repos))]
for i,(label,n) in enumerate(metrics):
    x=28+i*190
    p += [rect(x,78,184,94,"#102436",9,'stroke="#284354"'),txt(x+14,121,n,31,"#5eead4",'font-weight="700"'),txt(x+14,149,label,13,"#d1e1ed")]
p += [txt(28,201,"Public project commit history",15,"#f1f5f9",'font-weight="700"')]
gridstart=START-dt.timedelta(days=(START.weekday()+1)%7)
palette=["#1b3345","#164e63","#0e7490","#14b8a6","#99f6e4"]
lastmonth=None
lastlabel=-100
for i in range((TODAY-gridstart).days+1):
    d=gridstart+dt.timedelta(days=i)
    if d<START: continue
    x=65+(i//7)*17
    y=238+(i%7)*17
    if d.month!=lastmonth:
        if x-lastlabel>=38:
            p.append(txt(x,227,d.strftime("%b"),11))
            lastlabel=x
        lastmonth=d.month
    count=days[d]
    cell=rect(x,y,13,13,palette[min(count,4)],3)
    p.append(cell.replace("/>",f"><title>{d}: {count} commits</title></rect>"))
for i,label in [(1,"Mon"),(3,"Wed"),(5,"Fri")]:
    p.append(txt(28,249+i*17,label,10))
p += [txt(28,380,"Default branches only / own commits / non-fork public projects / profile repo excluded",11)]
p += [txt(789,380,"Less",10)]
for i,c in enumerate(palette):
    p.append(rect(820+i*17,369,12,12,c,3))
p.append(txt(913,380,"More",10))
p += [txt(28,415,"Language distribution",15,"#f1f5f9",'font-weight="700"'),txt(28,434,"Share of source bytes reported by GitHub, not proficiency.",11)]
total=sum(langs.values())
colors=["#5eead4","#60a5fa","#a78bfa","#fbbf24","#fb7185","#94a3b8"]
items=langs.most_common(5)
if len(langs)>5:
    items.append(("Other",total-sum(v for _,v in items)))
if total:
    x=28
    for i,(label,v) in enumerate(items):
        w=944*v/total
        p.append(rect(x,449,w,14,colors[i],0))
        x+=w
        lx=28+(i%3)*315
        ly=488+(i//3)*25
        p += [rect(lx,ly-10,11,11,colors[i],2),txt(lx+19,ly,f"{label} {v/total:.1%}",13,"#e2e8f0")]
else:
    p.append(txt(28,479,"No language data detected yet.",13))
p += [txt(28,550,"Automatically regenerated by GitHub Actions; only public data is included.",11)]
save("dashboard.svg",570,p)

readme=ROOT/"README.md"
s=readme.read_text(encoding="utf-8")
table="\n| Project | Engineering focus | Languages |\n| :--- | :--- | :--- |\n"+("\n".join(rows) if rows else "| No public projects yet | — | — |")+"\n"
dashboard='\n<div align="center">\n\n<img src="./assets/dashboard.svg" width="100%" alt="Automatically updated public project statistics, commit activity and language distribution" />\n\n<sub>Refreshed every six hours · <a href="https://github.com/'+USER+'?tab=repositories">Browse repositories</a> · <a href="https://github.com/'+USER+'">GitHub contributions</a></sub>\n\n</div>\n'
for name,body in [("PROJECTS",table),("DASHBOARD",dashboard)]:
    s,n=re.subn(r"(<!-- "+name+r":START -->).*?(<!-- "+name+r":END -->)",lambda m:m[1]+"\n"+body+"\n"+m[2],s,flags=re.S)
    if n!=1:
        raise RuntimeError("Expected one marker pair: "+name)
readme.write_text(s,encoding="utf-8")
print(f"Generated dashboard for {len(repos)} public projects, {sum(days.values())} commits, {len(langs)} languages.")
