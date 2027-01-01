"""Patent-style line drawings in true isometric projection, 336 units wide.

Space has three axes with one scale: depth runs up and right, width runs down
and right, height runs straight up. at(depth, width, height) gives the point on
the page. Compose from back to front, because faces hide what is behind them.

Outlines weigh 1.25, thin lines 0.75. Hidden edges use dash="hidden", an axis
uses dash="axis". The accent marks only the subject. Section lines (hatch)
replace tints. Labels stand clear of the object and reach it with a curved
lead line. write() moves the drawing so that its ink starts at the top left
corner, and it reports the height for the article.
"""

from math import cos, dist, radians, sin
from pathlib import Path
from xml.sax.saxutils import escape

IMAGES = Path(__file__).resolve().parents[2] / "public" / "images"
FONT = "ui-monospace, GeistMonoVariableVF, Helvetica, monospace"
INK, ACCENT, PAPER = "#171920", "#b91c34", "#e7eaef"
DARK = {INK: "#e4e7ef", ACCENT: "#ff5270", PAPER: "#13151a"}
WIDTH = 336
OUTLINE, THIN = 1.25, 0.75
DASHES = {"hidden": "4 3", "axis": "8 3 2 3"}


def at(depth, width, height=0):
    return (depth + width) * cos(radians(30)), (width - depth) / 2 - height


