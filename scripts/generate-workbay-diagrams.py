#!/usr/bin/env python3
"""Draw the shared task record at the gate and in an interface review."""

from diagrams.isometric import ACCENT, Figure, at


def rectangle(f, d, w, h, depth, width, **style):
    f.face(at(d, w, h), at(d + depth, w, h), at(d + depth, w + width, h),
           at(d, w + width, h), thin=True, **style)


def record(f, d, w, *, rule=False):
    for h in range(0, 16, 3):
        f.box(d, w, h, (76, 64, 2), thin=True)
    f.box(d, w, 18, (76, 64, 2))
    for row, length in enumerate((30, 48, 39, 48, 29, 44)):
        y = d + 65 - row * 10
        f.line(at(y, w + 9, 20), at(y, w + 9 + length, 20), thin=row != 0)
    if rule:
        rectangle(f, d + 42, w + 2, 20, 6, 6, accent=True, fill=ACCENT)


def station(f, w):
    f.box(0, w, 0, (44, 68, 4))
    f.box(40, w, 4, (4, 68, 44))
    f.face(*(at(40, w + x, h) for x, h in ((4, 9), (64, 9), (64, 44), (4, 44))), thin=True)
    for h, length in ((36, 23), (29, 42), (22, 32)):
        f.line(at(40, w + 11, h), at(40, w + 11 + length, h), thin=True)
    for d in (18, 24, 30):
        f.line(at(d, w + 7, 4), at(d, w + 61, 4), thin=True)
    rectangle(f, 4, w + 24, 4, 8, 20)


def task():
    f = Figure()
    for i, label in enumerate(("Work", "Review", "Check")):
        w = 94 * i
        station(f, w)
        x, y = at(44, w + 30, 48)
        f.lead((x, y), (x + 26, y - 27), label)
    record(f, -111, 69)
    f.lead(at(-111, 95, 10), (23, 140), "Record")
    # A striped barrier spans the path in front of the last station.
    for w in (176, 264):
        f.box(-68, w - 4, 0, (16, 16, 4), accent=True)
        f.box(-64, w, 4, (8, 8, 43), accent=True)
    _, front, _ = f.box(-68, 176, 32, (4, 96, 11), accent=True)
    f.hatch(front, gap=3, accent=True)
    f.lead(at(-68, 272, 39), (216, 151), "Gate", accent=True)
    f.write("workbay-task", folder="projects")


def screens():
    f = Figure()
    for w in (0, 88, 176):
        f.box(0, w, 0, (84, 74, 2))
    # Character strokes outline the screen and its controls.
    for d in (10, 74):
        for w in range(9, 64, 6):
            f.line(at(d, w, 2), at(d, w + 4, 2), thin=True)
    for w in (8, 66):
        for d in range(13, 72, 6):
            f.line(at(d, w, 2), at(d + 4, w, 2), thin=True)
    for d, length in ((64, 24), (52, 40), (45, 34)):
        f.line(at(d, 16, 2), at(d, 16 + length, 2))
    rectangle(f, 21, 16, 2, 12, 28)
    rectangle(f, 24, 50, 2, 6, 6, accent=True, fill=ACCENT)
    for w in (98, 130):
        f.line(at(58, 125, 2), at(42, 125, 2), at(42, w + 11, 2), at(26, w + 11, 2), thin=True)
        rectangle(f, 11, w, 2, 15, 22)
    rectangle(f, 58, 110, 2, 15, 30)
    rectangle(f, 10, 185, 2, 64, 56)
    for d in range(26, 74, 16):
        f.line(at(d, 185, 2), at(d, 241, 2), thin=True)
    for w in (200, 225):
        f.line(at(10, w, 2), at(74, w, 2), thin=True)
    for w, name in ((37, "Screen"), (125, "Flow"), (213, "Table")):
        x, y = at(84, w, 2)
        f.lead((x, y), (x + 16, y - 26), name)
    record(f, -106, 138, rule=True)
    f.lead(at(-106, 180, 10), (99, 168), "Record")
    f.line(at(27, 53, 2), (44, 45), thin=True, accent=True)
    f.lead(at(-61, 143, 20), (44, 45), "Rule ID", accent=True)
    f.write("workbay-screens", folder="projects")


if __name__ == "__main__":
    task()
    screens()
