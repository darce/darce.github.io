#!/usr/bin/env python3
"""Draw the audit and the planned trial in The Cost of Remembering."""

from diagrams import Drawing


def tokens():
    drawing = Drawing(240)
    # A two-unit stroke around a two-unit square fills it to the centre.
    # This leaves four units of space between squares on the eight-unit grid.
    def square(x, y, accent=False):
        drawing.path(f"M{x+1},{y+1}h2v2h-2Z", accent=accent)

    square(0, 8, accent=True)
    drawing.label(12, 14, "Average packet")
    drawing.label(0, 32, "Median task")
    for row in range(25):
        for column in range(40):
            square(column * 8, 40 + row * 8)
    drawing.write("econ-tokens")


def groups():
    drawing = Drawing(104)
    drawing.label(0, 16, "Sessions")
    drawing.label(160, 16, "Packet")
    drawing.label(240, 16, "Token count")
    drawing.line((0, 24), (328, 24), guide=True)
    for y, group, packet in [(56, "Interactive", True), (96, "Background", False)]:
        drawing.label(0, y, group)
        for x, present in [(160, packet), (240, not packet)]:
            drawing.label(x, y, "Yes" if present else "Missing", accent=not present)
    drawing.write("econ-groups")


def trial():
    drawing = Drawing(208)
    for y, step, left, right in [
        (16, "Chance", "Cold run", "Cold run"),
        (72, "Content", "Relevant text", "Unrelated text"),
        (128, "Main comparison", "Relevant text", "Cold run"),
    ]:
        main = step == "Main comparison"
        drawing.label(0, y, step, accent=main)
        for x, label in [(56, left), (168, "and"), (280, right)]:
            drawing.label(x, y + 24, label, anchor="middle", accent=main)
    drawing.label(0, 200, "Report on tokens and quality")
    drawing.write("econ-trial")


if __name__ == "__main__":
    tokens()
    groups()
    trial()
