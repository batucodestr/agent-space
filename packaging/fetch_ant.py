"""Fetch Anthropic's official `ant` CLI for the machine we are building on and place it in build/ant/ so the PyInstaller spec can
bundle it. Users then sign in to Claude from Agent Space without installing anything else.

Source: https://github.com/anthropics/anthropic-cli (Apache-2.0; its LICENSE files are bundled next to the binary).
The version and every archive's SHA256 are pinned here: a download that does not match is rejected and the build fails.
To update: change VERSION and copy the matching lines from ant_<VERSION>_checksums.txt on the release page.

Usage (from the repo root): python packaging/fetch_ant.py
"""
import hashlib
import io
import platform
import shutil
import sys
import tarfile
import urllib.request
import zipfile
from pathlib import Path

VERSION = "2.22.0"
SHA256 = {
    "linux_amd64.tar.gz": "7a00bcb6e93889183791327e43d07fa81f8590ab738adfa15b2ee825d2289c1c",
    "linux_arm64.tar.gz": "ab6065318c9ac7f85aa33521952191637dc595cca9bad250a5067478623eeb0c",
    "macos_amd64.zip": "530c93aedac6cf7dbfe2c33b006b1f961da351cc704d840aaa392946a934a33f",
    "macos_arm64.zip": "d0598da4803043b6e12e3fbfb39cf6eef3fab8c68d8c4ada68f86d61d59cc9a6",
    "windows_amd64.zip": "4d729b79dc409859f4e72a3dfbdf8bd0a78a176e8ef5d764ce91979f6d2b5084",
    "windows_arm64.zip": "7fe84c1a4ff1548e0f66bcdafb04bc862fda50ff2cdd78a65bae31dce83a3435",
}
KEEP = ("LICENSE", "LICENSE-MIT")
OUT = Path(__file__).resolve().parent.parent / "build" / "ant"


def target() -> str:
    osname = {"darwin": "macos", "win32": "windows"}.get(sys.platform, "linux" if sys.platform.startswith("linux") else "")
    m = platform.machine().lower()
    arch = "arm64" if m in ("arm64", "aarch64") else "amd64" if m in ("x86_64", "amd64") else ""
    key = f"{osname}_{arch}." + ("tar.gz" if osname == "linux" else "zip")
    if key not in SHA256:
        sys.exit(f"fetch_ant: no pinned ant build for {sys.platform}/{platform.machine()}")
    return key


def main() -> None:
    key = target()
    exe = "ant.exe" if key.startswith("windows") else "ant"
    if (OUT / exe).is_file() and (OUT / ".version").is_file() and (OUT / ".version").read_text() == f"{VERSION} {key}":
        print(f"fetch_ant: build/ant already holds ant {VERSION} ({key})")
        return
    url = f"https://github.com/anthropics/anthropic-cli/releases/download/v{VERSION}/ant_{VERSION}_{key}"
    print(f"fetch_ant: downloading {url}")
    with urllib.request.urlopen(url, timeout=300) as r:
        data = r.read()
    got = hashlib.sha256(data).hexdigest()
    if got != SHA256[key]:
        sys.exit(f"fetch_ant: SHA256 mismatch for {key}: expected {SHA256[key]}, got {got}")
    shutil.rmtree(OUT, ignore_errors=True)
    OUT.mkdir(parents=True)
    wanted = (exe, *KEEP)
    if key.endswith(".zip"):
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            for name in wanted:
                (OUT / name).write_bytes(z.read(name))
    else:
        with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as t:
            for name in wanted:
                (OUT / name).write_bytes(t.extractfile(name).read())
    (OUT / exe).chmod(0o755)
    (OUT / ".version").write_text(f"{VERSION} {key}")
    print(f"fetch_ant: OK, ant {VERSION} -> {OUT / exe} (sha256 verified)")


if __name__ == "__main__":
    main()
