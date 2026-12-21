"""Refresh TableVeil's cache after edits. Run in the Pages repo before committing.
python3 make_release.py [--next | vYYYY.MM.DD.N]
Standard library only. Validates the shell and embeds a checksum per runtime file.
"""

from pathlib import Path
from hashlib import sha256
import datetime, json, re, sys

root = Path(__file__).resolve().parent
for required in (
    "index.html",
    "studio/index.html",
    "learn/index.html",
    "learn/guide.js",
    "learn/stage.js",
    "learn/guide.css",
    "learn/lessons.js",
    "pwa.js",
    "sw.js",
    "manifest.webmanifest",
    "studio/manifest.webmanifest",
):
    if not (root / required).is_file():
        sys.exit("Missing " + required)
# Chrome resolves explicit manifest IDs at the origin. An ID of "./" makes
# sibling Pages projects collide. Let the two project-relative launch URLs
# supply stable, distinct IDs, even when Pages is mounted under a new prefix.
for name in ("manifest.webmanifest", "studio/manifest.webmanifest"):
    manifest = json.loads((root / name).read_text(encoding="utf8"))
    if "id" in manifest or any(
        manifest.get(key) != "./" for key in ("start_url", "scope")
    ):
        sys.exit(
            f"{name} must omit id and keep start_url and scope set to ./ "
            "so browser installations stay separate on GitHub Pages."
        )
entry = (root / "pwa.js").read_text(encoding="utf8")
version_pattern = re.compile(
    r"export const VERSION = '(v\d{4}\.\d\d\.\d\d\.[1-9]\d*)';?"
)
version = sys.argv[1] if len(sys.argv) > 1 else version_pattern.search(entry)[1]
if version == "--next":
    from zoneinfo import ZoneInfo

    today = datetime.datetime.now(ZoneInfo("Australia/Sydney")).strftime("v%Y.%m.%d")
    previous = version_pattern.search(entry)[1]
    count = int(previous.split(".")[-1]) + 1 if previous.startswith(today + ".") else 1
    version = today + "." + str(count)
if not re.fullmatch(r"v\d{4}\.\d\d\.\d\d\.[1-9]\d*", version):
    sys.exit("Use vYYYY.MM.DD.N, e.g. v2026.12.22.1")
datetime.datetime.strptime(version[:11], "v%Y.%m.%d")
if len(sys.argv) > 1:
    update = version_pattern.sub("export const VERSION = '" + version + "';", entry)
    (root / "pwa.js").write_bytes(update.encode())
files = []
size = 0
for path in sorted(root.rglob("*")):
    if path.is_symlink() or not path.is_file():
        continue
    relative = path.relative_to(root)
    if any(
        part.startswith(".") or part in ("node_modules", "__pycache__")
        for part in relative.parts
    ):
        continue
    if relative.as_posix() in ("sw.js", "release.json", "make_release.py"):
        continue
    if path.suffix.lower() in (
        ".md",
        ".py",
        ".map",
        ".zip",
        ".tvpack",
        ".tvasset",
        ".tvworld",
        ".pdf",
        ".txt",
    ):
        continue
    data = path.read_bytes()
    from urllib.parse import quote

    files.append([quote(relative.as_posix()), sha256(data).hexdigest()])
    size += len(data)
worker = root / "sw.js"
text = worker.read_text(encoding="utf8")
prefix, sep, tail = text.partition("/* generated */")
_, end, suffix = tail.partition("/* end */")
if not sep or not end:
    sys.exit("Missing service worker build markers")
digest = sha256((prefix + suffix + json.dumps(files)).encode()).hexdigest()[:20]
meta = dict(version=version, key=version + "-" + digest, bytes=size, count=len(files))
body = json.dumps({**meta, "files": files}, separators=(",", ":"))
worker.write_bytes((prefix + sep + " " + body + " " + end + suffix).encode())
(root / "release.json").write_bytes((json.dumps(meta, indent=2) + "\n").encode())
print(f"Prepared {meta['key']} · {len(files)} resources · {size:,} bytes")
