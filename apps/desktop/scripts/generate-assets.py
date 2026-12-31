#!/usr/bin/env python3
"""
Generates crisp, standard Windows installer graphics for Prism:
  - build/icon.png (512x512 RGBA PNG)
  - build/icon.ico (multi-size 16, 24, 32, 48, 64, 128, 256 PNG-in-ICO Windows icon)
  - build/installerSidebar.bmp (164x314 24-bit Windows BMP for NSIS Welcome/Finish pages)
  - build/installerHeader.bmp (150x57 24-bit Windows BMP for NSIS Wizard Header)
  - build/LICENSE.txt (copied from repo LICENSE)
Zero external image libraries required — pure Python stdlib (zlib + struct)!
"""
import math
import os
import shutil
import struct
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD_DIR = os.path.join(ROOT, "build")
REPO_LICENSE = os.path.join(ROOT, "..", "..", "LICENSE")
os.makedirs(BUILD_DIR, exist_ok=True)


def clamp(v, lo=0, hi=255):
    return max(lo, min(hi, int(round(v))))


def lerp(a, b, t):
    return a + (b - a) * t


def blend(bg, fg, alpha):
    a = max(0.0, min(1.0, alpha))
    return (
        clamp(bg[0] * (1 - a) + fg[0] * a),
        clamp(bg[1] * (1 - a) + fg[1] * a),
        clamp(bg[2] * (1 - a) + fg[2] * a),
        clamp(bg[3] + (255 - bg[3]) * a),
    )


def dist_segment(px, py, x1, y1, x2, y2):
    dx, dy = x2 - x1, y2 - y1
    l2 = dx * dx + dy * dy
    if l2 == 0:
        return math.hypot(px - x1, py - y1)
    t = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / l2))
    return math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))


def sdf_rounded_rect(x, y, cx, cy, hw, hh, r):
    qx = abs(x - cx) - (hw - r)
    qy = abs(y - cy) - (hh - r)
    return math.hypot(max(qx, 0.0), max(qy, 0.0)) + min(max(qx, qy), 0.0) - r


def draw_prism_mark(px, py, size, bg_mode="icon"):
    """Draws the crisp Prism layered geometric diamond mark on Cobalt surface."""
    u = px / size
    v = py / size

    if bg_mode == "icon":
        d_box = sdf_rounded_rect(u, v, 0.5, 0.5, 0.45, 0.45, 0.12)
        if d_box > 1.5 / size:
            return (0, 0, 0, 0)
        box_alpha = max(0.0, min(1.0, 0.5 - d_box * size))
        # Subtle architectural Cobalt gradient (#1d4ed8 -> #1e3a8a)
        grad = (u * 0.35 + v * 0.65)
        r = clamp(lerp(37, 23, grad))
        g = clamp(lerp(99, 55, grad))
        b = clamp(lerp(235, 165, grad))
        col = (r, g, b, clamp(box_alpha * 255))
    else:
        col = (0, 0, 0, 0)

    # 3 crisp stacked isometric layers matching Prism Lucide Layers brand mark
    stroke = 0.036
    # Top diamond
    segs_top = [
        (0.50, 0.24, 0.77, 0.38),
        (0.77, 0.38, 0.50, 0.52),
        (0.50, 0.52, 0.23, 0.38),
        (0.23, 0.38, 0.50, 0.24),
    ]
    # Middle chevron
    segs_mid = [
        (0.23, 0.52, 0.50, 0.66),
        (0.50, 0.66, 0.77, 0.52),
    ]
    # Bottom chevron
    segs_bot = [
        (0.23, 0.65, 0.50, 0.79),
        (0.50, 0.79, 0.77, 0.65),
    ]

    min_d_top = min(dist_segment(u, v, *s) for s in segs_top)
    min_d_mid = min(dist_segment(u, v, *s) for s in segs_mid)
    min_d_bot = min(dist_segment(u, v, *s) for s in segs_bot)

    # Soft translucent fill inside top diamond
    if abs(u - 0.5) / 0.27 + abs(v - 0.38) / 0.14 <= 1.0:
        col = blend(col, (255, 255, 255, 255), 0.18)

    for d, alpha_mul in [(min_d_top, 1.0), (min_d_mid, 0.90), (min_d_bot, 0.75)]:
        aa = max(0.0, min(1.0, (stroke - d) * size * 0.9 + 0.5)) * alpha_mul
        if aa > 0:
            col = blend(col, (255, 255, 255, 255), aa)

    return col


