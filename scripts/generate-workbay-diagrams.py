#!/usr/bin/env python3
"""Draw how WorkBay records findings from code and interface reviews."""

from diagrams import Drawing


def task():
    drawing = Drawing(216)
    for top, bottom in [(8, 80), (96, 120), (136, 208)]:
        drawing.label(0, (top + bottom) // 2 + 4, "Session")
        drawing.path(f"M72 {top}H64V{bottom}H72", thin=True)

    for y, step in zip(range(28, 189, 40), ["Plan", "Work", "Review", "Gate", "Merge"]):
        drawing.mark(88, y)
        drawing.label(104, y + 4, step)
        if step != "Merge":
            drawing.line((88, y + 4), (88, y + 36), thin=True)

    drawing.path("M216 8H328V208H216Z", surface=True)
    drawing.label(272, 32, "Record", anchor="middle")
    drawing.label(272, 112, "Finding", anchor="middle", accent=True)
    drawing.arrow([(160, 108), (232, 108)], accent=True)
    drawing.arrow([(272, 120), (272, 148), (160, 148)], accent=True)
    drawing.write("workbay-task", folder="projects")


def screens():
    drawing = Drawing(144)
    drawing.label(0, 44, "UX map")
    drawing.arrow([(56, 40), (104, 40)])
    for y, label in [(16, "ASCII screens"), (40, "Flow diagrams"), (64, "Tables")]:
        drawing.label(112, y + 4, label)
    drawing.path("M224 8H232V72H224", thin=True)
    drawing.arrow([(232, 40), (280, 40), (280, 96)])
    drawing.label(328, 116, "Review by rule ID", anchor="end")
    drawing.arrow([(184, 112), (64, 112)], accent=True)
    drawing.label(124, 136, "Findings", anchor="middle", accent=True)
    drawing.label(0, 116, "Record")
    drawing.write("workbay-screens", folder="projects")


if __name__ == "__main__":
    task()
    screens()
