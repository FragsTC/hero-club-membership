"""Tests for build_board.py. Run from this folder: python3 -m pytest -q"""

import json
import re
from pathlib import Path

import pytest
from PIL import Image

import build_board as B
import garments as G

HERE = Path(__file__).parent
EXAMPLE = HERE.parent / "examples" / "window-hero" / "spec.json"


# ---------------------------------------------------------------- fixtures

@pytest.fixture
def logo_file(tmp_path):
    """A 200x100 white bar centred on a 400x300 transparent canvas."""
    img = Image.new("RGBA", (400, 300), (0, 0, 0, 0))
    img.paste((255, 255, 255, 255), (100, 100, 300, 200))
    path = tmp_path / "logo.png"
    img.save(path)
    return path


def write_spec(tmp_path, garments, logo="logo.png", **extra):
    spec = {
        "brand": {"name": "Test Co", "colors": {"navy": "#003b64"}},
        "logos": {"mark": {"file": logo, "description": "Test mark",
                           "tints": {"white": "#ffffff", "navy": "#003b64"}}},
        "garments": garments,
        **extra,
    }
    path = tmp_path / "spec.json"
    path.write_text(json.dumps(spec))
    return path


def warnings_for(tmp_path, garment):
    path = write_spec(tmp_path, [garment])
    _, built = B.build(path)
    return built[0]["warnings"], built[0]


# ---------------------------------------------------------------- art prep

def test_trims_transparent_padding_so_sizes_use_the_visible_art(logo_file):
    img = B.load_raster(logo_file)
    assert img.size == (200, 100)


def test_knockout_removes_a_solid_background(tmp_path):
    img = Image.new("RGB", (100, 60), (27, 42, 74))
    img.paste((255, 255, 255), (20, 20, 80, 40))
    path = tmp_path / "boxed.png"
    img.save(path)
    out = B.load_raster(path, knockout="#1b2a4a")
    assert out.size == (60, 20)


def test_tint_keeps_shape_and_changes_colour(logo_file):
    img = B.tint(B.load_raster(logo_file), "#003b64")
    assert img.getpixel((10, 10)) == (0, 59, 100, 255)


def test_fully_transparent_logo_is_an_error(tmp_path):
    path = tmp_path / "empty.png"
    Image.new("RGBA", (10, 10), (0, 0, 0, 0)).save(path)
    with pytest.raises(B.SpecError, match="fully transparent"):
        B.load_raster(path)


# ---------------------------------------------------------------- colour

def test_contrast_matches_known_values():
    assert B.contrast("#ffffff", "#000000") == pytest.approx(21, rel=1e-3)
    assert B.contrast("#ffffff", "#003b64") == pytest.approx(11.6, abs=0.1)


@pytest.mark.parametrize("garment, expected", [("#003b64", "white"), ("#f2f2f2", "navy")])
def test_picks_the_tint_that_reads_best(tmp_path, logo_file, garment, expected):
    _, g = warnings_for(tmp_path, {"type": "tee", "color": garment,
                                   "placements": [{"spot": "left_chest", "logo": "mark"}]})
    assert g["arts"][0]["variant"] == expected


def test_low_contrast_is_flagged(tmp_path, logo_file):
    w, _ = warnings_for(tmp_path, {"type": "tee", "color": "#0a4070", "placements": [
        {"spot": "left_chest", "logo": "mark", "tint": "navy"}]})
    assert any("contrast" in x for x in w)


# ---------------------------------------------------------------- placement rules

def test_true_scale_size_and_position(tmp_path, logo_file):
    _, g = warnings_for(tmp_path, {"type": "tee", "color": "#003b64", "placements": [
        {"spot": "left_chest", "logo": "mark", "width_in": 3.5}]})
    a = g["arts"][0]
    assert (a["w_in"], a["h_in"]) == (3.5, 1.75)
    assert a["w"] == pytest.approx(35)
    # wearer's left = viewer's right on the front view
    assert a["x"] + a["w"] / 2 == pytest.approx(G.CENTER_X + 40)


def test_default_width_shrinks_to_fit_the_spot_height(tmp_path):
    Image.new("RGBA", (100, 300), (255, 255, 255, 255)).save(tmp_path / "tall.png")
    path = write_spec(tmp_path, [{"type": "tee", "color": "#003b64", "placements": [
        {"spot": "left_chest", "logo": "mark"}]}], logo="tall.png")
    _, built = B.build(path)
    a = built[0]["arts"][0]
    assert a["h_in"] == pytest.approx(G.SPOTS["left_chest"].max_h)
    assert built[0]["warnings"] == []


def test_oversize_art_is_flagged_but_drawn_as_ordered(tmp_path, logo_file):
    w, g = warnings_for(tmp_path, {"type": "tee", "color": "#003b64", "placements": [
        {"spot": "left_chest", "logo": "mark", "width_in": 6}]})
    assert g["arts"][0]["w_in"] == 6
    assert any("over the usual" in x for x in w)


@pytest.mark.parametrize("gtype, spot", [
    ("polo", "center_chest"), ("button_up", "center_chest"), ("softshell", "center_chest"),
    ("hoodie", "upper_back"), ("hi_vis_vest", "left_sleeve"), ("tee", "cap_front"),
    ("cap", "left_chest"),
])
def test_spots_that_clash_with_construction_are_skipped(tmp_path, logo_file, gtype, spot):
    w, g = warnings_for(tmp_path, {"type": gtype, "color": "#d7f20f", "sleeve": "long",
                                   "placements": [{"spot": spot, "logo": "mark"}]})
    assert g["arts"] == []
    assert any("Skipped" in x for x in w)


