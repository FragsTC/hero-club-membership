#!/usr/bin/env python3
"""Build a uniform mockup review board from a JSON spec.

Usage:
    python3 build_board.py SPEC.json [-o OUT_DIR]

Writes OUT_DIR/board.html (default: next to the spec) and prints every
warning it found. The board is one self-contained HTML file: logos and fonts
are embedded, so it can be emailed, opened offline or published as is.

See references/spec-format.md for the spec fields.
"""

import argparse
import base64
import html
import io
import json
import re
import sys
from datetime import date
from pathlib import Path

from PIL import Image

import garments as G

MAX_EMBED_PX = 1400
ALPHA_FLOOR = 8           # alpha below this counts as empty when trimming
KNOCKOUT_TOLERANCE = 40   # per-channel distance for removing a solid background
MIN_CONTRAST = 3.0        # WCAG large-graphic threshold
MIN_EMBROIDERY_H_IN = 0.75
MIN_EMBROIDERY_TEXT_IN = 0.25
DOT = " · "


class SpecError(ValueError):
    pass


# --------------------------------------------------------------------------
# Colour helpers
# --------------------------------------------------------------------------

def hex_to_rgb(value):
    m = re.fullmatch(r"#?([0-9a-fA-F]{6})", str(value).strip())
    if not m:
        raise SpecError(f"'{value}' is not a #rrggbb colour")
    h = m.group(1)
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def rgb_to_hex(rgb):
    return "#" + "".join(f"{max(0, min(255, round(c))):02x}" for c in rgb)


