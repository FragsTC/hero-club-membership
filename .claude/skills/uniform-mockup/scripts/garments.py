"""Flat garment drawings and decoration placement rules.

Every garment is drawn on a 400-unit-wide canvas at a fixed scale (PPI units
per inch) so art placed on it is true to size relative to an adult L garment.
Shirts, jackets and vests use 10 units per inch (a 22 in chest is 220 units).
Caps use their own scale because a cap front is only about 7.5 in wide.

Coordinates: x grows right, y grows down. The high point of the shoulder (HPS)
is at y = 40 and the centre line at x = 200. "Wearer's left" is the viewer's
right on a front view and the viewer's left on a back view.
"""

import math
from dataclasses import dataclass

CENTER_X = 200
HPS_Y = 40
VIEWBOX = "-52 -34 504 404"

GARMENT_TYPES = {
    # type: (units per inch, default sleeve, label)
    "tee": (10, "short", "T-shirt"),
    "polo": (10, "short", "Polo"),
    "button_up": (10, "long", "Button-up work shirt"),
    "softshell": (10, "long", "Softshell jacket"),
    "hoodie": (10, "long", "Pullover hoodie"),
    "hi_vis_vest": (10, "none", "Hi-vis safety vest"),
    "cap": (24, "none", "Six-panel cap"),
}


@dataclass(frozen=True)
class Spot:
    view: str          # "front" or "back"
    offset_in: float   # from centre line, + is viewer's right
    top_in: float      # top edge of the art, inches below the HPS line
    default_w: float
    max_w: float
    max_h: float
    label: str


SPOTS = {
    "left_chest": Spot("front", 4.0, 7.0, 3.5, 4.5, 3.5, "Left chest"),
    "right_chest": Spot("front", -4.0, 7.0, 3.5, 4.5, 3.5, "Right chest"),
    "center_chest": Spot("front", 0, 5.0, 10.0, 12.0, 10.0, "Centre chest"),
    "full_back": Spot("back", 0, 5.0, 11.0, 12.0, 14.0, "Full back"),
    "upper_back": Spot("back", 0, 4.0, 10.0, 12.0, 3.5, "Upper back (yoke)"),
    "back_neck": Spot("back", 0, 2.4, 2.5, 3.5, 1.0, "Back neck"),
    "left_sleeve": Spot("front", 0, 0, 3.0, 3.5, 3.5, "Left sleeve"),
    "right_sleeve": Spot("front", 0, 0, 3.0, 3.5, 3.5, "Right sleeve"),
    # Cap spots are measured on the cap's own scale (see draw_cap).
    "cap_front": Spot("front", 0, 0, 4.0, 4.5, 2.25, "Cap front"),
    "cap_back": Spot("back", 0, 0, 2.0, 2.5, 1.0, "Cap back"),
    "cap_side": Spot("front", 0, 0, 1.5, 2.0, 1.5, "Cap side"),
}

# Spots that do not exist on, or clash with, a garment's construction.
BLOCKED = {
    "polo": {"center_chest": "the placket runs through the centre chest"},
    "button_up": {"center_chest": "the button placket runs through the centre chest"},
    "softshell": {"center_chest": "the zip runs through the centre chest"},
    "hi_vis_vest": {
        "center_chest": "the front opening runs through the centre chest",
        "left_sleeve": "vests have no sleeves",
        "right_sleeve": "vests have no sleeves",
    },
    "hoodie": {
        "upper_back": "the hood covers the upper back when it is down",
        "back_neck": "the hood covers the back neck",
    },
}

CAP_ONLY = {"cap_front", "cap_back", "cap_side"}

# Per-type adjustments to a spot's top edge (inches below HPS).
TOP_OVERRIDES = {
    ("hoodie", "full_back"): 10.0,
    ("hoodie", "left_chest"): 8.0,
    ("hoodie", "right_chest"): 8.0,
    ("polo", "center_chest"): 6.0,
}


def spot_problem(garment_type, spot_name):
    """Return a reason string if this spot can't be used on this garment."""
    if spot_name not in SPOTS:
        return f"unknown placement '{spot_name}'"
    is_cap = garment_type == "cap"
    if is_cap and spot_name not in CAP_ONLY:
        return "caps take cap_front, cap_back or cap_side only"
    if not is_cap and spot_name in CAP_ONLY:
        return "cap placements only go on caps"
    return BLOCKED.get(garment_type, {}).get(spot_name)


# --------------------------------------------------------------------------
# Body outlines
# --------------------------------------------------------------------------

def mirror_x(x):
    return 2 * CENTER_X - x


SLEEVES = {
    # (shoulder, outer end, inner end, armpit) on the left of the drawing.
    # Angled out like a flat sketch so the sleeve is a realistic 4-5 in across
    # where sleeve logos go.
    "short": ((98, 58), (34, 120), (64, 152), (93, 128)),
    "long": ((100, 56), (-40, 258), (-8, 282), (93, 140)),
}
VEST_ARMHOLE = ((112, 56), (116, 118), (92, 150))  # start, control, end


