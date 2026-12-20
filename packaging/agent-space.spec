# PyInstaller spec for Agent Space (one spec, three platforms). Build from the repo root after `pnpm build`:
#   pyinstaller --noconfirm --clean packaging/agent-space.spec
# macOS -> dist/Agent Space.app   Windows -> dist/Agent-Space-Windows.exe   Linux -> dist/agent-space/ (folder)
import sys
from pathlib import Path
from PyInstaller.utils.hooks import collect_submodules

ROOT = Path(SPECPATH).parent
BACKEND = ROOT / "apps" / "backend"
UI = ROOT / "apps" / "frontend" / "dist"
assert (UI / "index.html").is_file(), "build the UI first: cd apps/frontend && pnpm install && pnpm build"

hidden = collect_submodules("uvicorn") + collect_submodules("asyncssh") + collect_submodules("keyring.backends") + collect_submodules("app")
if sys.platform.startswith("linux"):
    hidden += collect_submodules("secretstorage") + collect_submodules("jeepney")

a = Analysis(
    [str(ROOT / "packaging" / "launcher.py")],
    pathex=[str(BACKEND)],
    datas=[(str(UI), "frontend_dist")],
    hiddenimports=hidden,
    excludes=["tkinter", "pytest", "psycopg", "psycopg_binary", "IPython"],  # desktop build uses SQLite; PostgreSQL is for source installs
    noarchive=False,
)
pyz = PYZ(a.pure)
NAME = "Agent Space"

if sys.platform == "win32":
    exe = EXE(pyz, a.scripts, a.binaries, a.datas, [], name="Agent-Space-Windows", console=False, upx=False)
else:
    exe = EXE(pyz, a.scripts, [], exclude_binaries=True, name="agent-space", console=sys.platform.startswith("linux"), upx=False)
    coll = COLLECT(exe, a.binaries, a.datas, name="agent-space", upx=False)
    if sys.platform == "darwin":
        app = BUNDLE(coll, name=f"{NAME}.app", bundle_identifier="com.batucodes.agentspace",
                     info_plist={"CFBundleShortVersionString": "1.0.0", "CFBundleVersion": "1.0.0", "LSUIElement": True,
                                 "NSHumanReadableCopyright": "Agent Space", "LSMinimumSystemVersion": "12.0"})
