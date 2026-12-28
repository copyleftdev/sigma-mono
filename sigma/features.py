"""Cell-preserving contextual forms for common programming operators."""

from .pen import join, clip, transform, rail, bar, stroke, dot


def operators(w):
    ops = {}
    h = w * 0.84

    def head(x, d):
        return stroke(h, (x - d * 242, 542), (x, 300), (x - d * 242, 58))

    for key in ("->", "<-", "<->", "-->", "<--", "=>", "<=>", "==>", "<=="):
        n = 600 * len(key)
        L = key.startswith("<")
        R = key.endswith(">")
        ys = [222, 378] if "=" in key else [300]
        inset = 125 if len(ys) == 2 else 20
        parts = [rail(131 + (inset if L else 0), n - 131 - (inset if R else 0), y, h * 0.91) for y in ys]
        if L:
            parts.append(head(126, -1))
        if R:
            parts.append(head(n - 126, 1))
        ops[key] = join(*parts)
    for key in ("==", "===", "!=", "!==", "/="):
        n = 600 * len(key)
        wide = len(key) > 2
        ys = [130, 300, 470] if wide else [202, 398]
        parts = [rail(174, n - 174, y, h * 0.95) for y in ys]
        if key[0] != "=":
            parts.append(stroke(h, (n / 2 - 142, 14), (n / 2 + 142, 586)))
        ops[key] = join(*parts)
    ops["<="] = join(stroke(h, (1011, 594), (173, 351), (1011, 108)), rail(157, 1036, -27, h * 0.9))
    ops[">="] = transform(ops["<="], sx=-1, dx=1200)
    ops[":="] = join(
        dot(405, 405, h * 0.79), dot(405, 195, h * 0.79), rail(623, 1054, 405, h), rail(623, 1054, 195, h)
    )
    ops["::"] = join(*(dot(x, y, 41 + w * 0.24) for x in (444, 756) for y in (142, 420)))
    ops["..."] = join(*(dot(x, 55, 46 + w * 0.23) for x in (356, 900, 1444)))
    ops["<<"] = join(head(197, -1), head(694, -1))
    ops[">>"] = transform(ops["<<"], sx=-1, dx=1200)
    ops["|>"] = join(bar(263, 7, 593, h), stroke(h, (417, 560), (961, 300), (417, 40)))
    ops["<|"] = transform(ops["|>"], sx=-1, dx=1200)
    for key in ("++", "--"):
        parts = [rail(x - 210, x + 210, 300, h) for x in (340, 860)]
        if key == "++":
            parts.extend(bar(x, 90, 510, h) for x in (340, 860))
        ops[key] = join(*parts)
    return ops


def contextual(w, italic, cmap):
    # Slice each joined shape at the cell after slanting, keeping the editor's
    # caret, selection and advance boundaries on the original character grid.
    lookup = []
    rules = []
    shapes = {}
    ops = operators(w)
    for idx, key in enumerate(sorted(ops, key=lambda s: -len(s))):
        p = ops[key]
        if italic:
            p = transform(p, skew=0.15838444, dx=-42)
        seq = []
        for j, c in enumerate(key):
            name = f"op{idx:02d}_{j}"
            src = cmap[ord(c)]
            shapes[name] = transform(clip(p, 600 * j - 17, -260, 600 * (j + 1) + 17, 950), dx=-600 * j)
            lookup.append(f"lookup L{name} {{ sub {src} by {name}; }} L{name};")
            seq.append(f"{src}' lookup L{name}")
        rules.append("sub " + " ".join(seq) + ";")
    fea = [
        "languagesystem DFLT dflt;",
        "languagesystem latn dflt;",
        *lookup,
        "feature calt {",
        *rules,
        "} calt;",
    ]
    for tag, orig, alt, title in [
        ("zero", "zero", "zero.slash", "Slashed zero"),
        ("ss01", "a", "a.alt", "Two-storey a" if italic else "Single-storey a"),
        ("ss02", "l", "l.alt", "Serifed lowercase L"),
        ("ss03", "i", "i.alt", "Simplified i"),
        ("ss04", "zero", "zero.empty", "Plain zero"),
    ]:
        naming = "" if tag == "zero" else f'featureNames {{ name "{title}"; }};'
        fea.append(f"feature {tag} {{ {naming} sub {orig} by {alt}; }} {tag};")
    return shapes, "\n".join(fea)
