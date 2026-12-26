#!/usr/bin/env python3
"""Concept plates for the WorkBay project page.

Same contract as generate-memory-diagrams.py: site tokens, hard-edge SVG,
labels only (captions live in the MDX Diagram components).

One unit is one pixel on every screen, and a plate is at most 312 wide, the
content width of a 360px phone. A label needs up to 8 units per character in
the widest fallback font. test/content/drawings.test.ts checks these rules.
"""

from __future__ import annotations

from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "public" / "images" / "projects"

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
        f'<marker id="{prefix}-coral" viewBox="0 0 10 10" refX="9" refY="5" '
        'markerWidth="6.5" markerHeight="6.5" orient="auto">'
        f'<path d="M0,0 L10,5 L0,10 z" fill="{CORAL}"/></marker>'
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
# One entry of the record, and the distance from one entry to the next.
ENTRY = 11
PITCH = 15
# An entry with a word in it.
WORD_ENTRY = 26


def text(x, y, s, *, size=SIZE, fill=INK, anchor="start") -> str:
    return (
        f'<text x="{x}" y="{y}" font-family="{FONT}" font-size="{size}" '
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


def record_height(n) -> int:
    return PITCH * (n - 1) + ENTRY


def record(x, y, w, n, *, red=()) -> str:
    """The record: a stack of n flat boxes, each of them one entry.

    Entries in `red` are red as a whole.
    """
    b = []
    for i in range(n):
        top = y + PITCH * i
        color = CORAL if i + 1 in red else INK
        fill = CORAL if i + 1 in red else "none"
        b.append(box(x, top, w, ENTRY, stroke=color, width=1, fill=fill))
    return "".join(b)


def entry(x, middle, w, word, *, red=False) -> str:
    """A higher entry of the record, with a word in it."""
    color = CORAL if red else INK
    fill = CORAL if red else "none"
    return box(
        x, middle - WORD_ENTRY / 2, w, WORD_ENTRY, stroke=color, width=1, fill=fill
    ) + label(x + w / 2, middle, word, fill=PAPER if red else INK, anchor="middle")


def bracket_right(x, top, bottom) -> str:
    """A gray bracket at x that opens to the right."""
    return "".join(
        line(*ends, stroke=INK2, width=1)
        for ends in [
            (x, top, x, bottom),
            (x, top, x + 6, top),
            (x, bottom, x + 6, bottom),
        ]
    )


def bracket_across(left, right, y, tick) -> str:
    """A level bracket at y; `tick` points toward the boxes."""
    return "".join(
        line(*ends)
        for ends in [
            (left, y, right, y),
            (left, y, left, y + tick),
            (right, y, right, y + tick),
        ]
    )


def workbay_journey() -> str:
    b = []
    top, h, step = 28, 30, 60
    left, w = 102, 62
    right = left + w
    stack, stack_w = 200, 104
    steps = ["plan", "work", "review", "gate", "merge"]
    for i, word in enumerate(steps):
        y = top + step * i
        b.append(box(left, y, w, h))
        b.append(label(left + w / 2, y + h / 2, word, anchor="middle"))
        if i:
            b.append(arrow(left + w / 2, y - step + h, y, "jny"))
    for name, first, last in [
        ("session 1", 0, 1),
        ("session 2", 2, 2),
        ("session 3", 3, 4),
    ]:
        start, end = top + step * first, top + step * last + h
        b.append(bracket_right(88, start, end))
        b.append(label(80, (start + end) / 2, name, fill=INK2, anchor="end"))
    # the record beside all five boxes: three entries with a word, and between
    # and under them plain entries at the usual distance
    b.append(label(stack + stack_w / 2, 14, "the record", anchor="middle"))
    plan, work, review, gate = (top + step * i + h / 2 for i in range(4))
    after = WORD_ENTRY / 2 + PITCH - ENTRY
    b.append(entry(stack, plan, stack_w, "task"))
    b.append(record(stack, plan + after, stack_w, 2))
    b.append(entry(stack, work, stack_w, "decision"))
    b.append(record(stack, work + after, stack_w, 2))
    b.append(entry(stack, review, stack_w, "finding", red=True))
    b.append(record(stack, review + after, stack_w, 8))
    for y in (plan, work):
        b.append(line(right, y, stack - 1.5, y, end="jny-ink"))
    # the finding goes into the record, and from there to the gate
    b.append(line(right, review - 7, stack - 1.5, review - 7, stroke=CORAL, end="jny-coral"))
    turn = (right + stack) / 2
    b.append(
        f'<path d="M{stack},{review + 7} H{turn} V{gate} H{right + 1.5}" '
        f'stroke="{CORAL}" stroke-width="1.5" fill="none" marker-end="url(#jny-coral)"/>'
    )
    return svg(312, top + step * 4 + h + 8, "jny", "".join(b))


def workbay_uxmap() -> str:
    b = []
    # inventory in, artifacts out
    b.append(box(24, 92, 160, 96))
    b.append(text(104, 118, "inventory", anchor="middle"))
    for i, s in enumerate(["jobs", "screens", "states", "flows"]):
        b.append(text(104, 136 + i * 14, s, size=11, fill=INK2, anchor="middle"))
    b.append(line(184, 140, 232, 140, end="uxm-ink"))
    b.append(box(236, 116, 150, 48))
    b.append(text(311, 136, "deterministic", size=12, anchor="middle"))
    b.append(text(311, 152, "render", size=12, anchor="middle"))
    for i, s in enumerate(["ASCII wireframes", "Mermaid flows", "Markdown tables"]):
        yy = 74 + i * 52
        b.append(line(386, 140, 430, yy + 20, end="uxm-ink", width=1))
        b.append(box(434, yy, 172, 40))
        b.append(text(520, yy + 24, s, size=12, anchor="middle"))
    # artifacts meet the ruler before any code exists
    b.append(line(520, 222, 520, 262, stroke=CORAL, width=2, end="uxm-coral"))
    b.append(box(384, 266, 222, 44, stroke=CORAL, width=2))
    b.append(text(495, 292, "critique by canon rule ID", size=12, fill=CORAL, anchor="middle"))
    b.append(text(24, 300, "all before implementation", size=12, fill=INK2))
    return svg(640, 330, "uxm", "".join(b))


PLATES = {
    "workbay-journey.svg": workbay_journey,
    "workbay-uxmap.svg": workbay_uxmap,
}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for name, fn in PLATES.items():
        path = OUT / name
        path.write_text(fn())
        print(f"wrote {path.relative_to(OUT.parents[1])}")


if __name__ == "__main__":
    main()
