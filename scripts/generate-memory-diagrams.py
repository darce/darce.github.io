#!/usr/bin/env python3
"""Draw the project record, searches and packets in the two memory essays."""

from diagrams import Drawing


def record():
    drawing = Drawing(160)
    drawing.label(0, 16, "Session A writes")
    drawing.arrow([(104, 24), (104, 48)])
    drawing.label(0, 80, "Record")
    drawing.path("M80,56H328V96H80Z", thin=True)
    for x in range(104, 305, 40):
        drawing.line((x, 64), (x, 88), accent=x in (184, 264))
    for x in (184, 264):
        drawing.arrow([(x, 104), (x, 128)], accent=True)
        drawing.line((x, 136), (x, 152), accent=True)
    drawing.label(0, 148, "Session B reads")
    drawing.write("memory-record")


def search():
    drawing = Drawing(208)
    drawing.label(0, 16, "Why did keyboard focus vanish?", accent=True)
    drawing.arrow([(16, 24), (16, 48)])
    drawing.label(32, 40, "Model")
    drawing.label(0, 64, "[0.12, 0.36]", accent=True)
    drawing.arrow([(16, 72), (16, 104)], accent=True)
    drawing.mark(16, 112, accent=True)
    drawing.label(32, 116, "Question", accent=True)
    drawing.mark(40, 136)
    drawing.label(56, 140, "Shadow DOM tab trapping")
    drawing.mark(320, 200)
    drawing.label(304, 204, "Unrelated entry", anchor="end")
    drawing.write("memory-search")


def index():
    drawing = Drawing(184)
    drawing.label(160, 16, "Record", anchor="middle")
    drawing.path("M80,48V40H240V48", thin=True)
    drawing.line((160, 24), (160, 40), thin=True)
    drawing.label(80, 88, "By ID or phrase", anchor="middle")
    drawing.label(240, 88, "By meaning", anchor="middle")
    drawing.label(240, 104, "(optional)", anchor="middle")
    for x in (80, 240):
        drawing.arrow([(x, 48), (x, 72)], thin=True)
        drawing.path(f"M{x},112V136H160", thin=True)
    drawing.arrow([(160, 136), (160, 160)], accent=True)
    drawing.label(160, 176, "Context packet", anchor="middle", accent=True)
    drawing.write("memory-index")


def access():
    drawing = Drawing(160)
    drawing.label(0, 16, "My machine")
    drawing.line((144, 0), (144, 160), guide=True)
    drawing.label(0, 96, "Record")
    drawing.path("M64,48V136", thin=True)
    for y, destination in [(48, "Shared export"), (92, "Hosted model")]:
        drawing.arrow([(64, y), (184, y)], accent=True)
        drawing.label(192, y + 4, destination)
    drawing.path("M64,136H128 M128,128V144")
    drawing.label(192, 140, "Version control")
    drawing.write("memory-access")


def packet():
    drawing = Drawing(256)
    for row in range(16):
        y = 8 + row * 16
        drawing.line((0, y), (128, y))
        if row == 1 or 8 <= row <= 12:
            drawing.mark(144, y, accent=True)
    drawing.path("M160,1H168V32H160", thin=True)
    drawing.label(184, 20, "Context packet")
    drawing.path("M160,128H168V208H160", thin=True)
    drawing.label(184, 172, "Failed reviews", accent=True)
    drawing.write("memory-packet")


if __name__ == "__main__":
    record()
    search()
    index()
    access()
    packet()
