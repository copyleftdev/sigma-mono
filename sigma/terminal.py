"""Terminal tiles. These stay upright and meet at the line box boundaries."""

import unicodedata
from .pen import join, transform, stroke, poly, rect, ring, clip, dot, bar, rail, CELL, TOP, BOTTOM, sk

MID = (TOP + BOTTOM) / 2


def tile(code, w):
    spec = unicodedata.name(chr(code)).removeprefix("BOX DRAWINGS ")
    thin = round(43 + 0.30 * w)
    heavy = 2 * thin
    if "ARC" in spec:
        x = 1 if "RIGHT" in spec else -1
        y = 1 if "UP" in spec else -1
        return stroke(
            thin,
            (300 + x * 300, MID),
            (300 + x * 232, MID),
            (300 + x * 92, MID, 300, MID + y * 92, 300, MID + y * 232),
            (300, MID + y * 620),
        )
    if "DIAGONAL" in spec:
        lines = []
        if "UPPER RIGHT" in spec or "CROSS" in spec:
            lines.append(stroke(thin, (-60, BOTTOM - 124), (660, TOP + 124)))
        if "UPPER LEFT" in spec or "CROSS" in spec:
            lines.append(stroke(thin, (-60, TOP + 124), (660, BOTTOM - 124)))
        return clip(join(*lines), 0, BOTTOM, CELL, TOP)
    if "DASH" in spec:
        n = {"DOUBLE": 2, "TRIPLE": 3, "QUADRUPLE": 4}[spec.split()[1]]
        size = thin if "LIGHT" in spec else heavy
        if "HORIZONTAL" in spec:
            unit = CELL / n
            return join(*(rail((i + 0.13) * unit, (i + 0.87) * unit, MID, size) for i in range(n)))
        unit = (TOP - BOTTOM) / n
        return join(
            *(bar(300, BOTTOM + (i + 0.13) * unit, BOTTOM + (i + 0.87) * unit, size) for i in range(n))
        )
    # Each entry is an arm of the junction, in counterclockwise order.
    names = {"RIGHT": [0], "UP": [1], "LEFT": [2], "DOWN": [3], "HORIZONTAL": [0, 2], "VERTICAL": [1, 3]}
    arms = [None] * 4
    for clause in spec.split(" AND "):
        words = clause.split()
        style = next((v for v in words if v not in names), spec.split()[0])
        for v in words:
            for arm in names.get(v, []):
                arms[arm] = style
    paths = []
    for i, style in enumerate(arms):
        if not style:
            continue
        size = heavy if style == "HEAVY" else thin
        sign = 1 if i < 2 else -1
        opp = arms[(i + 2) % 4]
        across = [arms[(i + 1) % 4], arms[(i - 1) % 4]]
        for side in [-1, 1] if style == "DOUBLE" else [0]:
            offset = side * thin
            start = 0
            if side and "DOUBLE" in across:
                neighbor = arms[(i + sign * side * (1 if i % 2 == 0 else -1)) % 4]
                start = thin / 2 if neighbor else (0 if opp else -thin * 1.5)
            elif any(across):
                if "DOUBLE" in across:
                    start = 0 if opp else thin * 0.5
                else:
                    start = -(heavy if "HEAVY" in across else thin) / 2
            if i % 2 == 0:
                paths.append(rail(*sorted((300 + sign * start, 300 + sign * 300)), MID + offset, size))
            else:
                paths.append(bar(300 + offset, *sorted((MID + sign * start, MID + sign * 620)), size))
    return join(*paths)


def terminal(w):
    g = {chr(c): tile(c, w) for c in range(0x2500, 0x2580)}
    g["▀"] = rect(0, MID, 600, TOP)
    for i in range(1, 9):
        g[chr(0x2580 + i)] = rect(0, BOTTOM, 600, BOTTOM + 155 * i)
        g[chr(0x2590 - i)] = rect(0, BOTTOM, 75 * i, TOP)
    g["▐"] = rect(300, BOTTOM, 600, TOP)
    g["▔"] = rect(0, TOP - 155, 600, TOP)
    g["▕"] = rect(525, BOTTOM, 600, TOP)
    for c, n in zip("░▒▓", (1, 2, 3)):
        g[c] = join(
            *(
                rect(x * 100, BOTTOM + y * 124, x * 100 + 100, BOTTOM + (y + 1) * 124)
                for x in range(6)
                for y in range(10)
                if (((x + y) % 2) * 2 + x % 2) < n
            )
        )
    quarters = [
        rect(0, MID, 300, TOP),
        rect(300, MID, 600, TOP),
        rect(0, BOTTOM, 300, MID),
        rect(300, BOTTOM, 600, MID),
    ]
    for idx, parts in enumerate(["2", "3", "0", "023", "03", "012", "013", "1", "12", "123"]):
        g[chr(0x2596 + idx)] = join(*(quarters[int(i)] for i in parts))
    # Unicode braille has an irregular dot order in the fourth row.
    dots = [
        dot(x, y, round(48 + w * 0.22))
        for x, y in [
            (156, 805),
            (156, 495),
            (156, 185),
            (444, 805),
            (444, 495),
            (444, 185),
            (156, -125),
            (444, -125),
        ]
    ]
    for i in range(256):
        g[chr(0x2800 + i)] = join(*(p for k, p in enumerate(dots) if (1 << k) & i)) if i else sk.Path()
    g["\ue0b0"] = poly((0, BOTTOM), (600, MID), (0, TOP))
    g["\ue0b1"] = clip(stroke(w * 0.84, (33, BOTTOM - 30), (530, MID), (33, TOP + 30)), 0, BOTTOM, 600, TOP)
    g["\ue0b2"] = transform(g["\ue0b0"], sx=-1, dx=600)
    g["\ue0b3"] = transform(g["\ue0b1"], sx=-1, dx=600)
    g["\ue0a0"] = join(
        ring(64, 455, 277, 668, 54),
        ring(64, 0, 277, 213, 54),
        ring(323, 455, 536, 668, 54),
        bar(170, 202, 466, 57),
        stroke(57, (429, 466), (429, 280, 387, 326, 170, 257)),
    )
    g["\ue0a1"] = join(
        bar(140, 30, 670, w),
        rail(140, 509, 30, w),
        bar(319, 234, 670, w * 0.73),
        bar(473, 234, 670, w * 0.73),
        stroke(w * 0.66, (313, 651), (480, 255)),
    )
    g["\ue0a2"] = join(
        stroke(w, (150, 315), (150, 498), (150, 704, 450, 704, 450, 498), (450, 315)), rect(64, 0, 536, 342)
    )
    return g
