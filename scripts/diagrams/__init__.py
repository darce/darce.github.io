"""Transparent 336-wide drawings without frames, titles or rounded corners.

Start at x=0 or 1, leave at most 8 above and below, and use an 8-unit grid
where possible. Ink axes and guides (30%) weigh 1, shapes weigh 2. Use the
accent only for the subject. Surface fills are 10% ink or 18% accent. Marks
and arrowheads are 8 square. Dash only a previous position. Use short regular
13-unit sentence case labels without numbering or separators, 10 for indices.
Only cards have a background.
"""

from math import dist
from pathlib import Path
from xml.sax.saxutils import escape

IMAGES = Path(__file__).resolve().parents[2] / "public" / "images"
FONT = "ui-monospace, GeistMonoVariableVF, Helvetica, monospace"
INK, ACCENT = "#171920", "#d9253f"
DARK = {INK: "#e4e7ef", ACCENT: "#ff5270"}
WIDTH = 336


def _points(points):
    return " ".join(f"{x:.1f},{y:.1f}" for x, y in points)


class Drawing:
    """Compose once in light ink, then write both themes and optionally a card."""

    def __init__(self, height: int):
        self.height = height
        self._parts = []

    def label(self, x, y, text, *, anchor="start", accent=False, index=None):
        """Place text by its baseline, with an optional trailing subscript."""
        content = escape(text)
        if index is not None:
            content += f'<tspan dy="3" font-size="10">{escape(index)}</tspan>'
        self._parts.append(
            f'<text x="{x}" y="{y}" font-family="{FONT}" font-size="13" '
            f'fill="{ACCENT if accent else INK}" text-anchor="{anchor}">{content}</text>'
        )

    def mark(self, x, y, *, accent=False):
        self._parts.append(
            f'<rect x="{x - 4}" y="{y - 4}" width="8" height="8" fill="{ACCENT if accent else INK}"/>'
        )

    def _shape(self, geometry, *, accent=False, thin=False, guide=False, surface=False, before=False):
        if guide and accent:
            raise ValueError("Guides use ink")
        ink = ACCENT if accent else INK
        width = 1 if thin or guide else 2
        fill = 'fill="none"'
        if surface:
            opacity = "0.18" if accent else "0.1"
            fill = f'fill="{ink}" fill-opacity="{opacity}"'
        extra = ' stroke-opacity="0.3"' if guide else ""
        if before:
            extra += ' stroke-dasharray="5 4"'
        self._parts.append(f'<{geometry} {fill} stroke="{ink}" stroke-width="{width}"{extra}/>')

    def polygon(self, points, **style):
        self._shape(f'polygon points="{_points(points)}"', **style)

    def path(self, commands, **style):
        self._shape(f'path d="{commands}"', **style)

    def line(self, start, end, **style):
        self.path("M" + _points([start, end]), **style)

    def arrow(self, points, *, thin=False, accent=False):
        """Trim a straight or sampled curved shaft to its 8 by 8 head."""
        tip = points[-1]
        i = len(points) - 2
        while i >= 0 and dist(points[i], tip) < 8:
            i -= 1
        if i < 0:
            raise ValueError("Arrow is shorter than its head")
        length = dist(points[i], tip)
        dx, dy = ((a - b) / length for a, b in zip(tip, points[i]))
        x, y = tip[0] - 8 * dx, tip[1] - 8 * dy
        wings = [(x - 4 * dy, y + 4 * dx), (x + 4 * dy, y - 4 * dx)]
        self.path("M" + _points([*points[:i + 1], (x, y)]), thin=thin, accent=accent)
        self._parts.append(
            f'<polygon points="{_points([tip, *wings])}" fill="{ACCENT if accent else INK}"/>'
        )

    def write(self, name, *, folder="research", card=None):
        directory = IMAGES / folder
        directory.mkdir(parents=True, exist_ok=True)

        def save(stem, body, width=WIDTH, height=self.height):
            svg = (
                f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" '
                f'width="{width}" height="{height}" role="img">\n{body}\n</svg>\n'
            )
            (directory / f"{stem}.svg").write_text(svg, encoding="utf-8")

        light = "\n".join(self._parts)
        dark = light
        for ink, replacement in DARK.items():
            dark = dark.replace(f'="{ink}"', f'="{replacement}"')
        save(name, light)
        save(name + "-dark", dark)
        if card:
            unit = max(128, self.height // 2 + 16)
            w, h = 3 * unit, 2 * unit
            save(card, (
                f'<rect width="{w}" height="{h}" fill="#e7eaef"/>\n'
                f'<g transform="translate({(w - WIDTH) / 2} {(h - self.height) / 2})">\n{light}\n</g>'
            ), w, h)
