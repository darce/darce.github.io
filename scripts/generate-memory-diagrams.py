#!/usr/bin/env python3
"""Isometric plates for the project record, search and context packets."""

from diagrams.isometric import ACCENT, Figure, at

SHEET = (39, 56, 2)
STEP = 6.5


def sheets(f, d, w, h, count, *, accent=False):
    for i in range(count):
        f.box(d, w, h + i * STEP, SHEET, accent=accent)


def terminal(f, d, w):
    f.box(d, w, 0, (7, 56, 53))
    f.face(*(at(d, w + x, z) for x, z in ((5, 6), (51, 6), (51, 48), (5, 48))), thin=True)
    f.line(at(d, w + 11, 41), at(d, w + 16, 37), at(d, w + 11, 33))
    f.line(at(d, w + 20, 33), at(d, w + 27, 33))


def record():
    f = Figure()
    terminal(f, 0, 0)
    sheets(f, 57, 89, 0, 8)
    sheets(f, 29, 44, 65, 2)
    terminal(f, 137, 184)
    sheets(f, 94, 141, 18, 2, accent=True)
    f.arrow((65, -21), (108, -21))
    f.arrow((210, -46), (253, -46), accent=True)
    f.lead(at(4, 45), (60, 66), "Session A")
    f.lead(at(57, 132), (181, 75), "Record")
    f.lead(at(141, 197, 53), (267, -89), "Session B")
    f.write("memory-record")


def map_slab(f, d, w, h, size):
    f.box(d, w, h - 6, (size, size, 6))
    for i in range(1, 10):
        k = size * i / 10
        f.line(at(d + k, w, h), at(d + k, w + size, h), thin=True)
        f.line(at(d, w + k, h), at(d + size, w + k, h), thin=True)


def pin(f, d, w, h, length, *, accent=False):
    head = at(d, w, h + length)
    f.line(at(d, w, h), head, accent=accent)
    f.mark(head, accent=accent)
    return head


def search():
    f = Figure()
    size = 168
    map_slab(f, 0, 0, 0, size)
    # Both coordinates start at the left corner. Short ticks locate the
    # projections without fitting dimension arrows into a 0.12-unit span.
    d, w = size * 0.12, size * 0.36
    f.line(at(d, -9), at(d, w), at(-9, w), thin=True, accent=True, dash="hidden")
    f.label(at(d, -14), "0.12", anchor="end", accent=True)
    f.label(at(-16, w, -9), "0.36", anchor="end", accent=True)
    far = pin(f, 154, 150, 0, 36)
    near = pin(f, 51, 62, 0, 67)
    question = pin(f, d, w, 0, 36, accent=True)
    f.lead(near, (105, -126), "Shadow DOM tab trapping")
    f.lead(far, (245, -103), "Unrelated entry")
    f.lead(question, (40, -54), "Question", accent=True)
    f.write("memory-search")


def index():
    f = Figure()
    # The drawer and the map sit between the same record and packet.
    for d, w in ((121, 0), (0, 121)):
        f.line(at(20, 28), at(d + 20, w + 28), at(141, 149), thin=True)
    sheets(f, 0, 0, 0, 7)
    f.box(116, -4, 0, (55, 64, 23))
    for i in reversed(range(5)):
        d = 123 + i * 10
        w = 2 + i * 10
        f.face(at(d, 0, 23), at(d, 56, 23), at(d, 56, 44), at(d, w + 12, 44),
               at(d, w + 12, 50), at(d, w, 50), at(d, w, 44), at(d, 0, 44))
    f.box(112, 16, 8, (4, 24, 7))
    map_slab(f, -14, 115, 6, 70)
    for d, w in ((41, 171), (-5, 140), (7, 141)):
        pin(f, d, w, 6, 19)
    sheets(f, 121, 121, 0, 2, accent=True)
    f.lead(at(0, 18), (35, 44), "Record")
    f.lead(at(163, 48, 46), (199, -108), "ID or phrase")
    f.lead(at(26, 185), (204, 111), "Meaning")
    f.label((208, 132), "(optional)")
    f.lead(at(156, 177, 0), (277, 54), "Packet", accent=True)
    f.write("memory-index")


def access():
    f = Figure()
    # Open case, with the record visible above the front and side walls.
    f.box(0, 0, 0, (118, 118, 5))
    f.box(0, 0, 5, (118, 5, 70))
    f.box(113, 5, 5, (5, 113, 70))
    sheets(f, 37, 31, 6, 10)
    f.box(0, 5, 5, (5, 108, 48))
    f.box(0, 113, 5, (118, 5, 48))
    for low, high in ((12, 29), (34, 47)):
        slot = [at(0, w, h) for w, h in ((24, low), (94, low), (94, high), (24, high))]
        f.face(*slot)
        if low == 34:
            f.hatch(slot)
    f.face(*(at(d, 118, h) for d, h in ((28, 12), (84, 12), (84, 29), (28, 29))))
    sheets(f, -39, 31, 16, 2, accent=True)
    sheets(f, 37, 118, 16, 2, accent=True)
    f.lead(at(58, 0, 75), (121, -141), "My machine")
    x, y = at(0, 24, 41)
    f.line((x, y), (x, y - 75), thin=True)
    f.label((-8, y - 97), "Version")
    f.label((-8, y - 81), "control")
    f.lead(at(-39, 49, 16), (14, 84), "Shared export", accent=True)
    f.lead(at(40, 160, 16), (182, 84), "Hosted model", accent=True)
    f.write("memory-access")


def packet():
    f = Figure()
    depth, width, thickness = (2 * n for n in SHEET)
    step = 2 * STEP
    for i in range(16):
        row, height = 15 - i, i * step
        out = 34 if row < 2 else 0
        f.box(-out, 0, height, (depth, width, thickness))
        if row == 1 or 8 <= row <= 12:
            f.face(*(at(-out, w, h) for w, h in ((94, height), (114, height), (114, height + 4), (94, height + 4))),
                   accent=True, fill=ACCENT)
    x = at(depth, width)[0] + 14
    for first, last, text, accent in ((0, 1, "Context packet", False), (8, 12, "Failed reviews", True)):
        top, bottom = at(depth, width, (15 - first) * step + 4)[1], at(depth, width, (15 - last) * step)[1]
        f.line((x, top), (x + 6, top), (x + 6, bottom), (x, bottom), thin=True, accent=accent)
        f.label((x + 12, (top + bottom) / 2 + 4), text, accent=accent)
    f.write("memory-packet")


if __name__ == "__main__":
    record()
    search()
    index()
    access()
    packet()