def sleeve_geometry(sleeve, wearer_left):
    """Centre point and rotation (degrees) for art on one sleeve."""
    s, so, si, a = SLEEVES[sleeve]
    t = 0.5 if sleeve == "short" else 0.28
    top = ((s[0] + a[0]) / 2, (s[1] + a[1]) / 2)
    end = ((so[0] + si[0]) / 2, (so[1] + si[1]) / 2)
    cx = top[0] + (end[0] - top[0]) * t
    cy = top[1] + (end[1] - top[1]) * t
    angle = math.degrees(math.atan2(end[1] - top[1], end[0] - top[0])) - 90
    if wearer_left:  # wearer's left sleeve is the viewer's right on the front
        return mirror_x(cx), cy, -angle
    return cx, cy, angle


def body_path(view, sleeve, hem_y=335, curved_hem=False, neck_drop=None):
    """Outline of a shirt-like body as an SVG path string."""
    if neck_drop is None:
        neck_drop = 72 if view == "front" else 48
    d = f"M172,{HPS_Y} "
    if sleeve == "none":
        (sx, sy), (cx, cy), (ex, ey) = VEST_ARMHOLE
        d += f"L{sx},{sy} Q{cx},{cy} {ex},{ey} "
    else:
        d += "".join(f"L{x},{y} " for x, y in SLEEVES[sleeve])
    d += f"L93,{hem_y} "
    if curved_hem:
        d += f"C150,{hem_y + 26} 250,{hem_y + 26} 307,{hem_y} "
    else:
        d += f"L307,{hem_y} "
    if sleeve == "none":
        (sx, sy), (cx, cy), (ex, ey) = VEST_ARMHOLE
        d += f"L{mirror_x(ex)},{ey} Q{mirror_x(cx)},{cy} {mirror_x(sx)},{sy} "
    else:
        d += "".join(f"L{mirror_x(x)},{y} " for x, y in reversed(SLEEVES[sleeve]))
    return d + f"L228,{HPS_Y} Q{CENTER_X},{neck_drop} 172,{HPS_Y} Z"


# --------------------------------------------------------------------------
# Details per garment type, drawn over the body.
# `c` is a dict of colours: fill, line, trim, trim_line.
# --------------------------------------------------------------------------

def details(gtype, view, sleeve, c):
    fn = {
        "tee": _tee, "polo": _polo, "button_up": _button_up,
        "softshell": _softshell, "hoodie": _hoodie, "hi_vis_vest": _vest,
    }[gtype]
    return _cuffs(gtype, sleeve, c) + fn(view, c)


def _rib(path, c, width=7):
    return (f'<path d="{path}" fill="none" stroke="{c["trim"]}" stroke-width="{width}"/>'
            f'<path d="{path}" fill="none" stroke="{c["trim_line"]}" stroke-width="1" '
            f'stroke-dasharray="2 2" opacity=".5"/>')


def _tee(view, c):
    drop = 72 if view == "front" else 48
    return _rib(f"M172,{HPS_Y + 2} Q{CENTER_X},{drop + 4} 228,{HPS_Y + 2}", c)


def _collar(view, c, sharp=False):
    if view == "back":
        return (f'<path d="M168,38 Q200,52 232,38 L232,46 Q200,60 168,46 Z" '
                f'fill="{c["trim"]}" stroke="{c["trim_line"]}"/>')
    tip = 92 if sharp else 86
    left = f"M172,38 L200,66 L{186 if sharp else 190},{tip} L160,60 Z"
    right = f"M228,38 L200,66 L{214 if sharp else 210},{tip} L240,60 Z"
    return "".join(f'<path d="{p}" fill="{c["trim"]}" stroke="{c["trim_line"]}" '
                   f'stroke-linejoin="round"/>' for p in (left, right))


def _buttons(ys, c):
    return "".join(f'<circle cx="200" cy="{y}" r="2.6" fill="{c["trim"]}" '
                   f'stroke="{c["trim_line"]}"/>' for y in ys)


def _polo(view, c):
    out = ""
    if view == "front":
        out += (f'<rect x="193" y="64" width="14" height="58" fill="none" '
                f'stroke="{c["line"]}"/>' + _buttons((80, 96, 112), c))
    return out + _collar(view, c)


def _button_up(view, c):
    if view == "back":
        yoke = f'<path d="M98,58 Q200,80 302,58" fill="none" stroke="{c["line"]}"/>'
        return yoke + _collar(view, c)
    placket = (f'<line x1="200" y1="66" x2="200" y2="352" stroke="{c["line"]}"/>'
               f'<line x1="207" y1="66" x2="207" y2="350" stroke="{c["line"]}" '
               f'opacity=".6"/>')
    return placket + _buttons(range(84, 345, 34), c) + _collar(view, c, sharp=True)


