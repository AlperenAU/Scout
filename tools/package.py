"""Assemble a Windows release from an explicit list. Never walk the user's data folder."""
import hashlib
import json
import re
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FILES = [
    "README.md", "Quick start.md", "CHANGELOG.md", "THIRD_PARTY.md",
    "Scout.exe", "Start Scout.cmd", "scout.py", "alert_mail.py", "confirmations.py",
    "feeds.py", "tracker.py", "cv_reader.py", "pdf-reader.zip", "mark.svg",
    "index.html", "practice.html", "app.js", "profile.js", "tracker.js", "style.css",
    "docs/inbox.png", "docs/applied.png", "docs/answers.png",
    "Chrome extension/manifest.json", "Chrome extension/bridge.js",
    "Chrome extension/popup.js", "Chrome extension/popup.css", "Chrome extension/popup.html",
    "Chrome extension/drafts.js", "Chrome extension/form.js", "Chrome extension/worker.js",
]


def build():
    manifest = json.loads((ROOT / "Chrome extension/manifest.json").read_text(encoding="utf-8"))
    version = manifest["version"]
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise ValueError("Check the extension version.")
    if f'AssemblyVersion("{version}.0")' not in (ROOT / "launcher/ScoutLauncher.cs").read_text(encoding="utf-8"):
        raise ValueError("Launcher and extension versions differ.")
    out = ROOT / "dist" / f"Scout-v{version}-Windows.zip"
    out.parent.mkdir(exist_ok=True)
    for name in FILES:
        path = ROOT / name
        if not path.is_file() or path.resolve() != path:
            raise ValueError(f"Missing or redirected file {name}. Build the launcher before packaging.")
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as archive:
        for name in FILES:
            archive.write(ROOT / name, "Scout/" + name)
    print(out)
    print("SHA256", hashlib.sha256(out.read_bytes()).hexdigest())


if __name__ == "__main__":
    build()