class Figure:
    """Compose once in light ink, then write both themes and optionally a card."""

    def __init__(self):
        self._parts = []
        self._bounds = []

    def _shape(self, commands, *, accent=False, thin=False, fill=None, opacity=None, dash=None):
        points = [point for _, group in commands for point in group]
        self._bounds += points
        ink = ACCENT if accent else INK
        extra = f' fill-opacity="{opacity}"' if opacity is not None else ""
        if dash:
            extra += f' stroke-dasharray="{DASHES[dash]}"'
        self._parts.append(("path", commands, (
            f'fill="{fill or "none"}" stroke="{ink}" stroke-width="{THIN if thin else OUTLINE}"{extra}'
        )))

    def line(self, *points, **style):
        self._shape([("M", points[:1]), ("L", points[1:])], **style)

    def face(self, *points, **style):
        """A closed outline. The default paper fill hides the parts behind it."""
        self._shape([("M", points[:1]), ("L", points[1:]), ("Z", ())], **{"fill": PAPER, **style})

    def box(self, depth, width, height, size, **style):
        """A solid from its nearest-left floor corner. Returns top, front, side."""
        d, w, h = size
        far, right, up = depth + d, width + w, height + h
        faces = (
            (at(depth, width, up), at(far, width, up), at(far, right, up), at(depth, right, up)),
            (at(depth, width, height), at(depth, right, height), at(depth, right, up), at(depth, width, up)),
            (at(depth, right, height), at(far, right, height), at(far, right, up), at(depth, right, up)),
        )
        for face in faces:
            self.face(*face, **style)
        return faces

    def hatch(self, face, *, gap=4, accent=False):
        """Section lines at 45 degrees, cut at the edges of a convex face."""
        offsets = [(y - x) * sin(radians(45)) for x, y in face]
        level = (min(offsets) // gap + 1) * gap
        while level < max(offsets):
            ends = []
            for i, start in enumerate(face):
                end, a, b = face[(i + 1) % len(face)], offsets[i], offsets[(i + 1) % len(face)]
                if (a - level) * (b - level) < 0:
                    share = (level - a) / (b - a)
                    ends.append(tuple(p + share * (q - p) for p, q in zip(start, end)))
            if len(ends) == 2:
                self.line(*ends, thin=True, accent=accent)
            level += gap

    def mark(self, point, *, accent=False):
        """A square of 7 units on an isolated point."""
        x, y = point
        self._shape([("M", [(x - 3.5, y - 3.5)]), ("L", [(x + 3.5, y - 3.5), (x + 3.5, y + 3.5), (x - 3.5, y + 3.5)]),
                     ("Z", ())], accent=accent, thin=True, fill=ACCENT if accent else INK)

    def label(self, point, text, *, anchor="start", accent=False, index=None):
        """Place text by its baseline, with an optional subscript."""
        x, y = point
        length = 13 * 0.61 * len(text + (index or ""))
        left = x - length * {"start": 0, "middle": 0.5, "end": 1}[anchor]
        self._bounds += [(left, y - 10.4), (left + length, y + (5.6 if index else 3.3))]
        self._parts.append(("text", (x, y), text, anchor, ACCENT if accent else INK, index))

    def lead(self, part, end, text, *, accent=False, index=None):
        """A curved lead line from a part to its label, which reads away from the part."""
        middle = (part[0] + end[0]) / 2
        self._shape([("M", [part]), ("C", [(middle, part[1]), (middle, end[1]), end])], accent=accent, thin=True)
        side = 1 if end[0] >= part[0] else -1
        self.label((end[0] + 4 * side, end[1] + 4), text, anchor="start" if side > 0 else "end",
                   accent=accent, index=index)

    def arrow(self, start, end, *, thin=False, accent=False):
        length = dist(start, end)
        dx, dy = (end[0] - start[0]) / length, (end[1] - start[1]) / length
        x, y = end[0] - 8 * dx, end[1] - 8 * dy
        self.line(start, (x, y), thin=thin, accent=accent)
        self._shape([("M", [end]), ("L", [(x - 3 * dy, y + 3 * dx), (x + 3 * dy, y - 3 * dx)]), ("Z", ())],
                    accent=accent, thin=True, fill=ACCENT if accent else INK)

    def dimension(self, start, end, text, *, index=None, accent=False):
        """A dimension line with an arrow at each end and its letter in the gap."""
        x, y = (start[0] + end[0]) / 2, (start[1] + end[1]) / 2
        gap = 6 + 4 * len(text + (index or ""))
        length = dist(start, end)
        dx, dy = gap * (end[0] - start[0]) / length, gap * (end[1] - start[1]) / length
        self.arrow((x - dx, y - dy), start, thin=True, accent=accent)
        self.arrow((x + dx, y + dy), end, thin=True, accent=accent)
        self.label((x, y + 4), text, anchor="middle", accent=accent, index=index)

    def eye(self, point):
        x, y = point
        self._shape([("M", [(x - 13, y)]), ("Q", [(x, y - 15), (x + 13, y)]), ("Q", [(x, y + 15), (x - 13, y)]),
                     ("Z", ())], fill=PAPER)
        self._shape([("M", [(x - 4, y)]), ("Q", [(x - 4, y - 4), (x, y - 4)]), ("Q", [(x + 4, y - 4), (x + 4, y)]),
                     ("Q", [(x + 4, y + 4), (x, y + 4)]), ("Q", [(x - 4, y + 4), (x - 4, y)]), ("Z", ())], fill=INK)

    def _draw(self, left, top):
        def place(group):
            return " ".join(f"{x - left:.1f},{y - top:.1f}" for x, y in group)

        for part in self._parts:
            if part[0] == "path":
                yield f'<path d="{"".join(name + place(group) for name, group in part[1])}" {part[2]}/>'
            else:
                _, (x, y), text, anchor, ink, index = part
                content = escape(text)
                if index:
                    content += f'<tspan dy="3" font-size="10">{escape(index)}</tspan>'
                yield (f'<text x="{x - left:.1f}" y="{y - top:.1f}" font-family="{FONT}" font-size="13" '
                       f'fill="{ink}" text-anchor="{anchor}">{content}</text>')

    def write(self, name, *, folder="research", card=None):
        xs, ys = zip(*self._bounds)
        left, top = min(xs) - 1, min(ys) - 1
        width, height = max(xs) - left + 1, round(max(ys) - top + 1.5)
        if width > WIDTH:
            raise ValueError(f"{name} is {width:.0f} units wide, the canvas is {WIDTH}")
        directory = IMAGES / folder
        light = "\n".join(self._draw(left, top))

        def save(stem, body, w=WIDTH, h=height):
            (directory / f"{stem}.svg").write_text(
                f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" '
                f'width="{w}" height="{h}" role="img">\n{body}\n</svg>\n', encoding="utf-8")

        dark = light
        for ink, replacement in DARK.items():
            dark = dark.replace(f'="{ink}"', f'="{replacement}"')
        save(name, light)
        save(name + "-dark", dark)
        if card:
            unit = max(128, height // 2 + 16)
            w, h = 3 * unit, 2 * unit
            save(card, f'<rect width="{w}" height="{h}" fill="{PAPER}"/>\n'
                       f'<g transform="translate({(w - width) / 2:.1f} {(h - height) / 2:.1f})">\n{light}\n</g>', w, h)
        print(f"{name}: height {height}, width {width:.0f}")
