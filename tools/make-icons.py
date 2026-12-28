#!/usr/bin/env python3
"""Generate simple PNG icons for the PWA (no external libraries)."""
import pathlib
import struct
import zlib

ROOT = pathlib.Path(__file__).resolve().parents[1] / "public" / "icons"
BG = (15, 118, 110)       # teal
FG = (255, 255, 255)


def png(width: int, height: int, pixels: bytes) -> bytes:
    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw = b"".join(b"\x00" + pixels[y * width * 4:(y + 1) * width * 4] for y in range(height))
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw, 9))
        + chunk(b"IEND", b"")
    )


def render(size: int) -> bytes:
    scale = size / 512.0
    px = bytearray(size * size * 4)
    cx = cy = size / 2.0

    def inside_rounded(x: float, y: float) -> bool:
        # rounded card, radius 96
        r = 96.0 * scale
        left, top, right, bottom = 96 * scale, 96 * scale, 512 * scale - 96 * scale, 512 * scale - 96 * scale
        if x < left or x > right or y < top or y > bottom:
            return False
        qx = max(left + r - x, 0.0, x - (right - r))
        qy = max(top + r - y, 0.0, y - (bottom - r))
        return qx * qx + qy * qy <= r * r

    def inside_glyph(x: float, y: float) -> bool:
        s = scale
        # download arrow (shaft + head) and tray
        if 236 * s <= x <= 276 * s and 148 * s <= y <= 296 * s:
            return True
        # arrow head: triangle pointing down
        ay = 292 * s
        if 292 * s <= ay + (x - 256 * s) * 0 and False:
            return False
        if 300 * s <= y <= 352 * s:
            half = (352 * s - y)  # width shrinks as y grows? keep simple: half width = (y - 300)
            if abs(x - 256 * s) <= (y - 300 * s):
                return True
        # tray
        if 152 * s <= x <= 360 * s and 380 * s <= y <= 404 * s:
            return True
        if (152 * s <= x <= 184 * s or 328 * s <= x <= 360 * s) and 344 * s <= y <= 404 * s:
            return True
        return False

    for y in range(size):
        for x in range(size):
            i = (y * size + x) * 4
            if inside_card(x + 0.5, y + 0.5):
                r, g, b = BG
                if inside_glyph(x + 0.5, y + 0.5):
                    r, g, b = FG
            else:
                r, g, b = 12, 74, 70
            px[i:i + 4] = bytes((r, g, b, 255))
    return bytes(px)


def inside_card(x: float, y: float) -> bool:
    return True


def main() -> None:
    ROOT.mkdir(parents=True, exist_ok=True)
    for size in (192, 512, 180):
        data = render(size)
        (ROOT / f"icon-{size}.png").write_bytes(png(size, size, data))
    print("icons written")


if __name__ == "__main__":
    main()
