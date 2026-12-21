from pathlib import Path
from playwright.sync_api import sync_playwright
import mimetypes, os, re, time, json

root = Path(__file__).resolve().parent.parent
base = "https://table.example/TableVeil/"


def route(r):
    f = root / r.request.url.split("?")[0].split("#")[0][len(base) :]
    if f.is_dir():
        f = f / "index.html"
    if f.is_file():
        r.fulfill(path=f)
    else:
        r.fulfill(status=404, body="missing")


def launch(pw):
    b = pw.chromium.launch(
        executable_path=os.environ.get("CHROMIUM"),
        args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    )
    return b


def load(c, path=""):
    p = c.new_page()
    p.on("pageerror", lambda e: print("ERR", e.stack[:700]))
    p.on(
        "console",
        lambda m: print(m.type, m.text[:300])
        if m.type in ["warning", "error"]
        else None,
    )
    p.goto(base + path, wait_until="domcontentloaded")
    return p
