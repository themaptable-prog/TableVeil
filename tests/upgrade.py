"""Install a previous release and update it on the same origin using the in-app UI.
Pass the root of an unpacked previous TableVeil release as the only argument.
"""

from argparse import ArgumentParser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json, os, shutil
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parent.parent
parser = ArgumentParser(description=__doc__)
parser.add_argument("previous", type=Path)
args = parser.parse_args()


def metadata(path):
    return json.loads((path / "release.json").read_text())


old, new = metadata(args.previous), metadata(root)
assert old["key"] != new["key"]


class Server(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *a):
        pass


def open_latest(p, *, legacy=False):
    p.locator("#boot").wait_for(state="detached")
    entry = p.locator('#lobby [data-a="continue"]')
    if not legacy or entry.is_visible():
        entry.tap()
    p.locator("#hud .worldname").wait_for()


def install_dialog(p):
    p.locator("#hud [data-a=menu]").tap()
    p.locator("#panel [data-a=install]").tap()
    return p.locator("#tableveil-install")


with TemporaryDirectory(prefix="tv-update-") as tmp:
    site = Path(tmp) / "maps" / "TableVeil"
    shutil.copytree(args.previous, site)
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Server, directory=tmp))
    url = f"http://127.0.0.1:{server.server_port}/maps/TableVeil/"
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path=os.environ.get("CHROMIUM"),
                args=[
                    "--use-angle=swiftshader",
                    "--enable-unsafe-swiftshader",
                    "--no-proxy-server",
                ],
            )
            context = browser.new_context(
                has_touch=True,
                is_mobile=True,
                viewport=dict(width=390, height=844),
                device_scale_factor=0.45,
            )
            context.add_init_script(
                "localStorage.setItem('tableveil.prefs',JSON.stringify({opts:{quality:'low',reducedMotion:true}}))"
            )
            p = context.new_page()
            errors = []
            p.on("pageerror", lambda err: errors.append(err.stack))
            p.set_default_timeout(45000)
            p.goto(url, wait_until="domcontentloaded")
            p.wait_for_function(
                "navigator.serviceWorker.controller?.state==='activated'"
            )
            open_latest(p, legacy=True)
            p.locator("#hud .worldname").tap()
            name = p.locator("[data-f=rename]")
            name.fill("A saved encounter")
            name.blur()
            expect(p.locator("#hud .worldname")).to_contain_text("A saved encounter")
            p.locator("#panel [data-a=close]").tap()

            def read_world():
                return p.evaluate(
                    "async()=> (await (await import('./storage.js')).loadWorlds())[0]"
                )

            saved = read_world()
            assert saved["name"] == "A saved encounter"
            dialog = install_dialog(p)
            expect(dialog.locator("[data-id=title]")).to_have_text(old["version"])
            print("Installed", old["key"], flush=True)
            shutil.copytree(root, site, dirs_exist_ok=True)
            dialog.locator("[data-action=check]").tap()
            apply = dialog.locator("[data-action=apply]")
            expect(apply).to_be_visible(timeout=50000)
            print(
                "Downloaded", dialog.locator("[data-id=next]").inner_text(), flush=True
            )
            with p.expect_navigation(wait_until="domcontentloaded", timeout=50000):
                apply.tap()
            open_latest(p)
            expect(p.locator("#hud .worldname")).to_contain_text(
                "A saved encounter", timeout=30000
            )
            restored = read_world()
            assert saved == restored
            dialog = install_dialog(p)
            expect(dialog.locator("[data-id=title]")).to_have_text(new["version"])
            dialog.locator("[data-action=verify]").tap()
            expect(dialog.locator("[data-id=status]")).to_contain_text(
                "ready offline", timeout=30000
            )
            assert not errors, errors
            print(
                "PASS · Updated to",
                new["key"],
                "and preserved all",
                len(saved["cells"]),
                "cells and",
                len(saved["items"]),
                "pieces.",
            )
            browser.close()
    finally:
        server.shutdown()
        server.server_close()
        thread.join()
