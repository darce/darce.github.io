#!/usr/bin/env python3
"""Example sizes at descending price levels, using the essay's best prices."""

from diagrams import Drawing


def levels():
    drawing = Drawing(216)
    for side, y, price, sizes in [
        ("Asks", 12, 93125, [104, 168, 72, 120]),
        ("Bids", 132, 93000, [88, 184, 120, 64]),
    ]:
        drawing.label(0, y + 4, side)
        for i, size in enumerate(sizes):
            center = y + 24 * i
            drawing.label(104, center + 4, f"{price - 25 * i:,}", anchor="end")
            drawing.polygon([
                (120, center - 7), (120 + size, center - 7),
                (120 + size, center + 7), (120, center + 7),
            ], surface=True)
    drawing.path("M248,84 H256 V132 H248", accent=True)
    drawing.label(264, 112, "Spread 50", accent=True)
    drawing.write("order-book-levels", card="order-book-card")


if __name__ == "__main__":
    levels()
