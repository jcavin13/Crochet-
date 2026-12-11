#!/usr/bin/env python3
"""
Render PNG contact sheets for all frozen Pixel Crochet examples and 20 seeds per generator (D1).

Usage:
  cd repo/app && npx tsx src/core/pixel/export-contact-data.ts
  python3 ../docs/pixel/render_contact_sheets.py
"""
import json
import math
import os
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "_contact_data.json"

RELIEF_COLORS = {
    "plain": (244, 241, 234),
    "fp": (196, 127, 88),
    "bp": (118, 148, 179),
    "blo": (175, 196, 165),
    "flo": (214, 191, 143),
    "bobble": (166, 92, 92),
    "popcorn": (140, 74, 114),
    "puff": (189, 134, 96),
    "short": (210, 210, 210),
    "tall": (90, 110, 135),
}


def hex_to_rgb(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    try:
        return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))
    except Exception:
        return (220, 220, 220)


def cell_rgb(grid: dict, cell: dict, ring_idx: int = 0) -> tuple[int, int, int]:
    pal = {p["key"]: hex_to_rgb(p["hex"]) for p in grid.get("palette", [])}
    kind = cell.get("kind")
    if kind == "color":
        return pal.get(cell.get("key", "A"), (230, 230, 230))
    if kind == "filet":
        if cell.get("filled"):
            rc = grid.get("ringColors")
            if rc and ring_idx < len(rc):
                return pal.get(rc[ring_idx], (43, 58, 74))
            return (43, 58, 74)
        return (250, 248, 243)
    return RELIEF_COLORS.get(cell.get("stitch", "plain"), (240, 240, 240))


def draw_grid_into(draw: ImageDraw.ImageDraw, grid: dict, x0: int, y0: int, box_w: int, box_h: int):
    if grid["shape"] == "rect":
        W = grid["width"]
        H = grid["height"]
        cw = box_w / W
        ch = box_h / H
        s = min(cw, ch)
        gw = s * W
        gh = s * H
        ox = x0 + (box_w - gw) / 2
        oy = y0 + (box_h - gh) / 2
        for r in range(H):
            py = oy + (H - 1 - r) * s
            for c in range(W):
                px = ox + c * s
                col = cell_rgb(grid, grid["cells"][r][c])
                draw.rectangle([px, py, px + s, py + s], fill=col, outline=(190, 190, 190))
        draw.rectangle([ox, oy, ox + gw, oy + gh], outline=(70, 70, 70), width=1)
        return

    # Round grid
    plan = grid["plan"]
    max_r = plan[-1]["radiusMm"] if plan else 1.0
    rad_px = min(box_w, box_h) * 0.47
    cx = x0 + box_w / 2
    cy = y0 + box_h / 2
    scale = rad_px / max_r

    for r_idx, p in enumerate(plan):
        r_in = p["innerRadiusMm"] * scale
        r_out = p["radiusMm"] * scale
        S = p["sectors"]
        dtheta = 2 * math.pi / S
        for s_idx in range(S):
            a0 = s_idx * dtheta
            a1 = (s_idx + 1) * dtheta
            col = cell_rgb(grid, grid["cells"][r_idx][s_idx], r_idx)
            steps = max(2, int(math.ceil(dtheta * r_out / 5)))
            pts = []
            for k in range(steps + 1):
                a = a0 + (a1 - a0) * (k / steps)
                pts.append((cx + r_out * math.cos(a), cy - r_out * math.sin(a)))
            if r_in > 0.5:
                for k in range(steps, -1, -1):
                    a = a0 + (a1 - a0) * (k / steps)
                    pts.append((cx + r_in * math.cos(a), cy - r_in * math.sin(a)))
            else:
                pts.append((cx, cy))
            draw.polygon(pts, fill=col, outline=(165, 165, 165))

    # Draw red seam ray
    outer_s = plan[-1]["sectors"] if plan else 1
    seam = grid.get("seamSpoke", 0) or 0
    sa = (seam / outer_s) * 2 * math.pi
    draw.line(
        [(cx, cy), (cx + (rad_px + 4) * math.cos(sa), cy - (rad_px + 4) * math.sin(sa))],
        fill=(205, 45, 45),
        width=2,
    )


def render_sheet(title: str, items: list[dict], cols: int, out_file: Path, tile_w: int = 210, tile_h: int = 235):
    rows = math.ceil(len(items) / cols)
    pad = 16
    header_h = 38
    img_w = cols * tile_w + (cols + 1) * pad
    img_h = header_h + rows * tile_h + (rows + 1) * pad
    img = Image.new("RGB", (img_w, img_h), (252, 251, 248))
    draw = ImageDraw.Draw(img)
    font = ImageFont.load_default()
    draw.text((pad, 12), title, fill=(30, 35, 42), font=font)

    for idx, item in enumerate(items):
        col = idx % cols
        row = idx // cols
        tx = pad + col * (tile_w + pad)
        ty = header_h + pad + row * (tile_h + pad)
        draw.rectangle([tx, ty, tx + tile_w, ty + tile_h], fill=(255, 255, 255), outline=(215, 212, 205), width=1)
        draw_grid_into(draw, item["grid"], tx + 8, ty + 8, tile_w - 16, tile_h - 46)
        label = item["label"][:32]
        sub = item["sub"][:34]
        draw.text((tx + 8, ty + tile_h - 32), label, fill=(25, 30, 38), font=font)
        is_ok = item.get("ok", "OK" in item["sub"])
        sub_col = (35, 120, 60) if is_ok else (190, 50, 40)
        draw.text((tx + 8, ty + tile_h - 18), sub, fill=sub_col, font=font)

    img.save(out_file)
    print(f"Wrote {out_file.name} ({img_w}x{img_h}, {len(items)} tiles)")


def main():
    raw = json.loads(DATA.read_text("utf-8"))
    render_sheet(
        "Pixel Crochet - All 19 Frozen Examples (D1)",
        raw["examples"],
        cols=5,
        out_file=ROOT / "contact-sheet-examples.png",
        tile_w=230,
        tile_h=255,
    )

    rect_flat = []
    for tech, items in raw["rectSeeds"].items():
        for it in items:
            rect_flat.append({"label": f"{tech}: {it['label']}", "sub": it["sub"], "grid": it["grid"]})
    render_sheet(
        "Pixel Crochet - Rectangular Generators (20 Seeds x 4 Techniques = 80 Designs)",
        rect_flat,
        cols=10,
        out_file=ROOT / "contact-sheet-rect-seeds.png",
        tile_w=175,
        tile_h=195,
    )

    round_flat = []
    for tech, items in raw["roundSeeds"].items():
        for it in items:
            round_flat.append({"label": f"{tech}: {it['label']}", "sub": it["sub"], "grid": it["grid"]})
    render_sheet(
        "Pixel Crochet - Round Generators (20 Seeds x 3 Techniques = 60 Designs)",
        round_flat,
        cols=10,
        out_file=ROOT / "contact-sheet-round-seeds.png",
        tile_w=175,
        tile_h=195,
    )

    # Clean temporary JSON dump
    if DATA.exists():
        DATA.unlink()


if __name__ == "__main__":
    main()