def luminance(hex_color):
    def chan(c):
        c /= 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (chan(c) for c in hex_to_rgb(hex_color))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    la, lb = sorted((luminance(a), luminance(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def mix(a, b, t):
    ra, rb = hex_to_rgb(a), hex_to_rgb(b)
    return rgb_to_hex(tuple(x + (y - x) * t for x, y in zip(ra, rb)))


def outline_for(fill):
    """A seam/outline colour that shows on the given fill."""
    return mix(fill, "#000000", 0.38) if luminance(fill) > 0.08 else mix(fill, "#ffffff", 0.32)


def color_entry(value, field):
    """Accept '#hex' or {'hex': ..., 'name': ...}; return (hex, name)."""
    if isinstance(value, dict):
        hexv = value.get("hex")
        name = value.get("name") or hexv
    else:
        hexv, name = value, value
    if hexv is None:
        raise SpecError(f"{field} needs a colour")
    return rgb_to_hex(hex_to_rgb(hexv)), name


# --------------------------------------------------------------------------
# Art (logos) and fonts
# --------------------------------------------------------------------------

def _png_data_uri(img):
    buf = io.BytesIO()
    img.save(buf, "PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


def _knockout(img, hex_color):
    target = hex_to_rgb(hex_color)
    px = img.load()
    for y in range(img.height):
        for x in range(img.width):
            r, g, b, a = px[x, y]
            if all(abs(c - t) <= KNOCKOUT_TOLERANCE for c, t in zip((r, g, b), target)):
                px[x, y] = (r, g, b, 0)
    return img


def _dominant_color(img):
    small = img.copy()
    small.thumbnail((160, 160))
    counts = {}
    for r, g, b, a in small.getdata():
        if a > 128:
            key = (r // 16 * 16, g // 16 * 16, b // 16 * 16)
            counts[key] = counts.get(key, 0) + 1
    if not counts:
        return "#000000"
    return rgb_to_hex(max(counts, key=counts.get))


def load_raster(path, knockout=None, trim=True):
    img = Image.open(path).convert("RGBA")
    if knockout:
        img = _knockout(img, knockout)
    if trim:
        bbox = img.getchannel("A").point(lambda a: 255 if a >= ALPHA_FLOOR else 0).getbbox()
        if bbox is None:
            raise SpecError(f"{path} is fully transparent")
        img = img.crop(bbox)
    if img.width > MAX_EMBED_PX:
        img = img.resize((MAX_EMBED_PX, round(img.height * MAX_EMBED_PX / img.width)),
                         Image.LANCZOS)
    return img


def tint(img, hex_color):
    """Recolour a one-colour logo, keeping its alpha (edges stay smooth)."""
    solid = Image.new("RGBA", img.size, hex_to_rgb(hex_color) + (255,))
    solid.putalpha(img.getchannel("A"))
    return solid


def _svg_size(text):
    m = re.search(r'viewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)', text)
    if m:
        return float(m.group(1)), float(m.group(2))
    w = re.search(r'\bwidth="([\d.]+)', text)
    h = re.search(r'\bheight="([\d.]+)', text)
    if w and h:
        return float(w.group(1)), float(h.group(1))
    raise SpecError("SVG logo needs a viewBox or width/height")


def _raster_variants(logo_id, cfg, path):
    img = load_raster(path, cfg.get("knockout"), cfg.get("trim", True))
    tints = cfg.get("tints")
    if not tints:
        return {"as supplied": {"uri": _png_data_uri(img), "w": img.width,
                                "h": img.height, "color": _dominant_color(img)}}
    variants = {}
    for name, value in tints.items():
        hexv, _ = color_entry(value, f"logo '{logo_id}' tint '{name}'")
        variants[name] = {"uri": _png_data_uri(tint(img, hexv)),
                          "w": img.width, "h": img.height, "color": hexv}
    return variants


def load_logos(spec, base):
    """Return {logo_id: {variants: {tint_name: {uri,w,h,color}}, description}}."""
    logos = {}
    for logo_id, cfg in spec.get("logos", {}).items():
        path = (base / cfg["file"]).resolve()
        if not path.exists():
            raise SpecError(f"logo '{logo_id}': file not found: {path}")
        if path.suffix.lower() == ".svg":
            text = path.read_text()
            w, h = _svg_size(text)
            uri = "data:image/svg+xml;base64," + base64.b64encode(text.encode()).decode()
            variants = {"as supplied": {"uri": uri, "w": w, "h": h,
                                        "color": cfg.get("color", "#000000")}}
        else:
            variants = _raster_variants(logo_id, cfg, path)
        logos[logo_id] = {"variants": variants,
                          "description": cfg.get("description", logo_id)}
    return logos


def load_fonts(spec, base):
    css = []
    for f in spec.get("fonts", []):
        path = (base / f["file"]).resolve()
        if not path.exists():
            raise SpecError(f"font file not found: {path}")
        fmt = {"woff2": "woff2", "woff": "woff", "ttf": "truetype", "otf": "opentype"}.get(
            path.suffix.lower().lstrip("."), "woff2")
        data = base64.b64encode(path.read_bytes()).decode()
        css.append(
            f"@font-face{{font-family:'{f['family']}';font-weight:{f.get('weight', 400)};"
            f"font-style:{f.get('style', 'normal')};"
            f"src:url(data:font/{fmt};base64,{data}) format('{fmt}');}}")
    return "\n".join(css)


# --------------------------------------------------------------------------
# Placements
# --------------------------------------------------------------------------

def pick_variant(logo, garment_hex, wanted=None):
    variants = logo["variants"]
    if wanted:
        if wanted not in variants:
            raise SpecError(f"tint '{wanted}' not defined; have {', '.join(variants)}")
        return wanted
    return max(variants, key=lambda n: contrast(variants[n]["color"], garment_hex))


def resolve_placement(g, p, logos, warnings):
    """Size and position one placement. Returns a dict for drawing and tables."""
    spot_name = p.get("spot")
    problem = G.spot_problem(g["type"], spot_name)
    if problem:
        warnings.append(f"{spot_name}: {problem}. Skipped.")
        return None
    spot = G.SPOTS[spot_name]
    method = p.get("method") or g.get("method") or "embroidery"
    art = dict(spot=spot_name, label=spot.label, view=spot.view, method=method)

    if "text" in p:
        art.update(_text_art(g, p, spot, warnings))
    else:
        art.update(_logo_art(g, p, spot, logos, warnings))

    ratio = contrast(art["color"], g["hex"])
    art["contrast"] = ratio
    if ratio < MIN_CONTRAST:
        warnings.append(f"{spot.label}: {art['color']} on {g['color_name']} is only "
                        f"{ratio:.1f}:1 contrast. It will be hard to read.")
    _method_checks(g, art, warnings)
    _position(g, art, spot)
    return art


def _logo_art(g, p, spot, logos, warnings):
    logo_id = p.get("logo")
    if logo_id not in logos:
        raise SpecError(f"{g['id']} {spot.label}: unknown logo '{logo_id}'")
    logo = logos[logo_id]
    variant = pick_variant(logo, g["hex"], p.get("tint"))
    v = logo["variants"][variant]
    aspect = v["h"] / v["w"]
    if "width_in" in p:
        w_in = float(p["width_in"])
    else:
        w_in = min(spot.default_w, spot.max_h / aspect)
    h_in = w_in * aspect
    if w_in > spot.max_w + 1e-6:
        warnings.append(f"{spot.label}: {w_in:g} in wide is over the usual {spot.max_w:g} in "
                        f"maximum for this spot.")
    if h_in > spot.max_h + 1e-6:
        warnings.append(f"{spot.label}: art is {h_in:.2f} in tall, over the usual "
                        f"{spot.max_h:g} in for this spot. Try a narrower width or a "
                        f"stacked version of the logo.")
    desc = logo["description"] if variant == "as supplied" else f"{variant} {logo['description']}"
    return dict(kind="logo", ref=f"art-{_slug(logo_id)}-{_slug(variant)}", w_in=w_in,
                h_in=h_in, color=v["color"], variant=variant, desc=desc)


def _text_art(g, p, spot, warnings):
    text = str(p["text"])
    h_in = float(p.get("letter_height_in", 0.5))
    color = p.get("color")
    if color is None:
        on_white = contrast("#ffffff", g["hex"]) >= contrast("#111111", g["hex"])
        color = "#ffffff" if on_white else "#111111"
    color, _ = color_entry(color, f"{g['id']} text colour")
    est_w = h_in / 0.7 * 0.56 * len(text)
    w_in = float(p.get("width_in", est_w))
    if w_in > spot.max_w + 1e-6:
        warnings.append(f"{spot.label}: text '{text}' is about {w_in:.1f} in wide, over "
                        f"the usual {spot.max_w:g} in.")
    return dict(kind="text", text=text, w_in=w_in, h_in=h_in, color=color,
                font=p.get("font", "sans-serif"), weight=p.get("weight", 700),
                fit=("width_in" in p), desc=f"the text “{text}”")


def _method_checks(g, art, warnings):
    m = art["method"]
    if m == "embroidery":
        small = MIN_EMBROIDERY_TEXT_IN if art["kind"] == "text" else MIN_EMBROIDERY_H_IN
        if art["h_in"] < small:
            warnings.append(f"{art['label']}: {art['h_in']:.2f} in tall is small for "
                            f"embroidery. Thin strokes, small marks (®, ℠) and "
                            f"letters under 0.25 in will fill in.")
        if g["type"] == "hi_vis_vest":
            warnings.append(f"{art['label']}: embroidery puckers hi-vis mesh. Heat "
                            f"transfer is the usual choice.")
    if g["type"] == "cap" and m in ("screen_print", "dtg"):
        warnings.append(f"{art['label']}: caps are usually embroidered or patched, not "
                        f"{m.replace('_', ' ')}.")


def _position(g, art, spot):
    ppi = g["ppi"]
    w, h = art["w_in"] * ppi, art["h_in"] * ppi
    art["w"], art["h"], art["rotate"] = w, h, 0.0
    if g["type"] == "cap":
        art["x"], art["y"] = G.cap_spot_box(art["spot"], w, h)
        return
    if art["spot"].endswith("_sleeve"):
        cx, cy, angle = G.sleeve_geometry(g["sleeve"], art["spot"] == "left_sleeve")
        art["x"], art["y"], art["rotate"] = cx - w / 2, cy - h / 2, angle
        return
    top = G.TOP_OVERRIDES.get((g["type"], art["spot"]), spot.top_in)
    art["x"] = G.CENTER_X + spot.offset_in * ppi - w / 2
    art["y"] = G.HPS_Y + top * ppi


VEST_TAPE = [(92, 248, 216, 20), (92, 292, 216, 20), (130, 58, 20, 190), (250, 58, 20, 190)]


def vest_overlap(art):
    """True if art overlaps the reflective tape drawn on the vest."""
    x, y, w, h = art["x"], art["y"], art["w"], art["h"]
    return any(x < bx + bw and x + w > bx and y < by + bh and y + h > by
               for bx, by, bw, bh in VEST_TAPE)


# --------------------------------------------------------------------------
# Garments
# --------------------------------------------------------------------------

def normalize_garment(raw, i):
    gid = raw.get("id") or f"garment-{i + 1}"
    gtype = raw.get("type")
    if gtype not in G.GARMENT_TYPES:
        raise SpecError(f"{gid}: type must be one of {', '.join(G.GARMENT_TYPES)}")
    ppi, sleeve, label = G.GARMENT_TYPES[gtype]
    hexv, name = color_entry(raw.get("color"), f"{gid} color")
    trim_hex, trim_name = color_entry(raw.get("trim", hexv), f"{gid} trim")
    sleeve = raw.get("sleeve", sleeve)
    if gtype in ("tee", "polo", "button_up") and sleeve not in ("short", "long"):
        raise SpecError(f"{gid}: sleeve must be short or long")
    if gtype in ("softshell", "hoodie"):
        sleeve = "long"
    return dict(id=_slug(gid), type=gtype, ppi=ppi, sleeve=sleeve,
                label=raw.get("label", label), hex=hexv, color_name=name,
                trim=trim_hex, trim_name=trim_name, method=raw.get("method"),
                style=raw.get("style", ""), notes=raw.get("notes", ""),
                placements=raw.get("placements", []))


def _boxes_overlap(a, b):
    return (a["x"] < b["x"] + b["w"] and a["x"] + a["w"] > b["x"]
            and a["y"] < b["y"] + b["h"] and a["y"] + a["h"] > b["y"])


def _overlap_warnings(arts):
    out = []
    for i, a in enumerate(arts):
        for b in arts[i + 1:]:
            if a["view"] == b["view"] and not (a["rotate"] or b["rotate"]) \
                    and _boxes_overlap(a, b):
                out.append(f"{a['label']} and {b['label']} overlap. Shrink one or move "
                           f"it to another spot.")
    return out


def build_garment(g, logos):
    warnings = []
    arts = [a for a in (resolve_placement(g, p, logos, warnings) for p in g["placements"]) if a]
    warnings += _overlap_warnings(arts)
    if g["type"] == "hi_vis_vest":
        if luminance(g["hex"]) < 0.45:
            warnings.append("Hi-vis vests need certified fluorescent yellow-green, orange "
                            "or red background material. This colour won't meet "
                            "ANSI/ISEA 107.")
        for a in arts:
            if vest_overlap(a):
                warnings.append(f"{a['label']}: art overlaps the reflective tape. "
                                f"Decoration must not cover retroreflective material.")
    if not arts:
        warnings.append("No decoration placed on this garment.")
    return dict(g, arts=arts, warnings=warnings)


def _slug(text):
    return re.sub(r"[^a-z0-9]+", "-", str(text).lower()).strip("-") or "x"


def _palette(g):
    return {"fill": g["hex"], "line": outline_for(g["hex"]),
            "trim": g["trim"], "trim_line": outline_for(g["trim"])}


def garment_symbol(g, view):
    c = _palette(g)
    if g["type"] == "cap":
        body = G.draw_cap(view, c)
    else:
        hem = 345 if g["type"] == "softshell" else 335
        path = G.body_path(view, g["sleeve"], hem_y=hem,
                           curved_hem=g["type"] == "button_up")
        body = (f'<path d="{path}" fill="{c["fill"]}" stroke="{c["line"]}" '
                f'stroke-width="1.5" stroke-linejoin="round"/>'
                f'<path d="{path}" fill="url(#shade)"/>'
                + G.details(g["type"], view, g["sleeve"], c))
    arts = "".join(_art_markup(a) for a in g["arts"] if a["view"] == view)
    return (f'<symbol id="g-{g["id"]}-{view}" viewBox="{G.VIEWBOX}">'
            f'{body}{arts}</symbol>')


def _art_markup(a):
    filt = ' filter="url(#stitch)"' if a["method"] in ("embroidery", "patch") else ""
    rot = ""
    if a["rotate"]:
        cx, cy = a["x"] + a["w"] / 2, a["y"] + a["h"] / 2
        rot = f' transform="rotate({a["rotate"]:.1f} {cx:.1f} {cy:.1f})"'
    if a["kind"] == "logo":
        return (f'<use href="#{a["ref"]}" x="{a["x"]:.1f}" y="{a["y"]:.1f}" '
                f'width="{a["w"]:.1f}" height="{a["h"]:.1f}"{filt}{rot}/>')
    size = a["h"] / 0.7
    fit = (f' textLength="{a["w"]:.1f}" lengthAdjust="spacingAndGlyphs"'
           if a["fit"] else "")
    return (f'<text x="{a["x"] + a["w"] / 2:.1f}" y="{a["y"] + a["h"]:.1f}" '
            f'text-anchor="middle" font-family="{html.escape(a["font"])}" '
            f'font-weight="{a["weight"]}" font-size="{size:.1f}" fill="{a["color"]}"'
            f'{fit}{filt}{rot}>{html.escape(a["text"])}</text>')


# --------------------------------------------------------------------------
# Image-generation prompts
# --------------------------------------------------------------------------

METHOD_WORDS = {
    "embroidery": "embroidered", "screen_print": "screen-printed", "dtf": "heat-pressed (DTF)",
    "heat_transfer": "heat-transfer", "dtg": "direct-to-garment printed",
    "patch": "sewn-on patch of", "laser_etch": "laser-etched",
}


def image_prompt(g, view):
    sleeves = "" if g["sleeve"] == "none" else f", {g['sleeve']} sleeves"
    trim = f" with {g['trim_name']} trim" if g["trim"] != g["hex"] else ""
    arts = [a for a in g["arts"] if a["view"] == view]
    deco = "; ".join(
        f"{METHOD_WORDS.get(a['method'], a['method'])} {a['desc']} on the "
        f"{a['label'].lower()}, about {a['w_in']:.1f} in wide" for a in arts
    ) or "no decoration"
    style = f" {g['style']}." if g["style"] else ""
    return (f"Photorealistic product photo of a {g['color_name']} {g['label'].lower()}"
            f"{sleeves}{trim}, {view} view on an invisible mannequin, plain light grey "
            f"studio background, soft even light.{style} Decoration: {deco}. Reproduce the "
            f"attached logo exactly as supplied: same letterforms, proportions and colour. "
            f"Do not redraw it or add any other text, logos or graphics.")


# --------------------------------------------------------------------------
# HTML
# --------------------------------------------------------------------------

CSS = """
:root{--bg:#f6f7f9;--card:#fff;--ink:#16202b;--muted:#5b6673;--line:#dde2e8;
--stage:#eef1f4;--warn-bg:#fff6e0;--warn-ink:#6b4a00;--accent:#0b5cad}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#11161c;
--card:#1a2129;--ink:#e8edf2;--muted:#9aa6b2;--line:#2c3540;--stage:#2a333e;
--warn-bg:#3a2e12;--warn-ink:#ffd98a;--accent:#7cb8ff}}
:root[data-theme="dark"]{--bg:#11161c;--card:#1a2129;--ink:#e8edf2;--muted:#9aa6b2;
--line:#2c3540;--stage:#2a333e;--warn-bg:#3a2e12;--warn-ink:#ffd98a;--accent:#7cb8ff}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);
font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1180px;margin:0 auto;padding:28px 16px 60px}
h1{font-size:28px;margin:0 0 4px}h2{font-size:20px;margin:40px 0 12px}
h3{font-size:17px;margin:0}.muted{color:var(--muted)}
.swatches{display:flex;flex-wrap:wrap;gap:10px;margin:14px 0 0;padding:0;list-style:none}
.swatches li{display:flex;align-items:center;gap:6px;font-size:13px}
.chip{width:22px;height:22px;border-radius:6px;border:1px solid var(--line)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,520px),1fr));gap:18px;
align-items:start}
.closeups{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}
.closeups figure{width:118px;padding:4px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;
break-inside:avoid;min-width:0}
.views{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:12px 0}
figure{margin:0;background:var(--stage);border-radius:10px;padding:8px}
figure svg{display:block;width:100%;height:auto}
figcaption{text-align:center;font-size:12px;color:var(--muted)}
.tablewrap{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{text-align:left;padding:5px 6px;border-top:1px solid var(--line);vertical-align:top}
th{font-weight:600;color:var(--muted)}
.dot{display:inline-block;width:10px;height:10px;border-radius:50%;
border:1px solid var(--line);vertical-align:-1px;margin-right:4px}
.warn{background:var(--warn-bg);color:var(--warn-ink);border-radius:8px;padding:8px 12px;
margin:10px 0 0;font-size:13px}.warn ul{margin:4px 0 0;padding-left:18px}
details{margin-top:10px;font-size:13px}summary{cursor:pointer;color:var(--accent)}
pre{white-space:pre-wrap;background:var(--stage);padding:10px;border-radius:8px;
font-size:12.5px}
.kit{display:flex;flex-wrap:wrap;gap:10px;margin-top:10px}
.kit figure{width:140px}
footer{margin-top:40px;font-size:13px;color:var(--muted)}
@media print{body{background:#fff}.card{border-color:#ccc}details{display:none}}
"""

DEFS = """<defs>
<linearGradient id="shade" x1="0" y1="0" x2="1" y2="0">
<stop offset="0" stop-color="#000" stop-opacity=".10"/>
<stop offset=".35" stop-color="#fff" stop-opacity=".06"/>
<stop offset=".65" stop-color="#fff" stop-opacity="0"/>
<stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient>
<filter id="stitch" x="-10%" y="-10%" width="120%" height="130%">
<feDropShadow dx="0" dy=".7" stdDeviation=".5" flood-opacity=".45"/></filter>
</defs>"""


def _esc(s):
    return html.escape(str(s))


def _use_symbol(symbol_id):
    """<use> that maps a garment symbol 1:1 onto the garment coordinate space."""
    x, y, w, h = G.VIEWBOX.split()
    return f'<use href="#{symbol_id}" x="{x}" y="{y}" width="{w}" height="{h}"/>'


def _use(symbol_id, label):
    return (f'<figure><svg viewBox="{G.VIEWBOX}" role="img" aria-label="{_esc(label)}">'
            f'{_use_symbol(symbol_id)}</svg><figcaption>{_esc(label)}</figcaption></figure>')


CLOSEUP_PAD_IN = 1.2


def _closeups(g):
    """Zoomed views of each placement, cut from the same garment drawing."""
    figs = []
    for a in g["arts"]:
        pad = CLOSEUP_PAD_IN * g["ppi"]
        side = max(a["w"], a["h"]) + 2 * pad
        cx, cy = a["x"] + a["w"] / 2, a["y"] + a["h"] / 2
        crop = f"{cx - side / 2:.1f} {cy - side / 2:.1f} {side:.1f} {side:.1f}"
        label = f"{a['label']} · {a['w_in']:.1f} in"
        symbol_id = f"g-{g['id']}-{a['view']}"
        figs.append(
            f'<figure><svg viewBox="{crop}" role="img" aria-label="{_esc(label)}">'
            f'{_use_symbol(symbol_id)}</svg>'
            f'<figcaption>{_esc(label)}</figcaption></figure>')
    return f"<div class=closeups>{''.join(figs)}</div>" if figs else ""


def _placement_rows(g):
    rows = []
    for a in g["arts"]:
        rows.append(
            f"<tr><td>{_esc(a['label'])}</td><td>{_esc(a['desc'])}</td>"
            f"<td>{a['w_in']:.2f} × {a['h_in']:.2f} in</td>"
            f"<td>{_esc(a['method'].replace('_', ' '))}</td>"
            f"<td><span class=dot style='background:{a['color']}'></span>{a['color']} "
            f"({a['contrast']:.1f}:1)</td></tr>")
    if not rows:
        return ""
    return ("<div class=tablewrap><table><tr><th>Spot</th><th>Art</th><th>Size</th>"
            "<th>Method</th><th>Colour (contrast)</th></tr>" + "".join(rows)
            + "</table></div>")


def garment_card(g):
    views = "".join(_use(f"g-{g['id']}-{v}", v.title()) for v in ("front", "back"))
    warn = ""
    if g["warnings"]:
        items = "".join(f"<li>{_esc(w)}</li>" for w in g["warnings"])
        warn = f"<div class=warn><strong>Check before ordering</strong><ul>{items}</ul></div>"
    meta = [f"{_esc(g['color_name'])} ({g['hex']})"]
    if g["trim"] != g["hex"]:
        meta.append(f"trim {_esc(g['trim_name'])}")
    if g["style"]:
        meta.append(_esc(g["style"]))
    notes = f"<p class=muted>{_esc(g['notes'])}</p>" if g["notes"] else ""
    prompts = "\n\n".join(f"{v.upper()}: {image_prompt(g, v)}" for v in ("front", "back"))
    return (f"<article class=card id='{g['id']}'><h3>{_esc(g['label'])}</h3>"
            f"<div class=muted><span class=dot style='background:{g['hex']}'></span>"
            f"{DOT.join(meta)}</div>{notes}"
            f"<div class=views>{views}</div>{_closeups(g)}{_placement_rows(g)}{warn}"
            f"<details><summary>Photo-real image prompts</summary><pre>{_esc(prompts)}</pre>"
            f"</details></article>")


def role_card(role, by_id):
    figs = []
    for gid in role.get("garments", []):
        g = by_id.get(_slug(gid))
        if g is None:
            raise SpecError(f"role '{role.get('name')}' lists unknown garment '{gid}'")
        figs.append(_use(f"g-{g['id']}-front", g["label"]))
    notes = f"<p class=muted>{_esc(role['notes'])}</p>" if role.get("notes") else ""
    qty = f"{DOT}{_esc(role['headcount'])} people" if role.get("headcount") else ""
    return (f"<article class=card><h3>{_esc(role.get('name', 'Role'))}{qty}</h3>{notes}"
            f"<div class=kit>{''.join(figs)}</div></article>")


def _swatches(brand):
    items = []
    for name, value in brand.get("colors", {}).items():
        hexv, _ = color_entry(value, f"brand colour {name}")
        items.append(f"<li><span class=chip style='background:{hexv}'></span>"
                     f"{_esc(name)} {hexv}</li>")
    return "".join(items)


def render(spec, logos, fonts_css, built):
    brand = spec.get("brand", {})
    title = spec.get("title") or f"{brand.get('name', 'Uniform')} uniform mockups"
    art_symbols = "".join(
        f'<symbol id="art-{_slug(lid)}-{_slug(vn)}" viewBox="0 0 {v["w"]} {v["h"]}">'
        f'<image href="{v["uri"]}" width="{v["w"]}" height="{v["h"]}"/></symbol>'
        for lid, logo in logos.items() for vn, v in logo["variants"].items())
    garment_symbols = "".join(garment_symbol(g, v) for g in built for v in ("front", "back"))
    by_id = {g["id"]: g for g in built}
    roles = spec.get("roles", [])
    roles_html = ("<h2>Kits by role</h2><div class=grid>"
                  + "".join(role_card(r, by_id) for r in roles) + "</div>") if roles else ""
    n_warn = sum(len(g["warnings"]) for g in built)
    summary = DOT.join(x for x in (
        _esc(brand.get("name", "")), f"{len(built)} garments", f"{len(roles)} roles",
        f"{n_warn} things to check", date.today().isoformat()) if x)
    return f"""<!doctype html><html lang=en><head><meta charset=utf-8>
<meta name=viewport content="width=device-width,initial-scale=1">
<title>{_esc(title)}</title><style>{fonts_css}{CSS}</style></head><body>
<svg width=0 height=0 style="position:absolute" aria-hidden=true>{DEFS}{art_symbols}
{garment_symbols}</svg>
<main><header><h1>{_esc(title)}</h1><div class=muted>{summary}</div>
<ul class=swatches>{_swatches(brand)}</ul></header>
<h2>Garments</h2><div class=grid>{''.join(garment_card(g) for g in built)}</div>
{roles_html}
<footer><p>Flat mockups drawn to adult L proportions. Decoration is to scale against a
22 in chest (caps: a 7.5 in front panel). Screen colours are approximate: confirm
thread and ink colours against the decorator's physical swatches before ordering.</p>
</footer></main></body></html>"""


# --------------------------------------------------------------------------

def build(spec_path, out_dir=None):
    spec_path = Path(spec_path).resolve()
    spec = json.loads(spec_path.read_text())
    base = spec_path.parent
    logos = load_logos(spec, base)
    fonts_css = load_fonts(spec, base)
    raw = spec.get("garments") or []
    if not raw:
        raise SpecError("spec has no garments")
    built = [build_garment(normalize_garment(g, i), logos) for i, g in enumerate(raw)]
    ids = [g["id"] for g in built]
    if len(ids) != len(set(ids)):
        raise SpecError("garment ids must be unique")
    out = Path(out_dir).resolve() if out_dir else base
    out.mkdir(parents=True, exist_ok=True)
    target = out / "board.html"
    target.write_text(render(spec, logos, fonts_css, built))
    return target, built


def main():
    ap = argparse.ArgumentParser(description="Build a uniform mockup review board.")
    ap.add_argument("spec")
    ap.add_argument("-o", "--out", help="output folder (default: the spec's folder)")
    args = ap.parse_args()
    try:
        target, built = build(args.spec, args.out)
    except (SpecError, KeyError, json.JSONDecodeError, OSError) as e:
        print(f"error: {e}", file=sys.stderr)
        return 1
    print(f"wrote {target}")
    for g in built:
        for w in g["warnings"]:
            print(f"  [{g['id']}] {w}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