def _softshell(view, c):
    stand = (f'<path d="M170,40 L172,22 Q200,28 228,22 L230,40 Q200,46 170,40 Z" '
             f'fill="{c["trim"]}" stroke="{c["trim_line"]}"/>')
    hem = f'<path d="M93,333 L307,333" stroke="{c["line"]}" stroke-width="1.5"/>'
    if view == "back":
        return stand + hem
    zipper = (f'<line x1="200" y1="24" x2="200" y2="345" stroke="{c["trim_line"]}" '
              f'stroke-width="2.4"/><rect x="196.5" y="30" width="7" height="12" rx="2" '
              f'fill="{c["trim_line"]}"/>')
    pockets = (f'<path d="M118,250 L150,232" stroke="{c["line"]}" stroke-width="2"/>'
               f'<path d="M282,250 L250,232" stroke="{c["line"]}" stroke-width="2"/>')
    return stand + hem + zipper + pockets


def _hoodie(view, c):
    band = f'<path d="M93,322 L307,322" stroke="{c["trim_line"]}" opacity=".6"/>'
    if view == "back":
        hood = (f'<path d="M160,40 C150,-30 250,-30 240,40 C250,105 150,105 160,40 Z" '
                f'fill="{c["fill"]}" stroke="{c["line"]}"/>'
                f'<path d="M200,-14 L200,92" stroke="{c["line"]}" opacity=".6"/>')
        return band + hood
    hood = (f'<path d="M156,44 C142,-30 258,-30 244,44 Q200,82 156,44 Z" '
            f'fill="{c["fill"]}" stroke="{c["line"]}"/>'
            f'<path d="M172,42 C166,0 234,0 228,42 Q200,64 172,42 Z" '
            f'fill="{c["line"]}" opacity=".35"/>')
    strings = (f'<path d="M188,58 L184,118" stroke="{c["trim"]}" stroke-width="2.5"/>'
               f'<path d="M212,58 L216,118" stroke="{c["trim"]}" stroke-width="2.5"/>')
    pocket = (f'<path d="M130,236 L270,236 L288,314 L112,314 Z" fill="none" '
              f'stroke="{c["line"]}" stroke-width="1.4"/>')
    return band + hood + strings + pocket


REFLECTIVE = "#c9ced6"


def _vest(view, c):
    def band(x, y, w, h):
        return (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{REFLECTIVE}" '
                f'stroke="#8a929e" stroke-width=".8"/>')
    out = band(92, 248, 216, 20) + band(92, 292, 216, 20)
    out += band(130, 58, 20, 190) + band(250, 58, 20, 190)
    if view == "front":
        out += (f'<line x1="200" y1="108" x2="200" y2="335" stroke="{c["line"]}" '
                f'stroke-width="1.6"/>')
    return out


def _cuffs(gtype, sleeve, c):
    if gtype in ("tee", "hi_vis_vest") or sleeve == "none":
        return ""
    s, so, si, a = SLEEVES[sleeve]
    k = 0.12 if sleeve == "short" else 0.05
    p1 = (so[0] + (s[0] - so[0]) * k, so[1] + (s[1] - so[1]) * k)
    p2 = (si[0] + (a[0] - si[0]) * k, si[1] + (a[1] - si[1]) * k)
    quads = [(so, si, p2, p1)]
    quads.append(tuple((mirror_x(x), y) for x, y in (so, si, p2, p1)))
    out = ""
    for q in quads:
        pts = " L".join(f"{x:.1f},{y:.1f}" for x, y in q)
        out += f'<path d="M{pts} Z" fill="{c["trim"]}" stroke="{c["trim_line"]}"/>'
    return out


# --------------------------------------------------------------------------
# Caps
# --------------------------------------------------------------------------

CAP_FRONT_BASE_Y = 252


def draw_cap(view, c):
    crown = (f'<path d="M108,262 C104,96 296,96 292,262 Z" fill="{c["fill"]}" '
             f'stroke="{c["line"]}" stroke-width="1.5"/>')
    seams = (f'<path d="M200,112 L200,262" stroke="{c["line"]}" opacity=".5"/>'
             f'<path d="M200,112 C160,140 140,200 142,262" fill="none" '
             f'stroke="{c["line"]}" opacity=".35"/>'
             f'<path d="M200,112 C240,140 260,200 258,262" fill="none" '
             f'stroke="{c["line"]}" opacity=".35"/>'
             f'<circle cx="200" cy="110" r="6" fill="{c["trim"]}" stroke="{c["trim_line"]}"/>')
    if view == "front":
        brim = (f'<path d="M92,262 Q200,246 308,262 Q312,300 200,312 Q88,300 92,262 Z" '
                f'fill="{c["trim"]}" stroke="{c["trim_line"]}" stroke-width="1.5"/>')
        return crown + seams + brim
    closure = (f'<path d="M168,262 Q200,214 232,262 Z" fill="#ffffff" opacity=".9" '
               f'stroke="{c["line"]}"/>'
               f'<rect x="150" y="256" width="100" height="10" rx="3" fill="{c["trim"]}" '
               f'stroke="{c["trim_line"]}"/>')
    return crown + seams + closure


def cap_spot_box(spot_name, w_px, h_px):
    """Top-left x, y for cap art (art sits just above the brim)."""
    if spot_name == "cap_front":
        return CENTER_X - w_px / 2, CAP_FRONT_BASE_Y - 14 - h_px
    if spot_name == "cap_back":
        return CENTER_X - w_px / 2, 200 - h_px
    return 236 - w_px / 2, 214 - h_px  # cap_side, shown on the front view