def test_overlapping_placements_are_flagged(tmp_path, logo_file):
    w, _ = warnings_for(tmp_path, {"type": "tee", "color": "#003b64", "placements": [
        {"spot": "back_neck", "logo": "mark", "width_in": 3},
        {"spot": "full_back", "logo": "mark", "width_in": 12},
        {"spot": "upper_back", "logo": "mark", "width_in": 10}]})
    assert any("overlap" in x for x in w)


def test_sleeve_art_fits_inside_the_sleeve(tmp_path, logo_file):
    """A standard 3 in sleeve logo should sit within the sleeve outline."""
    for sleeve in ("short", "long"):
        s, so, si, a = G.SLEEVES[sleeve]
        cx, cy, _ = G.sleeve_geometry(sleeve, wearer_left=False)
        # distance from art centre to the outer and inner sleeve edges
        def dist(p, q):
            (x1, y1), (x2, y2) = p, q
            return abs((x2 - x1) * (y1 - cy) - (x1 - cx) * (y2 - y1)) / \
                ((x2 - x1) ** 2 + (y2 - y1) ** 2) ** 0.5
        half_width_needed = 3 * 10 * 0.32 / 2 + 2  # 3 in wordmark, lying along the sleeve
        assert dist(s, so) > half_width_needed
        assert dist(a, si) > half_width_needed


def test_small_embroidery_is_flagged(tmp_path, logo_file):
    w, _ = warnings_for(tmp_path, {"type": "polo", "color": "#003b64", "placements": [
        {"spot": "left_chest", "logo": "mark", "width_in": 1.2, "method": "embroidery"}]})
    assert any("small for embroidery" in x for x in w)


def test_vest_checks_colour_tape_and_method(tmp_path, logo_file):
    w, _ = warnings_for(tmp_path, {"type": "hi_vis_vest", "color": "#003b64", "placements": [
        {"spot": "full_back", "logo": "mark", "width_in": 12, "method": "embroidery"}]})
    text = " ".join(w)
    assert "ANSI/ISEA 107" in text
    assert "reflective tape" in text
    assert "puckers" in text


def test_text_placement_and_auto_colour(tmp_path, logo_file):
    _, g = warnings_for(tmp_path, {"type": "polo", "color": "#f2f2f2", "placements": [
        {"spot": "right_chest", "text": "SAM", "letter_height_in": 0.4}]})
    a = g["arts"][0]
    assert a["kind"] == "text" and a["color"] == "#111111"


def test_unknown_logo_and_bad_colour_raise(tmp_path, logo_file):
    with pytest.raises(B.SpecError, match="unknown logo"):
        warnings_for(tmp_path, {"type": "tee", "color": "#000000",
                                "placements": [{"spot": "left_chest", "logo": "nope"}]})
    with pytest.raises(B.SpecError, match="not a #rrggbb"):
        warnings_for(tmp_path, {"type": "tee", "color": "navy", "placements": []})


def test_role_with_unknown_garment_raises(tmp_path, logo_file):
    path = write_spec(tmp_path, [{"id": "a", "type": "tee", "color": "#000000"}],
                      roles=[{"name": "Crew", "garments": ["missing"]}])
    with pytest.raises(B.SpecError, match="unknown garment"):
        B.build(path)


# ---------------------------------------------------------------- output

def test_every_garment_type_renders(tmp_path, logo_file):
    gs = [{"id": t, "type": t, "color": "#d7f20f" if t == "hi_vis_vest" else "#003b64",
           "placements": [{"spot": "cap_front" if t == "cap" else "left_chest",
                           "logo": "mark", "width_in": 2 if t == "hi_vis_vest" else 3.5}]}
          for t in G.GARMENT_TYPES]
    path = write_spec(tmp_path, gs, roles=[{"name": "All", "garments": list(G.GARMENT_TYPES)}])
    target, _ = B.build(path, tmp_path / "out")
    page = target.read_text()
    for t in G.GARMENT_TYPES:
        assert f'id="g-{B._slug(t)}-front"' in page
        assert f'id="g-{B._slug(t)}-back"' in page
    # every <use href="#..."> points at a defined id
    ids = set(re.findall(r'id="([^"]+)"', page))
    refs = set(re.findall(r'href="#([^"]+)"', page))
    assert refs <= ids


def test_example_spec_builds_cleanly(tmp_path):
    target, built = B.build(EXAMPLE, tmp_path)
    assert target.exists()
    assert len(built) == 5
    assert "Window Hero crew uniforms" in target.read_text()


def test_image_prompt_names_placements_and_forbids_extra_art(tmp_path, logo_file):
    _, g = warnings_for(tmp_path, {"type": "tee", "color": {"hex": "#003b64", "name": "navy"},
                                   "placements": [{"spot": "full_back", "logo": "mark",
                                                   "method": "screen_print"}]})
    prompt = B.image_prompt(g, "back")
    assert "navy t-shirt" in prompt
    assert "screen-printed white Test mark on the full back" in prompt
    assert "Do not redraw" in prompt
