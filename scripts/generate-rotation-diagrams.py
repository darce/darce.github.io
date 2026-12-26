#!/usr/bin/env python3
"""Geometry plates for the rotation-matrices article.

Site tokens, hard-edge SVG, labels only (captions live in the MDX Diagram
components).

In the drawings of turns one unit is one pixel on every screen, and a plate is
at most 312 wide, the content width of a 360px phone. Red is the position after
the turn, dashes are the position before it. test/content/drawings.test.ts
checks these plates.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "public" / "images" / "research"

PAPER = "#ffffff"
INK = "#171920"
INK2 = "#464c5c"
CORAL = "#d9253f"
BLUE = "#3c00f7"
GREEN = "#0c8a3e"
FLOOR = "#eef0f3"
GROUND = "#b9bdc8"
FONT = "ui-monospace, GeistMonoVariableVF, Helvetica, monospace"
# Equations: serif + italic variables (ISO 80000 / AMS). Words stay roman.
MATH = "Cambria Math, 'STIX Two Math', 'Times New Roman', Times, serif"

# Strokes of the pinhole plates.
SW_AXIS = 1.5
SW_BRACE = 1.8
# Length and width of an arrow head in the drawings of turns.
HEAD = 8


# ---------------------------------------------------------------------------
# Camera
# ---------------------------------------------------------------------------


@dataclass
class Camera:
    """Projects world points to SVG. One camera per scene; frames share it."""

    ox: float
    oy: float
    scale: float
    kind: str = "zup"  # zup | pinhole

    def project(self, p: tuple) -> tuple[float, float]:
        if self.kind == "pinhole":
            x, y, z = p
            return (
                self.ox + 0.88 * self.scale * z + 0.52 * self.scale * y,
                self.oy - 0.92 * self.scale * x - 0.38 * self.scale * z + 0.30 * self.scale * y,
            )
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


def _svg(
    w: float,
    h: float,
    body: str,
    *,
    x: float = 0,
    y: float = 0,
) -> str:
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x:.1f} {y:.1f} {w:.1f} {h:.1f}" '
        f'width="{w:.0f}" height="{h:.0f}" role="img">\n'
        f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" fill="{PAPER}"/>\n'
        f"{body}\n</svg>\n"
    )


def _crop(pts: list, pad: float = 22) -> tuple[float, float, float, float]:
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    x0, y0 = min(xs) - pad, min(ys) - pad
    return x0, y0, max(xs) - x0 + pad, max(ys) - y0 + pad


def _defs(prefix: str) -> str:
    parts = []
    for name, color in (("ink", INK), ("coral", CORAL), ("blue", BLUE), ("green", GREEN)):
        parts.append(
            f'<marker id="{prefix}-{name}" viewBox="0 0 10 10" refX="9" refY="5" '
            f'markerWidth="6.5" markerHeight="6.5" orient="auto">'
            f'<path d="M0,0 L10,5 L0,10 z" fill="{color}"/>'
            f"</marker>"
        )
    return "<defs>\n" + "\n".join(parts) + "\n</defs>"


def _text(x, y, s, *, size=13, fill=INK, anchor="start", italic=False, math=False) -> str:
    face = MATH if math else FONT
    ital = ' font-style="italic"' if italic else ""
    return (
        f'<text x="{x:.1f}" y="{y:.1f}" font-family="{face}" font-size="{size}" '
        f'fill="{fill}" text-anchor="{anchor}"{ital}>{s}</text>'
    )


def _line(x1, y1, x2, y2, *, stroke=INK, width=1.2, end=None, dash=None) -> str:
    extra = ""
    if end:
        extra += f' marker-end="url(#{end})"'
    if dash:
        extra += f' stroke-dasharray="{dash}"'
    return (
        f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" '
        f'stroke="{stroke}" stroke-width="{width}" fill="none"{extra}/>'
    )


def _circle(x, y, r, *, fill=INK) -> str:
    return f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="{fill}"/>'


def _eq(x, y, parts, *, size=16, anchor="start") -> str:
    """Left-aligned displayed math. parts: (text, color, italic?)."""
    inner = []
    for item in parts:
        s, c = item[0], item[1]
        italic = item[2] if len(item) > 2 else False
        st = ' font-style="italic"' if italic else ""
        inner.append(f'<tspan fill="{c}"{st}>{s}</tspan>')
    return (
        f'<text x="{x:.1f}" y="{y:.1f}" font-family="{MATH}" font-size="{size}" '
        f'text-anchor="{anchor}">{"".join(inner)}</text>'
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
# Mobjects
# ---------------------------------------------------------------------------


@dataclass
class Axes:
    """The three axes of a pinhole plate."""

    reach: tuple = (1.35, 1.35, 1.25)
    prefix: str = "ax"
    z_label: str = "z"

    def draw(self, cam: Camera) -> tuple[list[str], list]:
        o = cam.project((0, 0, 0))
        tips = {
            "x": cam.project((self.reach[0], 0, 0)),
            "y": cam.project((0, self.reach[1], 0)),
            "z": cam.project((0, 0, self.reach[2])),
        }
        parts = [_defs(self.prefix)]
        pts = [o]
        for name, tip in tips.items():
            end = f"{self.prefix}-ink"
            parts.append(_line(o[0], o[1], tip[0], tip[1], width=SW_AXIS, end=end))
            if name == "x":
                parts.append(_text(tip[0] + 8, tip[1] + 5, "x", size=15))
            elif name == "y":
                parts.append(_text(tip[0] + 10, tip[1] + 14, "y", size=15))
            else:
                if self.z_label == "z":
                    parts.append(_text(tip[0] - 16, tip[1] - 4, "z", size=15))
                else:
                    parts.append(_text(tip[0] + 8, tip[1] - 4, self.z_label, size=15))
                    pts.append((tip[0] + 8 + len(self.z_label) * 9, tip[1] - 20))
            pts.append(tip)
        return parts, pts


@dataclass
class Brace:
    """Hard-edge brace attached to a world-space segment."""

    a: tuple
    b: tuple
    label: str
    color: str = INK2
    offset: float = 30
    size: int = 14
    nudge: tuple[float, float] = (0.0, 0.0)
    math: bool | None = None

    def draw(self, cam: Camera) -> tuple[list[str], list]:
        a, b = cam.project(self.a), cam.project(self.b)
        dx, dy = b[0] - a[0], b[1] - a[1]
        length = math.hypot(dx, dy) or 1.0
        nx, ny = -dy / length, dx / length
        off = self.offset
        if off < 0:
            nx, ny = -nx, -ny
            off = abs(off)
        tick, nub = 9.0, 7.0
        a2 = (a[0] + nx * off, a[1] + ny * off)
        b2 = (b[0] + nx * off, b[1] + ny * off)
        a1 = (a[0] + nx * (off - tick), a[1] + ny * (off - tick))
        b1 = (b[0] + nx * (off - tick), b[1] + ny * (off - tick))
        mx, my = (a2[0] + b2[0]) / 2, (a2[1] + b2[1]) / 2
        nub_pt = (mx + nx * nub, my + ny * nub)
        words = self.label.split()
        lines = (
            [words[0], " ".join(words[1:])]
            if len(words) >= 3 and any(len(w) > 2 for w in words)
            else [self.label]
        )
        # Just past the nub — stacked lines stay next to the bar, not on it.
        use_math = self.math if self.math is not None else len(self.label) <= 3
        gap = 14.0 if len(lines) > 1 else 22.0
        char_w = 9.0 if use_math else 7.4
        span = char_w * max(len(line) for line in lines)
        ly = my + ny * (nub + gap) + self.nudge[1]
        # Word labels are left-justified. Math stays centered on the nub.
        if use_math:
            lx = mx + nx * (nub + gap) + self.nudge[0]
            anchor = "middle"
        elif nx < 0:
            # Label is on the left of the bar: block ends near the nub.
            lx = nub_pt[0] - 8 - span + self.nudge[0]
            ly = nub_pt[1] + self.nudge[1]
            anchor = "start"
        else:
            lx = nub_pt[0] + 10 + self.nudge[0]
            ly = nub_pt[1] + self.nudge[1]
            anchor = "start"
        parts = [
            _line(a1[0], a1[1], a2[0], a2[1], stroke=self.color, width=SW_BRACE),
            _line(a2[0], a2[1], b2[0], b2[1], stroke=self.color, width=SW_BRACE),
            _line(b2[0], b2[1], b1[0], b1[1], stroke=self.color, width=SW_BRACE),
            _line(mx, my, nub_pt[0], nub_pt[1], stroke=self.color, width=SW_BRACE),
        ]
        box = [a1, b1, a2, b2, nub_pt]
        line_h = self.size + 3
        y0 = ly - (len(lines) - 1) * line_h / 2 + 4
        for i, line in enumerate(lines):
            yy = y0 + i * line_h
            parts.append(
                _text(
                    lx,
                    yy,
                    line,
                    size=self.size,
                    fill=self.color,
                    anchor=anchor,
                    italic=use_math,
                    math=use_math,
                )
            )
            if anchor == "middle":
                box.extend([(lx - span / 2, yy), (lx + span / 2, yy)])
            else:
                box.extend([(lx, yy), (lx + char_w * len(line), yy)])
        return parts, box


def _away(a: tuple, b: tuple, t: float = 0.2) -> tuple:
    """Point a fraction of the way from a to b — keeps rays off the eye."""
    return tuple(a[i] + t * (b[i] - a[i]) for i in range(len(a)))


def _pin(p: tuple, d: float) -> tuple:
    """Pinhole hit: ray from the origin through p, onto the plane z = d."""
    x, y, z = p
    t = d / z
    return (x * t, y * t, d)


def _tree(
    top: tuple[float, float],
    bot: tuple[float, float],
    *,
    fill: str,
    stroke: str,
    opacity: float = 1.0,
    halo: bool = False,
) -> list[str]:
    """Deciduous tree: visible canopy top is `top`, trunk base is `bot` (SVG)."""
    cx, ty = top
    _, by = bot
    h = max(by - ty, 1.0)
    r = min(0.28 * h, 0.50 * h)
    # Main disc top sits on `top`, so the pinhole ray hits the visible edge.
    discs = (
        (cx, ty + r, r),
        (cx - 0.58 * r, ty + 1.32 * r, 0.70 * r),
        (cx + 0.58 * r, ty + 1.32 * r, 0.70 * r),
    )
    tw, trunk_top = 0.08 * h, ty + 1.85 * r
    if trunk_top > by - 2:
        trunk_top = (ty + by) * 0.62
    op = f' fill-opacity="{opacity:.2f}"' if opacity < 1 else ""
    parts: list[str] = []
    if halo:
        hw = 3.2
        parts.append(
            f'<rect x="{cx - tw:.1f}" y="{trunk_top:.1f}" width="{2 * tw:.1f}" '
            f'height="{by - trunk_top:.1f}" fill="none" stroke="{PAPER}" stroke-width="{hw}"/>'
        )
        for x, y, rr in discs:
            parts.append(
                f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{rr:.1f}" fill="none" '
                f'stroke="{PAPER}" stroke-width="{hw}"/>'
            )
    parts.append(
        f'<rect x="{cx - tw:.1f}" y="{trunk_top:.1f}" width="{2 * tw:.1f}" '
        f'height="{by - trunk_top:.1f}" fill="{stroke}"{op} stroke="{stroke}" stroke-width="1.1"/>'
    )
    # Opaque fills so the three discs read as one canopy, not a Venn diagram.
    for x, y, rr in discs:
        parts.append(
            f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{rr:.1f}" fill="{fill}"{op} '
            f'stroke="{stroke}" stroke-width="1.2"/>'
        )
    return parts


@dataclass
class Tree:
    """Tree spanning a world-space top→bottom edge (same path for world and screen)."""

    top: tuple
    bottom: tuple
    color: str = CORAL
    label: str = ""
    label_color: str = CORAL
    opacity: float = 1.0
    halo: bool = False
    clip: str | None = None
    ray_style: str | None = None  # "solid" | "dashed" — swatch next to the label

    def draw(self, cam: Camera) -> tuple[list[str], list]:
        pt, pb = cam.project(self.top), cam.project(self.bottom)
        h = max(pb[1] - pt[1], 1.0)
        r = 0.28 * h
        parts = _tree(
            pt, pb, fill=self.color, stroke=self.color, opacity=self.opacity, halo=self.halo
        )
        if self.clip:
            parts = [f'<g clip-path="url(#{self.clip})">', *parts, "</g>"]
        pts = [
            (pt[0] - 1.35 * r, pt[1]),
            (pt[0] + 1.35 * r, pb[1]),
            pt,
            pb,
        ]
        if self.label:
            lx, ly = pt[0] + 1.55 * r, pt[1] + 0.32 * h
            if self.ray_style:
                x1, x2, ym = lx, lx + 22, ly - 4
                dash = "5 3" if self.ray_style == "dashed" else None
                parts.append(_line(x1, ym, x2, ym, stroke=BLUE, width=1.8, dash=dash))
                parts.append(_text(x2 + 6, ly, self.label, size=14, fill=self.label_color))
                pts.append((x2 + 6 + 8 * len(self.label), ly))
            else:
                parts.append(_text(lx, ly, self.label, size=14, fill=self.label_color))
                pts.append((lx + 8 * len(self.label), ly))
        return parts, pts


@dataclass
class Eye:
    def draw(self, cam: Camera) -> tuple[list[str], list]:
        cx, cy = cam.project((0.0, 0.0, 0.0))
        r, arm = 18.0, 22.0
        a0, a1 = math.radians(-45), math.radians(45)
        ux, uy = cx + arm * math.cos(a1), cy - arm * math.sin(a1)
        lx, ly = cx + arm * math.cos(a0), cy - arm * math.sin(a0)
        ax0, ay0 = cx + r * math.cos(a1), cy - r * math.sin(a1)
        ax1, ay1 = cx + r * math.cos(a0), cy - r * math.sin(a0)
        parts = [
            f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="20" fill="{PAPER}" stroke="none"/>',
            f'<path d="M{cx:.1f},{cy:.1f} L{ax0:.1f},{ay0:.1f} '
            f'A{r:.1f},{r:.1f} 0 0 1 {ax1:.1f},{ay1:.1f} Z" fill="{PAPER}" stroke="none"/>',
            f'<path d="M{ux:.1f},{uy:.1f} L{cx:.1f},{cy:.1f} L{lx:.1f},{ly:.1f}" '
            f'fill="none" stroke="{INK}" stroke-width="1.8" stroke-linejoin="miter"/>',
            f'<path d="M{ax0:.1f},{ay0:.1f} A{r:.1f},{r:.1f} 0 0 1 {ax1:.1f},{ay1:.1f}" '
            f'fill="none" stroke="{INK}" stroke-width="1.8"/>',
        ]
        return parts, [(cx, cy), (ux, uy), (lx, ly), (cx - 24, cy - 24)]


@dataclass
class Dot:
    point: tuple
    color: str = INK
    r: float = 5.5

    def draw(self, cam: Camera) -> tuple[list[str], list]:
        x, y = cam.project(self.point)
        return [_circle(x, y, self.r, fill=self.color)], [(x, y)]


@dataclass
class Seg:
    a: tuple
    b: tuple
    color: str = INK
    width: float = 1.4
    dash: str | None = None
    end: str | None = None

    def draw(self, cam: Camera) -> tuple[list[str], list]:
        a, b = cam.project(self.a), cam.project(self.b)
        return [_line(a[0], a[1], b[0], b[1], stroke=self.color, width=self.width, end=self.end, dash=self.dash)], [
            a,
            b,
        ]


@dataclass
class Screen:
    d: float
    hx: float = 1.28
    hy: float = 0.82
    clip_id: str | None = None

    def corners(self) -> list:
        return [
            (self.hx, -self.hy, self.d),
            (self.hx, self.hy, self.d),
            (-self.hx * 0.56, self.hy, self.d),
            (-self.hx * 0.56, -self.hy, self.d),
        ]

    def top(self, cam: Camera) -> tuple[float, float]:
        q = [cam.project(p) for p in self.corners()[:2]]
        return ((q[0][0] + q[1][0]) / 2, min(q[0][1], q[1][1]))

    def draw(self, cam: Camera) -> tuple[list[str], list]:
        q = [cam.project(p) for p in self.corners()]
        d = " ".join(f"{x:.1f},{y:.1f}" for x, y in q)
        tx, ty = self.top(cam)
        lab = (tx, ty - 14)
        parts = []
        if self.clip_id:
            parts.append(f'<clipPath id="{self.clip_id}"><polygon points="{d}"/></clipPath>')
        parts += [
            f'<polygon points="{d}" fill="{BLUE}" fill-opacity="0.10" '
            f'stroke="{BLUE}" stroke-width="1.6"/>',
            _text(lab[0], lab[1], "screen", size=14, fill=BLUE, anchor="middle"),
        ]
        return parts, [*q, lab]


# ---------------------------------------------------------------------------
# Scene
# ---------------------------------------------------------------------------


@dataclass
class Scene:
    camera: Camera
    prefix: str = "sc"
    items: list = field(default_factory=list)

    def add(self, *mobs) -> Scene:
        self.items.extend(mobs)
        return self

    def gather(self) -> tuple[list[str], list]:
        parts: list[str] = []
        pts: list = []
        for mob in self.items:
            p, q = mob.draw(self.camera)
            parts.extend(p)
            pts.extend(q)
        return parts, pts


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
    body.append(_text(label[0], label[1], f"R{axis}"))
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
    half = len(label) * 13 * 0.61 / 2 + 5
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
    cam = Camera(70, 250, 142, kind="pinhole")
    d, hgt = 1.38, 0.78
    # Opposite sides so the two images do not nest; y_near kept inside the film.
    y_near, y_far = 0.56, -0.60
    # Article world convention: eye at z=d, screen at z=0, objects
    # behind the screen at negative world z. The drawing's third component
    # is eye-relative depth d-z, not world z or the screen-to-object gap.
    world_z_near, world_z_far = -0.92, -2.05
    eye = (0.0, 0.0, 0.0)
    zn, zf = d - world_z_near, d - world_z_far
    near_top, near_bot = (hgt, y_near, zn), (0.0, y_near, zn)
    far_top, far_bot = (hgt, y_far, zf), (0.0, y_far, zf)
    sn_top, sn_bot = _pin(near_top, d), _pin(near_bot, d)
    sf_top, sf_bot = _pin(far_top, d), _pin(far_bot, d)
    plane = (0.0, 0.0, d)
    n_z = (0.0, 0.0, zn)
    screen = Screen(d, hx=1.22, hy=1.10, clip_id="fp-film")
    scene = Scene(cam, "fp")
    scene.add(
        Axes(reach=(1.32, 1.20, zf + 0.22), prefix="fp", z_label="depth"),
        screen,
        Tree(far_top, far_bot, CORAL),
        Tree(near_top, near_bot, CORAL),
        Tree(sf_top, sf_bot, INK2, halo=True, clip="fp-film"),
        Tree(sn_top, sn_bot, INK, halo=True, clip="fp-film"),
        # Rays after the trees so the arrow sits on the edge, not under the canopy.
        Seg(_away(eye, far_bot, 0.08), far_bot, GREEN, 1.25, dash="5 3", end="fp-green"),
        Seg(_away(eye, far_top, 0.08), far_top, GREEN, 1.45, dash="5 3", end="fp-green"),
        Seg(_away(eye, near_bot, 0.08), near_bot, GREEN, 1.55, end="fp-green"),
        Seg(_away(eye, near_top, 0.08), near_top, GREEN, 1.8, end="fp-green"),
        Dot(sf_top, INK2, 2.8),
        Dot(sf_bot, INK2, 2.8),
        Dot(sn_top, INK, 3.0),
        Dot(sn_bot, INK, 3.0),
        Brace(eye, plane, "d", BLUE, offset=34, size=16),
        Brace(eye, n_z, "d − z", INK2, offset=62, math=True),
        Eye(),
    )
    parts, pts = scene.gather()
    left = min(p[0] for p in pts)
    top_y = min(p[1] for p in pts)
    eq = (left, top_y - 6)
    parts.append(
        _eq(
            eq[0],
            eq[1] - 18,
            [("screen-plane scale", INK)],
            size=15,
        )
    )
    parts.append(
        _eq(
            eq[0],
            eq[1],
            [
                ("= ", INK),
                ("d", BLUE, True),
                (" / (", INK),
                ("d", BLUE, True),
                (" − ", INK2),
                ("z", INK2, True),
                (")", INK),
            ],
            size=15,
        )
    )
    # One stacked key: solid = near, dashed = far.
    kx, ky = eq[0], eq[1] + 22
    parts += [
        _line(kx, ky, kx + 22, ky, stroke=GREEN, width=1.8),
        _text(kx + 28, ky + 4, "near", size=13, fill=INK),
        _line(kx, ky + 18, kx + 22, ky + 18, stroke=GREEN, width=1.45, dash="5 3"),
        _text(kx + 28, ky + 22, "far", size=13, fill=INK),
    ]
    pts.extend(
        [
            eq,
            (eq[0] + 200, eq[1] - 28),
            (kx, ky - 8),
            (kx + 70, ky + 28),
        ]
    )
    x0, y0, w, hgt_box = _crop(pts, pad=22)
    return _svg(w, hgt_box, "\n".join(parts), x=x0, y=y0)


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
