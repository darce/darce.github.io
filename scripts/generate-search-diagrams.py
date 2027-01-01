#!/usr/bin/env python3
"""Draw the two ways to search, a new reference and a map selection."""

from math import cos, radians, sin

from diagrams.isometric import Figure, at


def photo(f, depth, width, scene, *, accent=False):
    """An upright print with a mountain skyline and a sun."""
    def point(x, y):
        return at(depth, width + x, y)

    f.box(depth, width, 0, (2, 46, 38), accent=accent)
    f.face(point(4, 7), point(42, 7), point(42, 34), point(4, 34), thin=True, accent=accent)
    peak, sun, high = scene
    f.line(point(4, 12), point(peak, high), point(peak + 7, high - 8),
           point(peak + 13, high - 4), point(42, 13), thin=True, accent=accent)
    f.face(*(point(sun + 3.5 * cos(radians(a)), 26 + 3.5 * sin(radians(a)))
             for a in range(0, 360, 15)), thin=True, accent=accent)


RIDGE = (15, 34, 27)
SCENES = [(16, 33, 26), (23, 10, 27), (11, 28, 19), (19, 35, 23), RIDGE, (24, 12, 22)]


def start():
    f = Figure()
    f.box(120, 0, 0, (22, 76, 2))
    for start, end in ((7, 24), (29, 54), (59, 69)):
        f.line(at(131, start, 2), at(131, end, 2))
    photo(f, 120, 100, RIDGE)
    f.lead(at(142, 5, 2), (94, -95), "Words")
    f.lead(at(122, 120, 38), (239, -65), "Photograph")
    f.arrow(at(111, 36), at(52, 36), thin=True)
    f.arrow(at(111, 142), at(52, 142), thin=True)
    for i, scene in enumerate(SCENES[:4]):
        photo(f, 0, i * 60, scene, accent=i == 0)
    f.lead(at(0, 16), (40, 99), "Closest match", accent=True)
    f.write("search-start")


def similar():
    f = Figure()
    for i, scene in enumerate([SCENES[1], RIDGE, SCENES[2], SCENES[5]]):
        photo(f, 106, 60 * i, scene, accent=i == 1)
    f.lead(at(106, 0, 22), (73, -92), "Results")
    f.lead(at(108, 78, 38), (191, -83), "Find similar", accent=True)
    for i, scene in enumerate([RIDGE, SCENES[0], SCENES[3], SCENES[2]]):
        photo(f, 0, 54 + 60 * i, scene, accent=i == 0)
    f.arrow(at(96, 82), at(13, 76, 38), accent=True, thin=True)
    f.lead(at(0, 54, 14), (13, 43), "Query", accent=True)
    f.lead(at(0, 208), (145, 132), "Similar photos")
    f.write("search-similar")


def selection():
    f = Figure()
    # The slab sits behind the tray. Each pin stands on the grid.
    f.box(88, -40, -7, (108, 180, 7))
    for d in range(115, 196, 27):
        f.line(at(d, -40), at(d, 140), thin=True)
    for w in range(-10, 140, 30):
        f.line(at(88, w), at(196, w), thin=True)
    f.face(at(115, -10), at(169, -10), at(169, 110), at(115, 110), fill="none", accent=True)
    selected = [(150, 7), (149, 40), (151, 96), (123, 9), (124, 66), (122, 100)]
    others = [(177, -22), (177, 35), (148, 127), (122, -23), (96, 39), (96, 97)]
    for points, accent in ((others, False), (selected, True)):
        for d, w in points:
            f.line(at(d, w), at(d, w, 7), thin=True, accent=accent)
            f.mark(at(d, w, 7), accent=accent)
    f.lead(at(169, 72), (241, -76), "Selection", accent=True)

    f.box(-1, -9, -4, (24, 334, 4))
    f.box(19, -9, 0, (4, 334, 10))
    f.box(3, -9, 0, (16, 4, 10))
    for i, scene in enumerate(SCENES):
        photo(f, 9, i * 54, scene)
    f.box(3, 321, 0, (16, 4, 10))
    f.box(-1, -9, 0, (4, 334, 10))
    f.lead(at(-1, 105), (64, 99), "Tray")
    f.write("search-map")


if __name__ == "__main__":
    start()
    similar()
    selection()
