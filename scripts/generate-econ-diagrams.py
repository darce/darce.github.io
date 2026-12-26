#!/usr/bin/env python3
"""Concept plates for The Economics of Remembering.

Same contract as generate-memory-diagrams.py: site tokens, hard-edge SVG,
labels only (captions live in the MDX Diagram components). No absolute
counts in labels; the record's numbers change daily, the shapes do not.

One unit is one pixel on every screen, and a plate is at most 312 wide, the
content width of a 360px phone. A label needs up to 8 units per character in
the widest fallback font. test/content/drawings.test.ts checks these rules.
"""

from __future__ import annotations

from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "public" / "images" / "research"

PAPER = "#ffffff"
INK = "#171920"
INK2 = "#464c5c"
CORAL = "#d9253f"
FONT = "ui-monospace, GeistMonoVariableVF, Helvetica, monospace"


def svg(w: float, h: float, prefix: str, body: str) -> str:
    defs = (
        "<defs>"
        f'<marker id="{prefix}-ink" viewBox="0 0 10 10" refX="9" refY="5" '
        'markerWidth="6.5" markerHeight="6.5" orient="auto">'
        f'<path d="M0,0 L10,5 L0,10 z" fill="{INK}"/></marker>'
        "</defs>"
    )
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" '
        f'width="{w}" height="{h}" role="img">\n'
        f'<rect x="0" y="0" width="{w}" height="{h}" fill="{PAPER}"/>\n'
        f"{defs}\n{body}\n</svg>\n"
    )


# Every label has one size. Lines of a label stand 16 apart.
SIZE = 13
LEADING = 16


def text(x, y, s, *, fill=INK, anchor="start") -> str:
    return (
        f'<text x="{x}" y="{y}" font-family="{FONT}" font-size="{SIZE}" '
        f'fill="{fill}" text-anchor="{anchor}">{s}</text>'
    )


def label(x, middle, *lines, fill=INK, anchor="start") -> str:
    """One or more lines of text, centered on the height `middle`."""
    first = middle + 4.5 - LEADING * (len(lines) - 1) / 2
    return "".join(
        text(x, first + LEADING * i, s, fill=fill, anchor=anchor)
        for i, s in enumerate(lines)
    )


def line(x1, y1, x2, y2, *, stroke=INK, width=1.5, end=None, dash=None) -> str:
    extra = f' marker-end="url(#{end})"' if end else ""
    extra += f' stroke-dasharray="{dash}"' if dash else ""
    return (
        f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" '
        f'stroke="{stroke}" stroke-width="{width}" fill="none"{extra}/>'
    )


def arrow(x, top, bottom, prefix, *, stroke=INK) -> str:
    """An arrow down from the edge `top`; its tip touches the edge `bottom`."""
    end = f"{prefix}-coral" if stroke == CORAL else f"{prefix}-ink"
    return line(x, top, x, bottom - 1.5, stroke=stroke, end=end)


def box(x, y, w, h, *, stroke=INK, width=1.5, dash=None, fill="none") -> str:
    extra = f' stroke-dasharray="{dash}"' if dash else ""
    return (
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{fill}" '
        f'stroke="{stroke}" stroke-width="{width}"{extra}/>'
    )


def econ_scale() -> str:
    # One square stands for about 300 tokens: 300 for the packet, and
    # 40 x 25 squares for the 300,000 of the task.
    side, pitch, columns, rows = 5, 7, 40, 25
    left, top = 8, 54
    gap = pitch - side
    w, h = pitch * columns - gap, pitch * rows - gap
    field = "".join(
        f"M{left} {top + side / 2 + pitch * row}h{w}" for row in range(rows)
    )
    b = [
        f'<rect x="{left}" y="13" width="{side}" height="{side}" fill="{CORAL}"/>',
        label(left + 13, 15.5, "average packet", fill=CORAL),
        label(left, 41, "median task"),
        # A line of dashes for each row. Safari rounds the tile of a <pattern>
        # to whole pixels, and then the field shows part of a 26th row.
        f'<path d="{field}" fill="none" stroke="{INK}" '
        f'stroke-width="{side}" stroke-dasharray="{side} {gap}"/>',
    ]
    return svg(left + w + 8, top + h + 8, "scale", "".join(b))


def econ_gap() -> str:
    b = []
    w, h = 112, 36
    rows = [(46, ("packet",)), (92, ("token", "count"))]
    for y, words in rows:
        b.append(label(8, y + h / 2, *words))
    for x, words, present in [
        (68, ("interactive", "sessions"), 0),
        (192, ("background", "workers"), 1),
    ]:
        b.append(label(x + w / 2, 23, *words, anchor="middle"))
        for i, (y, _) in enumerate(rows):
            there = i == present
            b.append(
                box(x, y, w, h, fill=INK)
                if there
                else box(x, y, w, h, stroke=CORAL, dash="4 3")
            )
            b.append(
                label(
                    x + w / 2,
                    y + h / 2,
                    "yes" if there else "missing",
                    fill=PAPER if there else CORAL,
                    anchor="middle",
                )
            )
    return svg(312, 136, "gap", "".join(b))


def econ_design() -> str:
    b = []
    left, w, h, gap, step = 24, 136, 32, 8, 48
    steps = [
        (("cold run", "cold run"), INK),
        (("relevant packet", "unrelated packet"), INK),
        (("with packet", "cold run"), CORAL),
        (("tokens and quality",), INK),
    ]
    for i, (words, color) in enumerate(steps):
        y = 8 + step * i
        b.append(label(12, y + h / 2, str(i + 1), anchor="middle"))
        # one box alone is as wide as a pair
        each = w if len(words) == 2 else 2 * w + gap
        for j, word in enumerate(words):
            x = left + (w + gap) * j
            b.append(box(x, y, each, h, stroke=color))
            b.append(label(x + each / 2, y + h / 2, word, fill=color, anchor="middle"))
        if i:
            # from number to number, 5 away from both
            b.append(arrow(12, y - step + h / 2 + 10, y + h / 2 - 10, "des"))
    return svg(312, 8 + step * 3 + h + 8, "des", "".join(b))


PLATES = {
    "econ-scale.svg": econ_scale,
    "econ-gap.svg": econ_gap,
    "econ-design.svg": econ_design,
}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for name, fn in PLATES.items():
        path = OUT / name
        path.write_text(fn())
        print(f"wrote {path.relative_to(OUT.parents[1])}")


if __name__ == "__main__":
    main()
