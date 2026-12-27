#!/usr/bin/env python3
"""Show market depth at each price and the spread between the best offers."""

from diagrams.isometric import Figure, at


def levels():
    f = Figure()
    step, side = 34, 16
    f.line(at(0, side), at(8 * step + side, side), thin=True)
    for name, price, sizes in [
        ("Asks", 93125, [104, 168, 72, 120]),
        ("Bids", 93000, [88, 184, 120, 64]),
    ]:
        for i, size in enumerate(sizes):
            level = price - 25 * i
            depth = (level - 92925) // 25 * step
            height = size * 0.68
            f.box(depth, 0, 0, (side, side, height))
            x, y = at(depth + side / 2, side)
            f.lead((x, y), (x + 16, y + 13), f"{level:,}")
            if i == 1:
                x, y = at(depth, 0, height)
                f.lead((x, y), (x - 24, y - 18), name)

    f.line(at(3 * step + side, side), at(5 * step, side), accent=True)
    for depth in (3 * step, 5 * step):
        f.line(at(depth + side / 2, 82), at(depth + side / 2, 119), thin=True, accent=True)
    f.dimension(at(3 * step + side / 2, 113), at(5 * step + side / 2, 113), "50", accent=True)
    f.label(at(4 * step + side / 2, 147), "Spread", accent=True)
    f.write("order-book-levels", card="order-book-card")


if __name__ == "__main__":
    levels()
