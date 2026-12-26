#!/usr/bin/env python3
"""Concept plates for the agent-memory research entries.

Same contract as generate-rotation-diagrams.py: site tokens, hard-edge SVG,
labels only (captions live in the MDX Diagram components).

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


def point(x, y, fill) -> str:
    """A square of 8, centered on x and y."""
    return f'<rect x="{x - 4}" y="{y - 4}" width="8" height="8" fill="{fill}"/>'


def record_height(n) -> int:
    return PITCH * (n - 1) + ENTRY


def record(x, y, w, n, *, red=(), marked=()) -> str:
    """The record: a stack of n flat boxes, each of them one entry.

    Entries in `red` are red as a whole; entries in `marked` hold a red square.
    """
    b = []
    for i in range(n):
        top = y + PITCH * i
        color = CORAL if i + 1 in red else INK
        fill = CORAL if i + 1 in red else "none"
        b.append(box(x, top, w, ENTRY, stroke=color, width=1, fill=fill))
        if i + 1 in marked:
            b.append(point(x + w - 9, top + ENTRY / 2, CORAL))
    return "".join(b)


def packet(x, y, w) -> str:
    """A box of height 46 that holds the two red entries."""
    return box(x, y, w, 46) + record(x + 10, y + 10, w - 20, 2, red={1, 2})


def memory_loop() -> str:
    b = []
    # session A and the lines of its conversation
    b.append(box(8, 8, 208, 58))
    for y, length in [(20, 150), (31, 184), (42, 96), (53, 168)]:
        b.append(line(20, y, 20 + length, y, stroke=INK2, width=1))
    b.append(label(224, 37, "session A"))
    b.append(arrow(112, 66, 100, "loop"))
    b.append(label(120, 82, "writes entries"))
    # the record, from which two entries go on
    b.append(record(8, 100, 208, 5, red={2, 4}))
    b.append(label(224, 135.5, "the record"))
    b.append(arrow(112, 171.5, 206, "loop", stroke=CORAL))
    b.append(label(120, 188, "context packet", fill=CORAL))
    b.append(packet(8, 206, 208))
    b.append(label(224, 229, "session B"))
    return svg(312, 260, "loop", "".join(b))


def memory_vector() -> str:
    b = []
    b.append(box(8, 8, 176, 42, stroke=CORAL))
    b.append(label(96, 29, "Why was the retry", "approach rejected?", anchor="middle"))
    b.append(label(192, 29, "question", fill=CORAL))
    b.append(arrow(96, 50, 82, "vec"))
    b.append(label(104, 65, "small model"))
    b.append(box(8, 82, 176, 26))
    b.append(label(96, 95, "0.12, \u22120.83, 0.07, \u2026", anchor="middle"))
    b.append(label(192, 95, "embedding"))
    b.append(arrow(96, 108, 138, "vec"))
    # the map: two texts near each other, one far away
    b.append(box(8, 138, 296, 110, width=1))
    b.append(label(16, 152, "map of meanings"))
    b.append(line(162, 175, 186, 193, dash="3 3", width=1))
    b.append(point(158, 172, CORAL))
    b.append(label(148, 172, "question", fill=CORAL, anchor="end"))
    b.append(point(190, 196, INK))
    b.append(label(200, 198, "old decision"))
    b.append(point(22, 234, INK2))
    b.append(label(32, 234, "unrelated entry", fill=INK2))
    return svg(312, 256, "vec", "".join(b))


def memory_layers() -> str:
    b = []
    b.append(record(8, 8, 232, 5, red={2, 4}))
    b.append(label(248, 43.5, "the", "record"))
    for x in (62, 186):
        b.append(arrow(x, 79.5, 110, "layers"))
        b.append(arrow(x, 152, 182, "layers"))
    b.append(box(8, 110, 108, 42))
    b.append(label(62, 131, "search by ID", "or phrase", anchor="middle"))
    b.append(box(132, 110, 108, 42, dash="4 3"))
    b.append(label(186, 131, "search by", "meaning", anchor="middle"))
    b.append(packet(8, 182, 232))
    b.append(label(248, 205, "context", "packet"))
    return svg(312, 236, "layers", "".join(b))


def memory_boundary() -> str:
    b = []
    b.append(label(8, 14, "my machine"))
    b.append(box(8, 27, 296, 121))
    b.append(label(20, 40, "the record"))
    b.append(record(20, 53, 272, 5, red={2, 4}))
    # two ways out, and one that stops inside the frame
    for x in (52, 156):
        b.append(arrow(x, 124.5, 180, "bound", stroke=CORAL))
    b.append(line(260, 124.5, 260, 142))
    b.append(line(251, 142, 269, 142))
    for x, words in [
        (8, ("shared", "export")),
        (112, ("hosted", "model")),
        (216, ("version", "control")),
    ]:
        b.append(box(x, 180, 88, 42))
        b.append(label(x + 44, 201, *words, anchor="middle"))
    return svg(312, 230, "bound", "".join(b))


def bracket(x, top, bottom, tick) -> str:
    """A bracket at x; `tick` points toward the entries."""
    return (
        line(x, top, x, bottom)
        + line(x, top, x + tick, top)
        + line(x, bottom, x + tick, bottom)
    )


def memory_window() -> str:
    b = []
    top = 8
    b.append(record(104, top, 90, 16, marked={2, 9, 10, 11, 12, 13}))
    bottom = top + record_height(16)
    b.append(bracket(90, top, bottom, 7))
    b.append(label(8, (top + bottom) / 2, "the whole", "record"))
    seen = top + record_height(2)
    b.append(bracket(208, top, seen, -7))
    b.append(label(216, (top + seen) / 2 + 2, "one session", "sees these"))
    group = top + PITCH * 8 + record_height(5) / 2
    b.append(label(204, group, "failed", "reviews", fill=CORAL))
    return svg(312, bottom + 8, "win", "".join(b))


PLATES = {
    "memory-loop.svg": memory_loop,
    "memory-vector.svg": memory_vector,
    "memory-layers.svg": memory_layers,
    "memory-boundary.svg": memory_boundary,
    "memory-window.svg": memory_window,
}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for name, fn in PLATES.items():
        path = OUT / name
        path.write_text(fn())
        print(f"wrote {path.relative_to(OUT.parents[1])}")


if __name__ == "__main__":
    main()
