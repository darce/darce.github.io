#!/usr/bin/env python3
"""Show market depth at each price and the spread between the best offers."""

from diagrams.isometric import Figure, at


def levels():
    f = Figure()
    step, side = 34, 16
    f.line(at(0, side), at(8 * step + side, side), thin=True)
    tops = {}
    for name, price, sizes in [
        ("Asks", 93125, [104, 168, 72, 120]),
        ("Bids", 93000, [88, 184, 120, 64]),
    ]:
        for i, size in enumerate(sizes):
            level = price - 25 * i
            depth = (level - 92925) // 25 * step
            height = size * 0.68
            f.box(depth, 0, 0, (side, side, height))
            tops[level] = depth + side / 2, height
            x, y = at(depth + side / 2, side)
            f.lead((x, y), (x + 16, y + 13), f"{level:,}")
            if i == 1:
                x, y = at(depth, 0, height)
                f.lead((x, y), (x - 24, y - 18), name)

    # The lines rise from the center of each best bar, where its price stands.
    best, top = [tops[93000], tops[93050]], 100
    for depth, height in best:
        f.line(at(depth, side / 2, height), at(depth, side / 2, top + 5), thin=True, accent=True)
    f.dimension(*(at(depth, side / 2, top) for depth, _ in best), "50", accent=True)
    x, y = at(sum(depth for depth, _ in best) / 2, side / 2, top)
    f.label((x, y - 24), "Spread", anchor="middle", accent=True)
    f.write("order-book-levels", card="order-book-card")


if __name__ == "__main__":
    levels()
