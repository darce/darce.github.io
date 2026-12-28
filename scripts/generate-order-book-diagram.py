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

    # Short extension lines from the ends of the gap stay clear of the prices.
    ends = 3 * step + side, 5 * step
    f.line(*(at(depth, side) for depth in ends), accent=True)
    for depth in ends:
        f.line(at(depth, side + 3), at(depth, side + 15), thin=True, accent=True)
    f.dimension(*(at(depth, side + 12) for depth in ends), "50", accent=True)
    x, y = at(sum(ends) / 2 - 4, side)
    f.lead((x, y), (x + 5, y - 128), "Spread", accent=True)
    f.write("order-book-levels", card="order-book-card")


if __name__ == "__main__":
    levels()
