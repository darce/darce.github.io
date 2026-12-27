#!/usr/bin/env python3
"""Geometry plates for the rotation-matrices article.

Site tokens, hard-edge SVG, labels only (captions live in the MDX Diagram
components).

One unit is one pixel on every screen, and a plate is at most 312 wide, the
content width of a 360px phone. In the drawings of turns, red is the position
after the turn, and dashes are the position before it. In the drawings of
perspective, red is the image on the screen. test/content/drawings.test.ts
checks these plates.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "public" / "images" / "research"

PAPER = "#ffffff"
INK = "#171920"
INK2 = "#464c5c"
CORAL = "#d9253f"
FLOOR = "#eef0f3"
GROUND = "#b9bdc8"
FONT = "ui-monospace, GeistMonoVariableVF, Helvetica, monospace"
# Font size of every label.
SIZE = 13
# Font size and depth of an index, as in R with a small z.
INDEX_SIZE = 10
INDEX_DROP = 3
# Length and width of an arrow head.
HEAD = 8


# ---------------------------------------------------------------------------
# Camera
# ---------------------------------------------------------------------------


@dataclass
class Camera:
    """Projects a point in space to a drawing. The four drawings of two turns share one."""

    ox: float
    oy: float
    scale: float

    def project(self, p: tuple) -> tuple[float, float]:
        # x points right, y points to the back and z points up, so a positive
        # turn follows the right-hand rule in the picture too.
        x, y, z = p
        return (
            self.ox + self.scale * (x + 0.42 * y),
            self.oy - self.scale * (z + 0.42 * y),
        )


# ---------------------------------------------------------------------------
# SVG primitives
# ---------------------------------------------------------------------------


def _text(x, y, s, *, fill=INK, anchor="start") -> str:
    return (
        f'<text x="{x:.1f}" y="{y:.1f}" font-family="{FONT}" font-size="{SIZE}" '
        f'fill="{fill}" text-anchor="{anchor}">{s}</text>'
    )


def _plate(w: int, h: int, body: list[str]) -> str:
    """A drawing at its real size: one unit is one pixel on every screen."""
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" '
        f'width="{w}" height="{h}" role="img">\n'
        f'<rect x="0" y="0" width="{w}" height="{h}" fill="{PAPER}"/>\n'
        + "\n".join(body)
        + "\n</svg>\n"
    )


def _polygon(pts: list, *, fill: str = "none", extra: str = "") -> str:
    d = " ".join(f"{x:.1f},{y:.1f}" for x, y in pts)
    return f'<polygon points="{d}" fill="{fill}"{extra}/>'


def _before(pts: list) -> str:
    """Dashes have one meaning: the position before the turn."""
    return _polygon(pts, extra=f' stroke="{INK2}" stroke-width="1.2" stroke-dasharray="5 4"')


def _after(pts: list) -> str:
    """Red has one meaning: the position after the turn."""
    return _polygon(
        pts, fill=CORAL, extra=f' fill-opacity="0.12" stroke="{CORAL}" stroke-width="1.7"'
    )


def _path(pts: list, *, stroke: str = INK, width: float = 1.5, extra: str = "") -> str:
    d = " L".join(f"{x:.1f},{y:.1f}" for x, y in pts)
    return f'<path d="M{d}" fill="none" stroke="{stroke}" stroke-width="{width}"{extra}/>'


def _arrow(pts: list, *, stroke: str = INK, width: float = 1.5) -> str:
    """A line or a curve through pts. The head has one size for every width."""
    tip = pts[-1]
    i = len(pts) - 2
    while i > 0 and math.dist(pts[i], tip) < HEAD:
        i -= 1
    # The line ends inside the head, so its square end does not show at the tip.
    gap = math.dist(pts[i], tip)
    ux, uy = (tip[0] - pts[i][0]) / gap, (tip[1] - pts[i][1]) / gap
    base = (tip[0] - HEAD * ux, tip[1] - HEAD * uy)
    half = HEAD / 2
    wings = [
        (base[0] - half * uy, base[1] + half * ux),
        (base[0] + half * uy, base[1] - half * ux),
    ]
    return (
        _path([*pts[: i + 1], base], stroke=stroke, width=width)
        + _polygon([tip, *wings], fill=stroke)
    )


def _write(name: str, content: str) -> Path:
    path = OUT / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")
    return path


# ---------------------------------------------------------------------------
# Transforms (active, right-handed, column-vector)
# ---------------------------------------------------------------------------


def rx(p, a):
    x, y, z = p
    c, s = math.cos(a), math.sin(a)
    return (x, y * c - z * s, y * s + z * c)


def rz(p, a):
    x, y, z = p
    c, s = math.cos(a), math.sin(a)
    return (x * c - y * s, x * s + y * c, z)


def rot2(p, a):
    x, y = p[0], p[1]
    c, s = math.cos(a), math.sin(a)
    return (x * c - y * s, x * s + y * c)


# ---------------------------------------------------------------------------
# 2D plates
# ---------------------------------------------------------------------------


def _polar(ox: float, oy: float, r: float, degrees: float, up: int = 1) -> tuple[float, float]:
    """A point at an angle from the x-axis. `up` is -1 on a plate where y points down."""
    t = math.radians(degrees)
    return (ox + r * math.cos(t), oy - up * r * math.sin(t))


def _turn(ox: float, oy: float, r: float, degrees: float, up: int = 1) -> list[str]:
    """The curved arrow from the x-axis, with θ outside, beside its middle."""
    x, y = _polar(ox, oy, r + 9, degrees / 2, up)
    return [
        _arrow([_polar(ox, oy, r, degrees * i / 60, up) for i in range(61)]),
        _text(x, y + 4.5, "θ"),
    ]


def _direction(oy: float, y_tip: float, up: int) -> str:
    ox = 34
    body = [
        _arrow([(ox, oy), (212, oy)]),
        _arrow([(ox, oy), (ox, y_tip)]),
        _text(219, oy + 4, "x"),
        _text(ox - 17, y_tip + (7 if up == 1 else 0), "y"),
        _arrow([(ox, oy), _polar(ox, oy, 150, 35, up)], stroke=CORAL, width=2),
        # The arc stops at the edge of the red arrow, not in its middle.
        *_turn(ox, oy, 62, 34, up),
    ]
    return _plate(240, 200, body)


def counterclockwise() -> str:
    return _direction(172, 18, 1)


def clockwise() -> str:
    return _direction(28, 182, -1)


def apply_rotation() -> str:
    ox, oy = 146, 176
    before = [(0, 0), (86, 0), (86, 38), (38, 38), (38, 142), (0, 142)]
    after = [rot2(p, math.radians(50)) for p in before]
    body = [
        # The axes leave out the two edges of the dashed L, or they would hide the dashes.
        _path([(28, oy), (ox, oy)], stroke=INK2, width=1),
        _arrow([(ox + 86, oy), (280, oy)], stroke=INK2, width=1),
        _path([(ox, 188), (ox, oy)], stroke=INK2, width=1),
        _arrow([(ox, oy - 142), (ox, 16)], stroke=INK2, width=1),
        _text(287, oy + 4, "x"),
        _text(ox - 17, 23, "y"),
        _before([(ox + x, oy - y) for x, y in before]),
        _after([(ox + x, oy - y) for x, y in after]),
        *_turn(ox, oy, 106, 48),
    ]
    return _plate(312, 200, body)


# ---------------------------------------------------------------------------
# Combining: the same L, two quarter turns, both orders
# ---------------------------------------------------------------------------


COMBINE_CAM = Camera(148, 172, 98)


# The letter L on the floor. The long arm follows y, the short arm follows x.
L_FLOOR = [(0, 0, 0), (0.8, 0, 0), (0.8, 0.36, 0), (0.36, 0.36, 0), (0.36, 1.32, 0), (0, 1.32, 0)]


def _quarter(shape: list, axis: str) -> list:
    turn = {"x": rx, "z": rz}[axis]
    return [turn(p, math.pi / 2) for p in shape]


def _free(shape: list, name: str) -> tuple:
    """Where the axis leaves the shape. A thin axis under dashes would hide them."""
    i = "xyz".index(name)
    on_axis = [p[i] for p in shape if all(abs(p[j]) < 1e-9 for j in range(3) if j != i)]
    return tuple(max(0, *on_axis) if j == i else 0 for j in range(3))


def _combine(
    before: list,
    axis: str,
    *,
    radius: float,
    a0: float,
    a1: float,
    label: tuple[float, float],
    at: float = 0.0,
) -> str:
    """One quarter turn around `axis`. The curved arrow runs from a0 to a1 degrees."""
    cam = COMBINE_CAM
    floor = [cam.project(p) for p in ((-1.42, 0, 0), (1, 0, 0), (1, 1.42, 0), (-1.42, 1.42, 0))]
    body = [_polygon(floor, fill=FLOOR)]
    tips = {"x": (1.05, 0, 0), "y": (0, 1.55, 0), "z": (0, 0, 1.52)}
    # The axis of the turn comes last, on top of the thin ones.
    for name in sorted(tips, key=lambda name: name == axis):
        if name == axis:
            body.append(_arrow([cam.project((0, 0, 0)), cam.project(tips[name])], width=2))
        else:
            start = cam.project(_free(before, name))
            body.append(_arrow([start, cam.project(tips[name])], stroke=INK2, width=1))
    for name, (dx, dy) in {"x": (7, 4), "y": (8, 2), "z": (-17, 7)}.items():
        x, y = cam.project(tips[name])
        body.append(_text(x + dx, y + dy, name))
    body.append(_before([cam.project(p) for p in before]))
    body.append(_after([cam.project(p) for p in _quarter(before, axis)]))
    turn = []
    for i in range(61):
        t = math.radians(a0 + (a1 - a0) * i / 60)
        c, s = radius * math.cos(t), radius * math.sin(t)
        turn.append(cam.project((c, s, 0) if axis == "z" else (at, c, s)))
    # On the floor the arrow can pass behind the z-axis. A small gap shows that.
    right = [p for p in turn if p[0] > cam.ox + 4]
    left = [p for p in turn if p[0] < cam.ox - 4]
    if right and left:
        body.append(_path(right))
        turn = left
    body.append(_arrow(turn))
    index = f'<tspan dy="{INDEX_DROP}" font-size="{INDEX_SIZE}">{axis}</tspan>'
    body.append(_text(label[0], label[1], f"R{index}"))
    return _plate(312, 190, body)


def combine_steps() -> list[tuple[str, str]]:
    turned = _quarter(L_FLOOR, "z")
    tipped = _quarter(L_FLOOR, "x")
    return [
        (
            "rotation-combine-1.svg",
            _combine(L_FLOOR, "z", radius=1.36, a0=93, a1=161, label=(61, 127)),
        ),
        (
            "rotation-combine-2.svg",
            _combine(turned, "x", radius=0.86, a0=4, a1=84, label=(183, 85)),
        ),
        (
            "rotation-combine-3.svg",
            _combine(L_FLOOR, "x", radius=1.32, a0=0, a1=90, at=0.44, label=(241, 45)),
        ),
        (
            "rotation-combine-4.svg",
            _combine(tipped, "z", radius=1.08, a0=14, a1=86, label=(267, 141)),
        ),
    ]


# ---------------------------------------------------------------------------
# Perspective: a flat view from the side
# ---------------------------------------------------------------------------


EYE_X = 22


def _measure(x0: float, x1: float, y: float, label: str) -> list[str]:
    """A line with a tick at each end and its label in a gap in the middle."""
    middle = (x0 + x1) / 2
    # The gap fits the widest font of the list, 0.61 em for each character.
    half = len(label) * SIZE * 0.61 / 2 + 5
    return [
        *(_path([(x, y - 4), (x, y + 4)], stroke=INK2, width=1) for x in (x0, x1)),
        _path([(x0, y), (middle - half, y)], stroke=INK2, width=1),
        _path([(middle + half, y), (x1, y)], stroke=INK2, width=1),
        _text(middle, y + 4.5, label, fill=INK2, anchor="middle"),
    ]


def _side_view(
    *,
    ground: float,
    screen: tuple[float, float, float],
    tree: tuple[float, float, float],
    prefix: str = "",
) -> tuple[list[str], float]:
    """An eye, a screen and a tree on one line, and the ray to the top of the tree.

    `screen` is (x, top, bottom), `tree` is (x, height, width). Returns the
    drawing and the y of the point where the ray crosses the screen. Red has one
    meaning: the image on the screen. test/components/projectImageCaptions.test.tsx
    finds the parts by their ids.
    """
    sx, s_top, s_bottom = screen
    tx, height, width = tree
    top = ground - height
    crossing = ground - height * (sx - EYE_X) / (tx - EYE_X)
    base = ground - 0.15 * height
    outline = [
        (tx, top),
        (tx + width / 2, base),
        (tx + 3, base),
        (tx + 3, ground),
        (tx - 3, ground),
        (tx - 3, base),
        (tx - width / 2, base),
    ]

    def named(name: str) -> str:
        return f' id="{prefix}{name}"'

    return [
        _path([(EYE_X + 9, ground), (300, ground)], stroke=GROUND, width=1),
        _path([(sx, s_top), (sx, s_bottom)], extra=named("screen")),
        _polygon(outline, fill=PAPER, extra=f' stroke="{INK}" stroke-width="1.5"{named("tree")}'),
        _path([(sx, ground), (sx, crossing)], stroke=CORAL, width=4, extra=named("image")),
        _path([(EYE_X, ground), (tx, top)], width=1.2, extra=named("ray")),
        # The eye covers the start of the ray, so the ray begins at its edge.
        f'<path d="M{EYE_X - 9},{ground} Q{EYE_X},{ground - 10} {EYE_X + 9},{ground} '
        f'Q{EYE_X},{ground + 10} {EYE_X - 9},{ground} Z" '
        f'fill="{PAPER}" stroke="{INK}" stroke-width="1.5"/>',
        f'<circle cx="{EYE_X}" cy="{ground}" r="2.5" fill="{INK}"{named("eye")}/>',
    ], crossing


def perspective() -> str:
    screen, tree = 104, 214
    view, _ = _side_view(ground=150, screen=(screen, 26, 160), tree=(tree, 122, 36))
    return _plate(312, 234, [
        *view,
        _text(EYE_X, 133, "eye", anchor="middle"),
        _text(screen, 18, "screen", anchor="middle"),
        _text(screen + 9, 123, "height", fill=CORAL),
        _text(screen + 9, 139, "on screen", fill=CORAL),
        _text(tree + 25, 90, "height"),
        _text(tree + 25, 106, "in space"),
        *_measure(EYE_X, screen, 184, "d"),
        *_measure(EYE_X, tree, 212, "depth"),
    ])


def f_projection() -> str:
    """The same tree at twice and at four times the distance to the screen."""
    screen, height, width = 80, 80, 30
    body = [
        _text(EYE_X, 86, "eye", anchor="middle"),
        _text(screen, 18, "screen", anchor="middle"),
    ]
    for name, dy, factor in (("near", 0, 2), ("far", 150, 4)):
        tree, ground = EYE_X + factor * (screen - EYE_X), 104 + dy
        view, crossing = _side_view(
            ground=ground,
            screen=(screen, 26 + dy, 113 + dy),
            tree=(tree, height, width),
            prefix=f"{name}-",
        )
        body += [
            *view,
            _text(tree + 8, ground - height + 6, "A"),
            _text(screen - 6, crossing - 7, "B", anchor="end"),
            _text(tree + 23, ground - 32, name),
            *_measure(EYE_X, screen, 126 + dy, "d"),
            *_measure(EYE_X, tree, 146 + dy, "d − z"),
        ]
    return _plate(312, 312, body)


def main() -> None:
    written = [
        _write("rotation-ccw.svg", counterclockwise()),
        _write("rotation-cw.svg", clockwise()),
        _write("rotation-apply.svg", apply_rotation()),
        _write("rotation-perspective.svg", perspective()),
        _write("rotation-f-projection.svg", f_projection()),
    ]
    written += [_write(name, content) for name, content in combine_steps()]
    root = Path(__file__).resolve().parents[1]
    for p in written:
        print(p.relative_to(root))


if __name__ == "__main__":
    main()
