#!/usr/bin/env python3
"""Draw a search, a follow-up query and a map selection."""

from diagrams import Drawing


def photo(drawing, x, y, *, width=32, accent=False):
    height = width * 3 // 4
    drawing.path(f"M{x} {y}h{width}v{height}h-{width}Z", surface=True, accent=accent)


def start():
    drawing = Drawing(104)
    drawing.label(0, 16, "Words")
    photo(drawing, 1, 56)
    drawing.label(0, 96, "Photograph")
    drawing.path("M48 12H88V68H40", thin=True)
    drawing.label(128, 32, "Search", anchor="middle")
    drawing.arrow([(88, 40), (168, 40)])
    for i, width in enumerate([32, 28, 24, 20]):
        photo(drawing, 200 + 40 * i - width // 2, 40 - width * 3 // 8, width=width, accent=i == 0)
    drawing.label(260, 80, "Closest first", anchor="middle")
    drawing.write("search-start")


def similar():
    drawing = Drawing(136)
    drawing.label(0, 24, "Text results")
    for i in range(4):
        photo(drawing, 176 + 40 * i, 8, accent=i == 1)
        photo(drawing, 176 + 40 * i, 88)
    drawing.arrow([(232, 40), (232, 56), (16, 56), (16, 80)], accent=True)
    photo(drawing, 1, 88, accent=True)
    drawing.label(104, 92, "Find similar", anchor="middle")
    drawing.arrow([(48, 104), (168, 104)])
    drawing.label(0, 128, "New query")
    drawing.write("search-similar")


def selection():
    drawing = Drawing(160)
    # Group nearby photographs, leaving empty space between clusters.
    groups = [
        [(4, 24), (16, 16), (32, 8), (48, 8), (32, 24), (48, 24), (16, 32), (4, 48), (24, 48), (16, 64), (32, 64), (64, 16)],
        [(88, 16), (104, 8), (120, 16), (136, 8), (104, 24), (136, 24), (152, 16),
         (120, 32), (152, 32), (136, 40), (160, 48), (144, 56), (112, 48), (120, 64)],
        [(4, 88), (16, 80), (16, 96), (32, 104), (4, 112), (16, 120), (32, 120),
         (48, 112), (48, 128), (64, 120), (80, 112), (80, 128), (96, 128)],
        [(128, 80), (144, 72), (160, 80), (144, 88), (120, 96), (136, 104),
         (152, 104), (104, 112), (120, 112), (144, 120), (160, 120), (112, 128), (128, 128)],
    ]
    for group in groups:
        for point in group:
            drawing.mark(*point)
    drawing.path("M40 40H104V96H40Z", accent=True)
    for i, point in enumerate([(56, 56), (72, 64), (88, 56), (56, 72), (72, 80), (88, 72)]):
        drawing.mark(*point, accent=True)
        photo(drawing, 216 + i % 3 * 40, 40 + i // 3 * 32, accent=True)
    drawing.arrow([(176, 68), (208, 68)])
    drawing.label(0, 152, "Map")
    drawing.label(272, 152, "Matched photos", anchor="middle")
    drawing.write("search-map")


if __name__ == "__main__":
    start()
    similar()
    selection()
