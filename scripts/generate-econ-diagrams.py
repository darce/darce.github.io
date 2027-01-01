#!/usr/bin/env python3
"""Isometric plates for the audit and the planned trial."""

from diagrams.isometric import ACCENT, Figure, at

SHEET = (39, 56, 2)


def tokens():
    """One tile for each average packet, 1,000 tiles for the median task."""
    f = Figure()
    unit, deep, wide, thick = 5.9, 25, 40, 3
    size = unit * deep, unit * wide
    f.box(0, 0, -thick, (*size, thick))
    for i in range(1, deep):
        f.line(at(i * unit, 0), at(i * unit, size[1]), thin=True)
    for i in range(1, wide):
        f.line(at(0, i * unit), at(size[0], i * unit), thin=True)
    d, w = 0, 29 * unit
    f.face(at(d, w), at(d + unit, w), at(d + unit, w + unit), at(d, w + unit), fill=ACCENT, accent=True)
    x, y = at(d + unit / 2, w + unit / 2)
    f.lead((x, y), (x - 28, y + 44), "Average packet", accent=True)
    x, y = at(size[0], 12 * unit)
    f.lead((x, y), (x + 20, y - 26), "Median task")
    f.write("econ-tokens")


def groups():
    f = Figure()
    for offset, name in ((0, "Interactive"), (99, "Background")):
        d = w = offset
        f.box(d, w, 0, (110, 76, 5))
        f.box(d + 107, w, 5, (3, 76, 7))
        f.box(d, w, 5, (107, 3, 7))
        f.box(d + 53, w + 3, 5, (3, 70, 2))
        if offset == 0:
            for z in (5, 11.5):
                f.box(d + 62, w + 10, z, SHEET)
            missing = 9
        else:
            # A counter with four raised wheels.
            f.box(d + 9, w + 10, 5, (39, 56, 7))
            for i in range(4):
                f.box(d + 19, w + 15 + 12 * i, 12, (19, 10, 4))
            missing = 62
        f.face(*(at(d + missing + x, w + y, 5) for x, y in ((0, 10), (39, 10), (39, 66), (0, 66))),
               accent=True, dash="hidden")
        f.box(d, w + 73, 5, (110, 3, 3))
        f.box(d, w, 5, (3, 73, 3))
        f.lead(at(d + 110, w + 44, 12), (at(offset, offset)[0] + 104, -85), name)
    f.lead(at(77, 10, 13.5), (58, -61), "Packet")
    f.lead(at(108, 146, 12), (201, 64), "Token count")
    f.write("econ-groups")


def trial():
    f = Figure()
    for row, name in enumerate(("Chance", "Content", "Main comparison")):
        main = row == 2
        h = -row * 92
        for column in range(2):
            d = w = column * 58
            f.box(d, w, h, (43, 60, 15), accent=main)
            f.line(at(d, w + 7, h + 8), at(d, w + 24, h + 8), thin=True, accent=main)
            if row == 1 or (main and column == 0):
                top, _, _ = f.box(d + 2, w + 2, h + 20, SHEET, accent=main)
                if column:
                    f.hatch(top)
        f.lead(at(101, 118, h + 7), (210, -h), name, accent=main)
    f.write("econ-trial")


if __name__ == "__main__":
    tokens()
    groups()
    trial()
