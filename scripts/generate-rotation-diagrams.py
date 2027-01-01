#!/usr/bin/env python3
"""Draw the rotations and perspective projection used in the cube essay."""

from math import cos, radians, sin

from diagrams.isometric import Figure, at

# Short arm along x, long arm along y.
LETTER = [(0, 0), (0.8, 0), (0.8, 0.36), (0.36, 0.36), (0.36, 1.32), (0, 1.32)]
D = 88  # from the eye to the screen


def polar(x, y, radius, degrees):
    angle = radians(degrees)
    return x + radius * cos(angle), y - radius * sin(angle)


def angle(f, x, y, radius, degrees):
    arc = [polar(x, y, radius, degrees * i / 24) for i in range(25)]
    f.line(*arc[:-5], thin=True)
    f.arrow(arc[-6], arc[-1], thin=True)
    tx, ty = polar(x, y, radius + 15, degrees / 2)
    f.label((tx, ty + 4), "θ", anchor="middle")


def directions():
    f = Figure()
    for x, y, up in [(0, 110, 1), (174, 0, -1)]:
        end = y - up * 110
        f.line((x + 128, y), (x, y), (x, end), thin=True)
        f.label((x + 134, y + 4), "x")
        f.label((x - 14, end + 4), "y")
        f.line((x, y), polar(x, y, 126, 35 * up), accent=True)
        angle(f, x, y, 60, 35 * up)
    f.write("rotation-directions")


def matrix():
    f = Figure()

    def rotate(x, y, degrees=50):
        a = radians(degrees)
        return 120 * (x * cos(a) - y * sin(a)), -120 * (x * sin(a) + y * cos(a))

    f.line((-142, 0), (164, 0), thin=True)
    f.line((0, 0), (0, -180), thin=True)
    f.label((172, 4), "x")
    f.label((-4, -186), "y")
    f.face(*(rotate(x, y, 0) for x, y in LETTER), dash="hidden")
    plate = [rotate(x, y) for x, y in LETTER]
    f.face(*plate, accent=True)
    # Split at the inside corner so both hatch regions are convex.
    joint = rotate(0, 0.36)
    f.hatch([*plate[:4], joint], accent=True)
    f.hatch([joint, *plate[3:]], accent=True)
    angle(f, 0, 0, 120, 50)
    f.write("rotation-matrix")


def turns():
    f = Figure()

    def turn(p):
        x, y, z = p
        return -y, x, z

    def tip(p):
        x, y, z = p
        return x, -z, y

    def pose(column, row, transform):
        def view(x, y, z=0):
            u, v = at(y, x, z)
            return u + 178 * column, v + 92 * row

        f.face(view(-39, -39), view(39, -39), view(39, 39), view(-39, 39), thin=True)
        for i in (-19.5, 0, 19.5):
            f.line(view(i, -39), view(i, 39), thin=True)
            f.line(view(-39, i), view(39, i), thin=True)

        def layer(thickness):
            points = [transform((32 * x, 32 * y, thickness)) for x, y in LETTER]
            return [view(x + 8, y - 18, z) for x, y, z in points]

        # The outer face points up, toward the viewer or to the right.
        # Draw the visible rims first, using their projected winding.
        back, front = layer(0), layer(4)
        for i, (a, b) in enumerate(zip(back, front)):
            c = back[i - 1]
            if (a[0] - c[0]) * (b[1] - a[1]) < (a[1] - c[1]) * (b[0] - a[0]):
                f.face(c, a, b, front[i - 1], accent=row == 2)
        f.face(*front, accent=row == 2)

    # The axes of both columns, in the gap between the first two plates.
    x, y = 74, 6
    for end, name, tx, ty in ((at(0, 24), "x", 4, 5), (at(24, 0), "y", 4, 3), (at(0, 0, 24), "z", -4, -5)):
        tip_x, tip_y = x + end[0], y + end[1]
        f.arrow((x, y), (tip_x, tip_y), thin=True)
        f.label((tip_x + tx, tip_y + ty), name)

    for column, (heading, first, second) in enumerate([
        ("Turn, then tip", turn, tip),
        ("Tip, then turn", tip, turn),
    ]):
        f.label((178 * column, -48), heading, anchor="middle")
        pose(column, 0, lambda p: p)
        pose(column, 1, first)
        pose(column, 2, lambda p: second(first(p)))
    f.write("rotation-turns")


