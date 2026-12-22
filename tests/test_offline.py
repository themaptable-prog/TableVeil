"""TableVeil cold-start smoke test in a temporary copy. Requires Playwright + Chromium.

Run python3 test_offline.py [--strict] [--browser /path/to/chromium]
Optional --strict checks that the shipped worker and release.json were already generated.
No request routing or mocked responses. The static HTTP server stops before cold launches.
"""

from argparse import ArgumentParser
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import json, os, shutil, subprocess, sys
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parent.parent
parser = ArgumentParser(description=__doc__)
parser.add_argument("--app", default=str(ROOT))
parser.add_argument("--browser", default=os.environ.get("CHROMIUM"))
parser.add_argument("--strict", action="store_true")
parser.add_argument("--screens", type=Path, help="Optional directory for screenshots")
parser.add_argument(
    "--studio-only", action="store_true", help="Test only Studio as a standalone PWA"
)
args = parser.parse_args()


class Static(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *a):
        pass


# Count real draw submissions to each canvas, with no changes to renderer settings.
TRACK = """
const draws=new WeakMap();
for (const key of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
 const raw=WebGL2RenderingContext.prototype[key];
 WebGL2RenderingContext.prototype[key]=function(...a){
   const result=raw.apply(this,a);
   draws.set(this.canvas,(draws.get(this.canvas)||0)+1);
   return result
 };
}
window.drawCount=q=>draws.get(document.querySelector(q))||0;
"""


def launch(pw, profile, offline):
    ctx = pw.chromium.launch_persistent_context(
        str(profile),
        executable_path=args.browser,
        viewport={"width": 390, "height": 844},
        device_scale_factor=1,
        is_mobile=True,
        has_touch=True,
        offline=offline,
        service_workers="allow",
        args=[
            "--no-proxy-server",
            "--enable-unsafe-swiftshader",
            "--use-angle=swiftshader",
        ],
    )
    ctx.add_init_script(TRACK)
    ctx.set_default_timeout(25000)
    return ctx


def run_page(ctx, label, studio, offline):
    page = ctx.new_page()
    bad = []
    responses = []

    def error(e):
        msg = str(e)[:500]
        bad.append(msg)
        print("Page error:", msg, flush=True)

    page.on("pageerror", error)
    page.on(
        "console",
        lambda m: print("Console:", m.text[:280], flush=True)
        if m.type == "error" and "Failed to load resource" not in m.text
        else None,
    )
    page.on(
        "response",
        lambda r: responses.append(
            (r.url, r.status, r.from_service_worker, r.request.resource_type)
        ),
    )
    path = "studio/" if studio else ""
    # Cold starts get a unique URL, and the actual server is no longer running.
    url = root + path + ("?cold-start=1" if offline else "")
    print("Launching", label, url, flush=True)
    response = page.goto(url, wait_until="domcontentloaded")
    assert response.ok and (response.from_service_worker or not offline), (
        response.status
    )
    if studio:
        page.wait_for_function("window.studioReady===true")
    else:
        page.locator("#boot").wait_for(state="detached")
        page.locator('#lobby [data-a="continue"]').tap()
        page.locator('#hud [data-a="menu"]').wait_for()
    canvas = "#surface canvas" if studio else "#map"
    page.wait_for_function("q=>window.drawCount(q)>0", arg=canvas)
    stats = page.locator(canvas).first.evaluate("""el=>{
      const gl=el.getContext('webgl2'); return {
        version:gl.getParameter(gl.VERSION),lost:gl.isContextLost(),width:gl.drawingBufferWidth,height:gl.drawingBufferHeight
      };
    }""")
    assert (
        stats["width"] > 50
        and stats["height"] > 50
        and not stats["lost"]
        and "WebGL 2" in stats["version"]
    ), stats
    page.wait_for_function("navigator.serviceWorker.controller?.state==='activated'")
    worker = page.evaluate("navigator.serviceWorker.controller.scriptURL")
    assert worker == root + "sw.js", worker
    assert page.evaluate("navigator.onLine") is not offline
    manifest = page.evaluate(
        """async()=>{const m=await fetch(document.querySelector('link[rel=manifest]').href);return await m.json()}"""
    )
    assert manifest["name"] == ("TableVeil Studio" if studio else "TableVeil")
    assert manifest["start_url"] == "./" and manifest["display"] == "standalone"
    assert "id" not in manifest and manifest["scope"] == "./"
    # Inspect Chrome's processed ID. Comparing raw manifest strings would
    # miss an origin-wide collision between installations on the same host.
    devtools = ctx.new_cdp_session(page)
    try:
        info = devtools.send("Page.getAppManifest")
        processed = info["manifest"]
        expected = root + path
        assert processed["id"] == expected, processed
        assert processed["startUrl"] == expected, processed
        assert processed["scope"] == expected, processed
        print("Chrome install ID", processed["id"], flush=True)
    finally:
        devtools.detach()
    if offline:
        misses = [
            r
            for r in responses
            if r[0].startswith(root)
            and r[3] in ("document", "stylesheet", "script", "image", "fetch")
            and (r[1] != 200 or not r[2])
        ]
        assert not misses, misses
        assert any(r[3] == "script" and r[2] for r in responses)
    if args.screens:
        args.screens.mkdir(exist_ok=True, parents=True)
        page.screenshot(path=str(args.screens / (label + ".png")))
    count = page.evaluate("q=>drawCount(q)", canvas)
    print(
        label,
        stats["version"],
        stats["width"],
        "x",
        stats["height"],
        count,
        "draw calls,",
        sum(int(r[2]) for r in responses),
        "responses via worker.",
        flush=True,
    )
    if studio:
        page.locator("#front").tap()
    else:
        page.locator('#hud [data-a="mode:Build"]').tap()
        if offline:
            page.locator('#hud [data-a="worldEdit"]').tap()
            editor=page.locator("#worldEditor")
            expect(editor.locator(".we-pos")).to_contain_text("high",timeout=25000)
            editor.locator('[data-e="group:land"]').tap()
            chart=editor.locator("#worldMap")
            box=chart.bounding_box()
            chart.tap(position={"x":box["width"]*.32,"y":box["height"]*.48})
            expect(editor.locator('[data-e="apply"]')).to_be_enabled(timeout=20000)
            editor.locator('[data-e="tilt"]').tap()
            page.locator("#trPreview").tap()
            page.locator("#trBack").tap()
            editor.locator('[data-e="clear"]').tap()
            editor.locator('[data-e="back"]').tap()
            print("Offline terrain worker and 3D comparison passed",flush=True)
        page.locator('#hud [data-a="mode:Move"]').tap()
    page.wait_for_function("([q,n])=>drawCount(q)>n", arg=[canvas, count])
    if studio:
        page.locator("#browse").tap()
        page.locator("#guide").tap()
        page.locator("#install").tap()
    else:
        page.locator('#hud [data-a="menu"]').tap()
        page.locator('#panel [data-a="install"]').tap()
    dialog = page.locator("#tableveil-install")
    dialog.wait_for()
    expect(dialog.locator("[data-id=title]")).to_have_text(release["version"])
    dialog.locator("[data-action=verify]").tap()
    status = dialog.locator("[data-id=status]")
    expect(status).to_contain_text("ready offline", timeout=20000)
    expect(dialog.locator("[data-id=summary]")).to_contain_text(
        str(release["count"]) + " files"
    )
    dialog.locator("[data-action=check]").tap()
    expect(status).to_contain_text(
        "saved copy is unchanged" if offline else "latest build", timeout=20000
    )
    print(
        label,
        dialog.locator("[data-id=summary]").inner_text(),
        status.inner_text(),
        flush=True,
    )
    assert not bad, bad
    page.close()


