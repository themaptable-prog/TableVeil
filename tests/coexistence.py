"""Check Queuevid and TableVeil in one browser profile on one origin.

    python3 tests/coexistence.py /path/to/unpacked/Queuevid

Only a temporary local copy is served. This test checks processed manifest IDs,
launch URLs, workers and offline caches. It does not invoke the OS installer.
"""

import os
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from tempfile import TemporaryDirectory
from threading import Thread
from argparse import ArgumentParser
import shutil

from playwright.sync_api import sync_playwright


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_page(ctx, prefix, route, name, worker, offline):
    page = ctx.new_page()
    try:
        response = page.goto(
            prefix + route, wait_until="domcontentloaded", timeout=45000
        )
        assert response.ok and (not offline or response.from_service_worker)
        page.wait_for_function(
            "navigator.serviceWorker.controller?.state==='activated'", timeout=45000
        )
        assert (
            page.evaluate("navigator.serviceWorker.controller.scriptURL")
            == prefix + worker + "sw.js"
        )
        info = ctx.new_cdp_session(page).send("Page.getAppManifest")
        manifest = info["manifest"]
        identity = manifest["id"]
        assert manifest["name"] == name
        assert (
            manifest["startUrl"] == prefix + route
            and manifest["scope"] == prefix + route
        )
        if worker == "TableVeil/":
            assert identity == prefix + route
        print("Offline" if offline else "Online", name, "→", identity, flush=True)
        scopes = page.evaluate(
            "async()=> (await navigator.serviceWorker.getRegistrations()).map(r=>r.scope)"
        )
        caches = page.evaluate("caches.keys()")
        return identity, set(scopes), set(caches)
    finally:
        page.close()


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("queuevid", type=Path)
    queuevid = parser.parse_args().queuevid
    app = Path(__file__).resolve().parent.parent
    assert (queuevid / "app.webmanifest").is_file() and (queuevid / "sw.js").is_file()
    pages = [
        ("Queuevid/", "Queuevid", "Queuevid/"),
        ("TableVeil/", "TableVeil", "TableVeil/"),
        ("TableVeil/studio/", "TableVeil Studio", "TableVeil/"),
    ]
    with (
        TemporaryDirectory(prefix="tableveil-coexist-") as temp,
        sync_playwright() as pw,
    ):
        for src, slug in [(queuevid, "Queuevid"), (app, "TableVeil")]:
            shutil.copytree(
                src,
                Path(temp) / slug,
                ignore=shutil.ignore_patterns(".git", "__pycache__", "node_modules"),
            )
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=temp))
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        prefix = f"http://127.0.0.1:{server.server_port}/"
        browser = pw.chromium.launch(
            executable_path=os.environ.get("CHROMIUM"),
            args=[
                "--enable-unsafe-swiftshader",
                "--use-angle=swiftshader",
                "--no-proxy-server",
            ],
        )
        ctx = browser.new_context(
            viewport={"width": 390, "height": 844}, device_scale_factor=0.4
        )
        ctx.add_init_script(
            "localStorage.setItem('tableveil.prefs', JSON.stringify({opts:{quality:'low',reducedMotion:true}}))"
        )
        expected = {prefix + "Queuevid/", prefix + "TableVeil/"}
        identities = []
        try:
            for index, params in enumerate(pages):
                identity, scopes, caches = check_page(ctx, prefix, *params, False)
                identities.append(identity)
                if index == 0:
                    initial = caches
                    assert scopes == {prefix + "Queuevid/"} and initial
                else:
                    assert scopes == expected and initial < caches
            assert len(set(identities)) == len(pages), "Install IDs collide"
        finally:
            server.shutdown()
            server.server_close()
            thread.join()
        ctx.set_offline(True)
        for params, identity in zip(pages, identities):
            actual, scopes, offline_caches = check_page(ctx, prefix, *params, True)
            assert (
                identity == actual and scopes == expected and offline_caches == caches
            )
        browser.close()
        print("PASS · Three distinct app identities and two independent offline caches")


if __name__ == "__main__":
    main()
