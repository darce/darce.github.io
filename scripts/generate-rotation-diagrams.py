#!/usr/bin/env python3
"""Draw the rotations and perspective projection used in the cube essay."""

from math import cos, radians, sin

from diagrams import Drawing

# Short arm along x, long arm along y.
LETTER = [(0, 0), (0.8, 0), (0.8, 0.36), (0.36, 0.36), (0.36, 1.32), (0, 1.32)]


def polar(x, y, radius, degrees, up=1):
    angle = radians(degrees)
    return x + radius * cos(angle), y - up * radius * sin(angle)


def angle(drawing, x, y, radius, degrees, up=1):
    drawing.arrow([polar(x, y, radius, degrees * i / 24, up) for i in range(25)])
    tx, ty = polar(x, y, radius + 14, degrees / 2, up)
    drawing.label(round(tx), round(ty) + 4, "θ", anchor="middle")


def directions():
    drawing = Drawing(120)
    for x, y, up in [(16, 112, 1), (192, 8, -1)]:
        end = y - up * 104
        drawing.arrow([(x, y), (x + 128, y)], thin=True)
        drawing.arrow([(x, y), (x, end)], thin=True)
        drawing.label(x + 136, y + 4, "x")
        drawing.label(x - 16, end + 4, "y")
        drawing.arrow([(x, y), polar(x, y, 120, 35, up)], accent=True)
        angle(drawing, x, y, 56, 34, up)
    drawing.write("rotation-directions")


def matrix():
    drawing = Drawing(196)
    ox, oy = 152, 184
    scale = 120

    def rotate(degrees):
        c, s = cos(radians(degrees)), sin(radians(degrees))
        return [(ox + scale * (x * c - y * s), oy - scale * (x * s + y * c)) for x, y in LETTER]

    before = rotate(0)
    drawing.line((0, oy), (ox, oy), thin=True)
    drawing.arrow([before[1], (312, oy)], thin=True)
    drawing.arrow([before[-1], (ox, 4)], thin=True)
    drawing.label(320, oy + 4, "x")
    drawing.label(136, 12, "y")
    drawing.polygon(before, before=True)
    drawing.polygon(rotate(50), accent=True, surface=True)
    angle(drawing, ox, oy, 120, 49)
    drawing.write("rotation-matrix")


def turns():
    drawing = Drawing(264)

    def turn(points):
        return [(-y, x, z) for x, y, z in points]

    def tip(points):
        return [(x, -z, y) for x, y, z in points]

    start = [(x, y, 0) for x, y in LETTER]
    floor = [(-1.42, 0, 0), (1, 0, 0), (1, 1.42, 0), (-1.42, 1.42, 0)]
    for ox, heading, first, second in [
        (74, "Turn, then tip", turn, tip),
        (250, "Tip, then turn", tip, turn),
    ]:
        drawing.label(ox + 6, 16, heading, anchor="middle")
        middle = first(start)
        for row, pose in enumerate([start, middle, second(middle)]):
            oy = 64 + row * 96

            def view(points):
                return [(ox + 51 * (x + 0.42 * y), oy - 51 * (z + 0.42 * y)) for x, y, z in points]

            drawing.polygon(view(floor), guide=True)
            drawing.polygon(view(pose), surface=True, accent=row == 2)
    drawing.write("rotation-turns")


EYE, D, GROUND = 16, 88, 144
SCREEN = EYE + D


def side_view(height):
    drawing = Drawing(height)
    drawing.label(EYE, GROUND - 24, "eye", anchor="middle")
    drawing.path("M2,144 Q16,128 30,144 Q16,160 2,144 Z")
    drawing.mark(EYE, GROUND)
    drawing.label(SCREEN, 16, "screen", anchor="middle")
    drawing.line((SCREEN, 24), (SCREEN, GROUND), thin=True)
    return drawing


def perspective():
    drawing = side_view(184)
    near, far = EYE + 2 * D, EYE + 3 * D
    top = GROUND - D
    drawing.line((30, GROUND), (near, GROUND), guide=True)
    drawing.label((near + far) // 2, top - 16, "cube, from the side", anchor="middle")
    corners = [(near, top), (far, top), (far, GROUND), (near, GROUND)]
    drawing.polygon(corners)
    for x, y in corners:
        drawing.mark(x, y)
    drawing.line((SCREEN, GROUND), (SCREEN, GROUND - D / 2), accent=True)
    for factor in (2, 3):
        drawing.line((EYE, GROUND), (EYE + factor * D, top), thin=True)
        drawing.mark(SCREEN, GROUND - D / factor, accent=True)
    drawing.label(SCREEN - 12, 96, "near", anchor="end", accent=True)
    drawing.label(SCREEN + 12, 136, "far", accent=True)
    drawing.line((EYE, 160), (far, 160), thin=True)
    for i, label in enumerate(["0", "d", "2d", "3d"]):
        x = EYE + D * i
        drawing.line((x, 156), (x, 164), thin=True)
        drawing.label(x, 176, label, anchor="middle")
    drawing.label(292, 164, "depth")
    drawing.write("rotation-perspective", card="rotation-perspective-card")


def projection():
    drawing = side_view(200)
    end = EYE + 3 * D
    top = GROUND - 120
    crossing = GROUND - (GROUND - top) * D / (end - EYE)
    drawing.line((30, GROUND), (end, GROUND), thin=True)
    drawing.line((EYE, GROUND), (end, top), thin=True)
    drawing.line((end, GROUND), (end, top))
    drawing.mark(end, top)
    drawing.label(end + 12, top + 4, "A")
    drawing.line((SCREEN, GROUND), (SCREEN, crossing), accent=True)
    drawing.mark(SCREEN, crossing, accent=True)
    drawing.label(SCREEN - 12, crossing - 4, "B", anchor="end", accent=True)
    drawing.label(SCREEN + 8, 128, "B", index="x", accent=True)
    drawing.label(end + 8, 88, "A", index="x")
    for x, y, label in [(SCREEN, 160, "d"), (end, 188, "d − z")]:
        middle = (EYE + x) / 2
        gap = 4 * len(label) + 8
        drawing.path(f"M{EYE},{y-4}v8 M{EYE},{y}H{middle-gap} M{middle+gap},{y}H{x} M{x},{y-4}v8", thin=True)
        drawing.label(middle, y + 4, label, anchor="middle")
    drawing.write("rotation-projection")


if __name__ == "__main__":
    directions()
    matrix()
    perspective()
    projection()
    turns()