def screen(figure, left, right, bottom, top):
    # A sheet of glass: the part behind it shows through faintly.
    figure.face(at(D, left, bottom), at(D, right, bottom), at(D, right, top), at(D, left, top), opacity=0.82)
    figure.face(at(D, right, bottom), at(D + 4, right, bottom), at(D + 4, right, top), at(D, right, top))
    figure.face(at(D, left, top), at(D, right, top), at(D + 4, right, top), at(D + 4, left, top))


def seen(depth, width, height):
    """The point on the screen, on the straight line from the eye."""
    return at(D, width * D / depth, height * D / depth)


def perspective():
    f = Figure()
    near, far, half, tall = 2 * D, 3 * D, D / 2, D
    f.line(at(0, 0), at(far, 0), thin=True, dash="axis")
    f.box(near, -half, 0, (D, 2 * half, tall))
    corner = at(far, -half)
    for end in (at(far, half), at(near, -half), at(far, -half, tall)):
        f.line(corner, end, thin=True, dash="hidden")
    rays = [(near, -half, tall), (near, half, tall), (near, half, 0), (far, half, tall)]
    for p in rays:
        f.line(seen(*p), at(*p), thin=True)
    screen(f, -74, 74, -22, 92)
    outline = [(-half, 0), (half, 0), (half, tall), (-half, tall)]
    front, back = ([seen(d, w, h) for w, h in outline] for d in (near, far))
    f.face(*back, fill="none", accent=True, thin=True)
    for a, b in zip(front, back):
        f.line(a, b, accent=True, thin=True)
    f.face(*front, fill="none", accent=True)
    for p in rays:
        f.line(at(0, 0), seen(*p), thin=True)
    f.eye(at(0, 0))
    x, y = at(D, -44, 92)
    f.lead((x, y), (x - 1, y - 26), "Screen")
    x, y = at(far, 0, tall)
    f.lead((x, y), (x + 16, y - 22), "Cube")
    x, y = front[1]
    f.lead((x, y), (x + 20, y + 62), "Image", accent=True)
    f.label((-14, 32), "Eye")
    f.write("rotation-perspective", card="rotation-perspective-card")


def projection():
    f = Figure()
    deep, w, h = 2.5 * D, 80, 70
    f.line(at(0, 0), at(deep, 0), thin=True, dash="axis")
    f.face(at(deep, 0), at(deep, w), at(deep, w, h), at(deep, 0, h))
    for p in ((w, h), (0, h), (w, 0)):
        f.line(seen(deep, *p), at(deep, *p), thin=True)
    screen(f, -30, 62, -26, 78)
    f.face(*(seen(deep, *p) for p in ((0, 0), (w, 0), (w, h), (0, h))), fill="none", accent=True)
    for p in ((w, h), (0, h), (w, 0)):
        f.line(at(0, 0), seen(deep, *p), thin=True)
    f.eye(at(0, 0))
    a, b = at(deep, w), seen(deep, w, 0)
    f.mark(a)
    f.mark(b, accent=True)
    f.label((a[0] + 9, a[1] + 3), "A")
    f.label((b[0] - 2, b[1] + 19), "B", accent=True)
    f.dimension(at(deep, 0, h + 14), at(deep, w, h + 14), "A", index="x")
    for p in (0, w):
        f.line(at(deep, p, h + 4), at(deep, p, h + 19), thin=True)
    for offset, end, start, text in ((94, D, 68, "d"), (124, deep, w + 12, "d − z")):
        f.line(at(0, 18), at(0, offset + 5), thin=True)
        f.line(at(end, start), at(end, offset + 5), thin=True)
        f.dimension(at(0, offset), at(end, offset), text)
    x, y = seen(deep, w / 2, h)
    f.lead((x, y), (x + 14, y - 20), "B", index="x", accent=True)
    x, y = at(D, -14, 78)
    f.lead((x, y), (x - 24, y - 22), "Screen")
    f.label((-14, -20), "Eye")
    f.write("rotation-projection")


if __name__ == "__main__":
    directions()
    matrix()
    turns()
    perspective()
    projection()