def encode_png(width, height, rgba_rows):
    raw = bytearray()
    for row in rgba_rows:
        raw.append(0)  # filter type 0
        raw.extend(row)

    def chunk(tag, data):
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(bytes(raw), 9))
        + chunk(b"IEND", b"")
    )


def render_icon_png(size):
    rows = []
    for y in range(size):
        row = bytearray()
        for x in range(size):
            r, g, b, a = draw_prism_mark(x + 0.5, y + 0.5, size, "icon")
            row.extend((r, g, b, a))
        rows.append(row)
    return encode_png(size, size, rows)


def write_ico(path, sizes):
    images = [(sz, render_icon_png(sz)) for sz in sizes]
    header = struct.pack("<HHH", 0, 1, len(images))
    entries = bytearray()
    offset = 6 + 16 * len(images)
    for sz, data in images:
        dim = 0 if sz >= 256 else sz
        entries.extend(struct.pack("<BBBBHHII", dim, dim, 0, 0, 1, 32, len(data), offset))
        offset += len(data)
    with open(path, "wb") as f:
        f.write(header)
        f.write(entries)
        for _, data in images:
            f.write(data)


def write_bmp24(path, width, height, pixel_fn):
    """Writes a standard 24-bit uncompressed Windows BMP (bottom-up rows, 4-byte padded)."""
    row_stride = (width * 3 + 3) & ~3
    pad = b"\x00" * (row_stride - width * 3)
    pixels = bytearray()
    for y in range(height - 1, -1, -1):
        for x in range(width):
            r, g, b = pixel_fn(x, y, width, height)
            pixels.extend((b, g, r))
        pixels.extend(pad)

    file_size = 54 + len(pixels)
    bmp_header = struct.pack("<2sIHHI", b"BM", file_size, 0, 0, 54)
    dib_header = struct.pack(
        "<IIIHHIIIIII", 40, width, height, 1, 24, 0, len(pixels), 2835, 2835, 0, 0
    )
    with open(path, "wb") as f:
        f.write(bmp_header)
        f.write(dib_header)
        f.write(pixels)


def sidebar_pixel(x, y, w, h):
    # Rich obsidian-cobalt gradient sidebar (164x314) with subtle geometric Prism emblem
    t = y / float(h)
    r = lerp(17, 29, t)
    g = lerp(24, 78, t)
    b = lerp(39, 216, t)
    # Subtle architectural diagonal sheen
    diag = (x * 0.6 + y * 0.4) / float(w + h)
    if 0.42 < diag < 0.56:
        boost = 1.0 - abs(diag - 0.49) / 0.07
        r = min(255, r + boost * 14)
        g = min(255, g + boost * 20)
        b = min(255, b + boost * 28)

    col = (clamp(r), clamp(g), clamp(b), 255)
    # Draw crisp emblem centered near top third
    ex = x - (w - 92) / 2.0
    ey = y - 56.0
    if 0 <= ex < 92 and 0 <= ey < 92:
        mark = draw_prism_mark(ex + 0.5, ey + 0.5, 92, "mark")
        col = blend(col, mark, mark[3] / 255.0)
    return (col[0], col[1], col[2])


def header_pixel(x, y, w, h):
    # Clean light alabaster header (150x57) with cobalt Prism badge on right
    col = (248, 248, 246, 255)
    if y >= h - 2:
        return (226, 225, 218)
    ex = x - (w - 46)
    ey = y - 8
    if 0 <= ex < 38 and 0 <= ey < 38:
        mark = draw_prism_mark(ex + 0.5, ey + 0.5, 38, "icon")
        col = blend(col, mark, mark[3] / 255.0)
    return (col[0], col[1], col[2])


def main():
    png_512 = render_icon_png(512)
    with open(os.path.join(BUILD_DIR, "icon.png"), "wb") as f:
        f.write(png_512)

    write_ico(os.path.join(BUILD_DIR, "icon.ico"), [16, 24, 32, 48, 64, 128, 256])
    write_bmp24(os.path.join(BUILD_DIR, "installerSidebar.bmp"), 164, 314, sidebar_pixel)
    write_bmp24(os.path.join(BUILD_DIR, "installerHeader.bmp"), 150, 57, header_pixel)

    if os.path.exists(REPO_LICENSE):
        shutil.copyfile(REPO_LICENSE, os.path.join(BUILD_DIR, "LICENSE.txt"))
    else:
        with open(os.path.join(BUILD_DIR, "LICENSE.txt"), "w", encoding="utf-8") as f:
            f.write("MIT License - Prism\n")

    print("[assets] Generated icon.png, icon.ico, installerSidebar.bmp, installerHeader.bmp, LICENSE.txt")


if __name__ == "__main__":
    main()
