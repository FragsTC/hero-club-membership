#!/usr/bin/env python3
"""Builds public/gift-terms.html from docs/gift/gift-terms.md.

Run:  python3 scripts/make-gift-terms.py
The page customers see is made from the document, so the two cannot differ.
"""
import html
import os
import re

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SRC = os.path.join(ROOT, "docs", "gift", "gift-terms.md")
OUT = os.path.join(ROOT, "public", "gift-terms.html")

HEAD = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Hero Club gift membership terms | Window Hero</title>
<meta name="theme-color" content="#00111d">
<link rel="icon" href="icons/icon-192.png">
<style>
  @font-face { font-family: 'Barlow'; src: url('fonts/barlow-latin-500-italic.woff2') format('woff2'); font-weight: 500; font-style: italic; font-display: swap; }
  @font-face { font-family: 'Barlow'; src: url('fonts/barlow-latin-700-normal.woff2') format('woff2'); font-weight: 700; font-style: normal; font-display: swap; }
  @font-face { font-family: 'Noto Sans'; src: url('fonts/noto-sans-latin-400-normal.woff2') format('woff2'); font-weight: 400; font-style: normal; font-display: swap; }
  @font-face { font-family: 'Noto Sans'; src: url('fonts/noto-sans-latin-600-normal.woff2') format('woff2'); font-weight: 600; font-style: normal; font-display: swap; }
  :root { --perfect-day-yellow: #fcaf17; --ink: #00111d; --surface: #001d31; --text-2: #dfe5ee; color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--ink); color: #fff; font: 16px/1.55 'Noto Sans', Tahoma, sans-serif; }
  main { max-width: 640px; margin: 0 auto; padding: 28px max(18px, env(safe-area-inset-right)) 64px max(18px, env(safe-area-inset-left)); display: flex; flex-direction: column; gap: 20px; }
  img { width: 170px; height: auto; display: block; }
  h1, h2 { font-family: 'Barlow', Tahoma, sans-serif; line-height: 1.1; margin: 0; text-wrap: balance; text-transform: uppercase; font-weight: 700; }
  h1 { font-size: 2.1rem; }
  h1 em { display: block; font-weight: 500; font-style: italic; text-transform: none; font-size: 1.4rem; color: var(--perfect-day-yellow); }
  h2 { font-size: 1.2rem; letter-spacing: 0.3px; }
  p, li { margin: 0; color: var(--text-2); }
  section { background: var(--surface); border-radius: 24px; padding: 20px 18px 22px; display: flex; flex-direction: column; gap: 12px; }
  ul { margin: 0; padding-left: 1.2em; display: flex; flex-direction: column; gap: 8px; }
  strong { color: #fff; }
  a { color: var(--perfect-day-yellow); text-underline-offset: 2px; }
  a:focus-visible { outline: 3px solid var(--perfect-day-yellow); outline-offset: 2px; }
</style>
</head>
<body>
<main>
  <img src="icons/window-hero-logo-white.png" alt="Window Hero" width="170">
  <h1><em>Hero Club</em> Gift membership terms</h1>
"""
FOOT = """  <a href="gift.html">Give a Hero Club membership</a>
</main>
</body>
</html>
"""


def inline(text):
    return re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", html.escape(text, quote=False))


def main():
    with open(SRC, encoding="utf-8") as f:
        lines = f.read().split("\n")
    # Join wrapped lines into blocks.
    blocks, cur = [], []
    for line in lines:
        if line.startswith("#") or line.startswith("- ") or not line.strip():
            if cur:
                blocks.append(" ".join(cur))
                cur = []
            if line.strip():
                cur = [line.strip()]
        else:
            cur.append(line.strip())
    if cur:
        blocks.append(" ".join(cur))

    out, in_section, in_list = [], False, False

    def close_list():
        nonlocal in_list
        if in_list:
            out.append("    </ul>")
            in_list = False

    for b in blocks:
        if b.startswith("# "):
            continue                      # the page has its own title
        if "has not been reviewed by a lawyer" in b:
            continue                      # an office note, not a term
        if b.startswith("## "):
            close_list()
            if in_section:
                out.append("  </section>")
            out.append("  <section>\n    <h2>" + inline(b[3:]) + "</h2>")
            in_section = True
        elif b.startswith("- "):
            if not in_list:
                out.append("    <ul>")
                in_list = True
            out.append("      <li>" + inline(b[2:]) + "</li>")
        else:
            close_list()
            out.append(("    " if in_section else "  ") + "<p>" + inline(b) + "</p>")
    close_list()
    if in_section:
        out.append("  </section>")

    with open(OUT, "w", encoding="utf-8") as f:
        f.write(HEAD + "\n".join(out) + "\n" + FOOT)
    print("wrote public/gift-terms.html,", sum(1 for o in out if "<li>" in o), "terms")


if __name__ == "__main__":
    main()
