# update_pawn_font.py
# Voraussetzung einmalig im Terminal: pip install fonttools svgpathtools shapely

import math
import re
import xml.etree.ElementTree as ET
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from shapely.geometry import LineString, Point
from shapely.ops import unary_union
from svgpathtools import parse_path

FONT_PATH = "ludofont.ttf"
SVG_PATH = "white-pawn-svgrepo-com.svg"
TARGET_CODEPOINT = 0x265F

raw_svg = open(SVG_PATH, "r", encoding="utf-8-sig").read()
raw_svg = re.sub(r"^\s*(?:<!--[\s\S]*?-->\s*)+", "", raw_svg)
root = ET.fromstring(raw_svg)

stroke_shapes = []
for elem in root.iter():
    tag = elem.tag.split("}")[-1]
    sw = float(elem.attrib.get("stroke-width", 4.0))
    half_sw = sw / 2.0

    if tag == "path":
        d_attr = elem.attrib.get("d", "").strip()
        if not d_attr:
            continue
        path_obj = parse_path(d_attr)
        for sub in path_obj.continuous_subpaths():
            pts = []
            for seg in sub:
                steps = max(6, int(math.ceil(seg.length() / 1.0)))
                for i in range(steps + 1):
                    c = seg.point(i / float(steps))
                    pts.append((c.real, c.imag))
            if len(pts) >= 2:
                stroke_shapes.append(LineString(pts).buffer(half_sw, cap_style=1, join_style=1))
    elif tag == "circle":
        cx = float(elem.attrib.get("cx", 0))
        cy = float(elem.attrib.get("cy", 0))
        r = float(elem.attrib.get("r", 0))
        if r > 0:
            outer = Point(cx, cy).buffer(r + half_sw, resolution=32)
            inner = Point(cx, cy).buffer(max(0.1, r - half_sw), resolution=32)
            stroke_shapes.append(outer.difference(inner))

if not stroke_shapes:
    raise RuntimeError(f"Keine Vektor-Konturen in {SVG_PATH} gefunden.")

merged = unary_union(stroke_shapes)
polygons = [merged] if merged.geom_type == "Polygon" else list(merged.geoms)

src_x_min, src_y_min, src_x_max, src_y_max = merged.bounds
src_w = max(1e-6, src_x_max - src_x_min)
src_h = max(1e-6, src_y_max - src_y_min)
src_cx = (src_x_min + src_x_max) / 2.0
src_cy = (src_y_min + src_y_max) / 2.0

font = TTFont(FONT_PATH)
cmap = font.getBestCmap()
if TARGET_CODEPOINT not in cmap:
    raise RuntimeError("Zeichen U+265F wurde in ludofont.ttf nicht gefunden.")

glyph_name = cmap[TARGET_CODEPOINT]
glyf_table = font["glyf"]
hmtx_table = font["hmtx"]
os2_table = font["OS/2"]

old_glyph = glyf_table[glyph_name]
old_advance, _ = hmtx_table[glyph_name]

if old_glyph.numberOfContours > 0:
    old_glyph.recalcBounds(glyf_table)
    target_x_min, target_x_max = old_glyph.xMin, old_glyph.xMax
    target_y_min, target_y_max = old_glyph.yMin, old_glyph.yMax
else:
    target_y_min = int(os2_table.sTypoDescender * 0.4)
    target_y_max = int(os2_table.sTypoAscender * 0.92)
    target_h = target_y_max - target_y_min
    target_x_min = int((old_advance - target_h * 0.65) / 2)
    target_x_max = int(target_x_min + target_h * 0.65)

target_w = max(1, target_x_max - target_x_min)
target_h = max(1, target_y_max - target_y_min)
target_cx = (target_x_min + target_x_max) / 2.0
target_cy = (target_y_min + target_y_max) / 2.0

scale = min(target_w / src_w, target_h / src_h)

def write_ring(pen, coords, clockwise):
    pts = []
    for sx, sy in list(coords)[:-1]:
        fx = int(round(target_cx + (sx - src_cx) * scale))
        fy = int(round(target_cy - (sy - src_cy) * scale))
        if not pts or pts[-1] != (fx, fy):
            pts.append((fx, fy))
    if len(pts) < 3:
        return
    area = sum(
        (pts[i][0] * pts[(i + 1) % len(pts)][1] -
         pts[(i + 1) % len(pts)][0] * pts[i][1])
        for i in range(len(pts))
    )
    is_cw = area < 0
    if is_cw != clockwise:
        pts.reverse()
    pen.moveTo(pts[0])
    for pt in pts[1:]:
        pen.lineTo(pt)
    pen.closePath()

pen = TTGlyphPen(glyf_table)
for poly in polygons:
    write_ring(pen, poly.exterior.coords, clockwise=True)
    for interior in poly.interiors:
        write_ring(pen, interior.coords, clockwise=False)

new_glyph = pen.glyph()
new_glyph.recalcBounds(glyf_table)
glyf_table[glyph_name] = new_glyph
hmtx_table[glyph_name] = (old_advance, new_glyph.xMin)

font.save(FONT_PATH)
print(f"{SVG_PATH} mit Doppelkonturen in {FONT_PATH} (U+265F) gespeichert.")
