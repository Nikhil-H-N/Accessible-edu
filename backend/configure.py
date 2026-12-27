"""Interactive configuration, using only the Python standard library."""

import getpass
from pathlib import Path
import re
import secrets
import os
import tempfile


def configure(folder: Path, value: str):
    if len(value) < 15 or not re.fullmatch(r"[A-Za-z0-9._~+/=-]+", value):
        raise ValueError("Enter the full Gemini API key without quotes or spaces.")
    path = folder / ".env"
    source = path if path.exists() else folder / ".env.example"
    lines = source.read_text(encoding="utf-8-sig").splitlines()
    defaults = {
        "GEMINI_API_KEY": value,
        "GEMINI_MODEL": "gemini-3.5-flash-lite",
        "GEMINI_EMBEDDING_MODEL": "gemini-embedding-2",
        "SECRET_KEY": secrets.token_hex(32),
    }
    out = []
    seen = set()
    for line in lines:
        name, sep, raw = line.partition("=")
        name = name.strip().removeprefix("export ").strip()
        if not sep or name not in defaults:
            out.append(line)
            continue
        if name in seen:
            raise ValueError(
                "Duplicate " + name + " in .env. Keep one entry and retry."
            )
        seen.add(name)
        if name == "GEMINI_API_KEY" or not raw.strip().strip("\"'"):
            line = name + "=" + defaults[name]
        out.append(line)
    out.extend(k + "=" + v for k, v in defaults.items() if k not in seen)
    with tempfile.NamedTemporaryFile(
        mode="w", encoding="utf-8", dir=folder, delete=False
    ) as f:
        f.write("\n".join(out) + "\n")
    temp = Path(f.name)
    try:
        os.replace(temp, path)
    finally:
        temp.unlink(missing_ok=True)


if __name__ == "__main__":
    try:
        configure(
            Path(__file__).resolve().parent,
            getpass.getpass(
                "Paste your Gemini API key (hidden) and press Enter: "
            ).strip(),
        )
        print("Saved backend/.env locally. Start or restart start.cmd.")
    except (ValueError, OSError) as exc:
        raise SystemExit(str(exc))
