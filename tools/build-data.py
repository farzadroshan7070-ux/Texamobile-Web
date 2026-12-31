#!/usr/bin/env python3
"""Copy the bundled 1404 packages into the web app's public/data folder.

Sources (in the Texamobile repo, gitignored):
  data/imetre/catalog.json                 (package metadata for every branch)
  data/imetre/<packageId>.json             (full package: booklet, chapters, items)
Outputs (in web/public/data):
  <packageId>.json
  catalog.json
  rows-<packageId>.json                    (compact item rows used by the app)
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
    catalog_src = src_dir / "catalog.json"
    if not catalog_src.exists():
        print(f"missing source catalog: {catalog_src}", file=sys.stderr)
        return 1
    PUBLIC.mkdir(parents=True, exist_ok=True)
    catalog = json.loads(catalog_src.read_text(encoding="utf-8"))
    shutil.copyfile(catalog_src, PUBLIC / "catalog.json")
    for entry in catalog.get("packages", []):
        package_id = entry["packageId"]
        pkg_src = src_dir / entry.get("file", f"{package_id}.json")
        if not pkg_src.exists():
            print(f"missing source package: {pkg_src}", file=sys.stderr)
            return 1
        shutil.copyfile(pkg_src, PUBLIC / f"{package_id}.json")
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
        (PUBLIC / f"rows-{package_id}.json").write_text(
            json.dumps(rows, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
        )
        digest = hashlib.sha256(raw).hexdigest()
        print(f"{package_id}: items={len(rows)} checksum={digest}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