def run_guide(ctx):
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(e.stack))
    response = page.goto(root + "learn/?role=player#aim", wait_until="domcontentloaded")
    assert response.ok and response.from_service_worker
    page.wait_for_function("drawCount('#canvas')>0")
    assert not page.evaluate("navigator.onLine")
    expect(page.locator("#title")).to_contain_text("Aim")
    page.locator("#practice").tap()
    expect(page.locator("#practice")).to_have_attribute("aria-pressed", "true")
    page.locator("#lessons").tap()
    page.locator("#search").fill("face")
    assert page.locator("#topics button").count() > 0
    assert not errors, errors
    print(
        "PASS · Standalone walkthrough rendered offline with role selection and practice mode."
    )
    page.close()


with TemporaryDirectory(prefix="tableveil-cold-") as temp:
    base = Path(temp)
    app = base / "site" / "Games" / "TableVeil"
    shutil.copytree(
        Path(args.app).resolve(),
        app,
        ignore=shutil.ignore_patterns(".git", "node_modules", "__pycache__"),
    )

    def existing():
        return [
            p.read_bytes() if p.exists() else None
            for p in [app / "sw.js", app / "release.json"]
        ]

    before = existing()
    subprocess.run([sys.executable, "make_release.py"], cwd=app, check=True)
    if args.strict:
        assert before == existing(), (
            "Shipped release differs from freshly generated release"
        )
    release = json.loads((app / "release.json").read_text())
    assert release["version"].startswith("v") and release["count"] > 15
    srv = ThreadingHTTPServer(
        ("127.0.0.1", 0), partial(Static, directory=str(base / "site"))
    )
    thread = Thread(target=srv.serve_forever, daemon=True)
    thread.start()
    root = f"http://127.0.0.1:{srv.server_port}/Games/TableVeil/"
    with sync_playwright() as pw:
        ctx = launch(pw, base / "profile", False)
        try:
            run_page(
                ctx,
                "studio-online" if args.studio_only else "map-online",
                args.studio_only,
                False,
            )
        finally:
            ctx.close()
            srv.shutdown()
            srv.server_close()
            thread.join()
        print(
            "HTTP server stopped. Restarting Chromium offline from the same profile.",
            flush=True,
        )
        for name, studio in (
            [("studio", True)]
            if args.studio_only
            else [("map", False), ("studio", True)]
        ):
            ctx = launch(pw, base / "profile", True)
            try:
                run_page(ctx, name + "-offline", studio, True)
                if studio:
                    run_guide(ctx)
            finally:
                ctx.close()
    print(
        "PASS: verified service worker, cache integrity, update status, cold offline navigation and rendered WebGL2."
    )
