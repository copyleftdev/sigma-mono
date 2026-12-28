"""Small outline vocabulary. Design coordinates are in thousandths of an em."""

import math
import pathops as sk
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.cu2quPen import Cu2QuPen

CELL = 600
TOP = 960
BOTTOM = -280
CAP = 700
XH = 522
ASC = 740
DESC = -210


def transform(p, sx=1, sy=1, dx=0, dy=0, skew=0):
    result = p.transform(sx, 0, skew, sy, dx, dy)
    if sx * sy < 0:
        result.reverse()
    return result


def join(*paths):
    p = sk.Path()
    for part in paths:
        p.addPath(part)
    p.simplify(clockwise=False, keep_starting_points=False)
    return p


def path(*segments, closed=False):
    p = sk.Path()
    p.moveTo(*segments[0])
    for v in segments[1:]:
        {2: p.lineTo, 4: p.quadTo, 6: p.cubicTo}[len(v)](*v)
    if closed:
        p.close()
    return p


def poly(*points):
    p = path(*points, closed=True)
    if p.clockwise:
        p.reverse()
    return p


def rect(left, b, r, t):
    return poly((left, b), (r, b), (r, t), (left, t))


def stroke(w, *segments, closed=False, round_join=False):
    p = path(*segments, closed=closed)
    join_style = sk.LineJoin.ROUND_JOIN if round_join else sk.LineJoin.MITER_JOIN
    p.stroke(w, sk.LineCap.BUTT_CAP, join_style, 3)
    p.convertConicsToQuads(0.4)
    # A stroke can fold over itself at tight bends. Resolve it before layering.
    p.simplify(clockwise=False, keep_starting_points=False)
    return p


def oval(left, b, r, t, k=0.56, flat=0):
    x, y = (left + r) / 2, (t + b) / 2
    a, d = (r - x) * k, (t - y - flat) * k
    u, v = y + flat, y - flat
    return path(
        (x, b),
        (x + a, b, r, v - d, r, v),
        (r, u),
        (r, u + d, x + a, t, x, t),
        (x - a, t, left, u + d, left, u),
        (left, v),
        (left, v - d, x - a, b, x, b),
        closed=True,
    )


def ring(left, b, r, t, w, h=None, k=0.56, flat=0):
    h = h if h is not None else w * 0.92
    p = oval(left, b, r, t, k, flat)
    q = oval(left + w, b + h, r - w, t - h, k - 0.008, flat)
    q.reverse()
    p.addPath(q)
    return p


def clip(p, left, b, r, t):
    return sk.op(p, rect(left, b, r, t), sk.PathOp.INTERSECTION, clockwise=False)


def dot(x, y, r):
    return oval(x - r, y - r, x + r, y + r, 0.59)


def bar(x, b, t, w):
    return rect(x - w / 2, b, x + w / 2, t)


def rail(left, r, y, w):
    return rect(left, y - w / 2, r, y + w / 2)


def glyph(p, italic=False):
    if italic:
        # Pivot at mid x-height so the diagonal sidebearings balance in text.
        p = transform(p, skew=math.tan(math.radians(9)), dx=-42)
    p.simplify(clockwise=True, keep_starting_points=False)
    pen = TTGlyphPen(None, outputImpliedClosingLine=False)
    p.draw(Cu2QuPen(pen, max_err=0.55))
    return pen.glyph()
