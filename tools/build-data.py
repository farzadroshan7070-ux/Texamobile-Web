#!/usr/bin/env python3
"""Copy the bundled 1404.abnieh package into the web app's public/data folder.

Sources (in the Texamobile repo):
  data/imetre/1404.abnieh.json  (full package: booklet, chapters, 1565 items)
  data/imetre/catalog.json      (package metadata)
Outputs:
  public/data/1404.abnieh.json
  public/data/catalog.json
  public/data/rows-1404.abnieh.json  (compact item rows used by the app)
"""
import hashlib
import json
import pathlib
import shutil
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
PUBLIC = pathlib.Path(__file__).resolve().parents[1] / "public" / "data"


def main() -> int:
    src_dir = ROOT / "data" / "imetre"
    pkg_src = src_dir / "1404.abnieh.json"
    if not pkg_src.exists():
        print(f"missing source package: {pkg_src}", file=sys.stderr)
        return 1
    PUBLIC.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(pkg_src, PUBLIC / "1404.abnieh.json")
    shutil.copyfile(src_dir / "catalog.json", PUBLIC / "catalog.json")
    raw = pkg_src.read_bytes()
    pkg = json.loads(raw)
    items = [r for r in pkg["records"] if r.get("kind") == "item"]
    rows = []
    for r in items:
        a = r["attributes"]
        pricing = a.get("pricing") or "unit"
        rows.append([
            a.get("code", ""),
            a.get("title", ""),
            a.get("unit", ""),
            a.get("chapter", ""),
            a.get("group", ""),
            a.get("rowKind") or "base",
            pricing,
            0 if pricing == "star" else (a.get("unitPrice") or 0),
            1 if a.get("appendix") == "1" else 0,
        ])
    (PUBLIC / "rows-1404.abnieh.json").write_text(
        json.dumps(rows, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    digest = hashlib.sha256(raw).hexdigest()
    print(f"items={len(rows)} checksum={digest}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
