"""Family 1, the frontage: the ground-floor band from the sidewalk to the floor line (the part of a building a driver
sees most), its sign hardware, awnings and lamps. Kit frame (kit.py): x to the right along the wall seen from the
street, y up, z out; the wall face is z = 0.

A BAY module fills one bay of the ground floor: origin on the face at the bay's left end at the floor (sidewalk)
line, x 0..W, y 0..H. It draws what is in its opening (extras `opening`: [x0, y0, x1, y1] at nominal size; the
engine cuts that hole in its wall and keeps drawing the wall round it) and what stands proud of the face. It stretches
by the rule in kit.stretch: extras sx = [left, right] fixed margins, sy = [bottom, top]; the band between stretches,
within W / H ranges. A module with its door on the left is mirrored for a door on the right (x -> W - x, reversed
winding). Nominal bay 3.2 x 3.7 (Buildings.js bayW 3.2, pre-war floor 3.7); the glazing head sits 0.6 under the bay
top (the engine's 0.8 fh within 0.15 m over 3.0 to 4.5 m floors).

Builders take the level ('near', 'mid' or 'far') and return (Parts or None, extras). Far is None where the engine's
shader facade already draws the shopfront at that distance. Near is mid's shapes chamfered and rounder (kit.Parts)
plus what makes a frontage read as built from 3 m: glazing beads, mullion caps, stall-riser panels, thresholds, kick
plates, hinges, levers, closers, a lock box, drip caps, brackets and bolts, tie-rod turnbuckles (the helpers below).
Mid keeps nothing thinner than 3 cm (louvres are a 'Grille' card there).
"""
from kit import Parts, bars, pane, reveal, arc, rail
import dims as D

W0, H0 = 3.2, 3.7
HEAD = H0 - 0.6                     # glazing head (opening top) at nominal height
SY = [2.3, 0.6]                     # y <= 2.3 fixed (doors, stall risers), the top 0.6 moves, the transom stretches
FR = 'PaintedMetal'                 # shopfront framing
AL = 'Aluminium'


def ex(kind, replaces, near, W=W0, H=H0, sx=None, sy=SY, Wr=None, Hr=(3.0, 4.5), opening=None, **kw):
    e = dict(kind=kind, replaces=replaces, nearTris=near, W=W, H=H)
    if sx:
        e.update(sx=list(sx), Wr=list(Wr or (sum(sx) + 0.6, 6.0)))
    if sy:
        e.update(sy=list(sy), Hr=list(Hr))
    if opening:
        e['opening'] = [round(v, 3) for v in opening]
    e.update(kw)
    return e


def bolts(P, pts, z, r=0.009, mat='DarkMetal'):
    """Hex bolt heads facing +z at z (near only)."""
    for x, y in pts:
        P.tube((x, y, z), (x, y, z + 0.01), r, mat, 6, caps=(False, True))
    return P


def bead(P, x0, y0, x1, y1, z, w=0.018, d=0.015, mat=AL):
    """Glazing beads round a pane at z (near): the four small mouldings that hold the glass."""
    return P.frame(x0, y0, x1, y1, w, z, z + d, mat)


def hinges(P, x, y0, h, z, n=3, mat='DarkMetal'):
    """Butt hinges' knuckles up a door's hinge edge."""
    for k in range(n):
        y = y0 + 0.22 + (h - 0.55) * k / max(1, n - 1)
        P.tube((x, y, z), (x, y + 0.1, z), 0.011, mat, 6)
        P.tube((x, y - 0.006, z), (x, y + 0.106, z), 0.004, mat, 4)
    return P


def lever(P, x, y, z, s=-1, mat='DarkMetal'):
    """A lever handle on a plate at (x, y) on a door face at z; the lever points s (-1 toward -x)."""
    P.box((x - 0.025, y - 0.1, z), (x + 0.025, y + 0.1, z + 0.008), mat)
    P.tube((x, y, z + 0.008), (x, y, z + 0.06), 0.012, mat, 8)
    P.sweep([(x, y, z + 0.055), (x + s * 0.03, y, z + 0.065), (x + s * 0.13, y - 0.01, z + 0.065)], 0.01, mat, 6)
    P.box((x - 0.012, y - 0.085, z + 0.008), (x + 0.012, y - 0.055, z + 0.012), mat)          # the key cylinder
    return P


def pull(P, x, y0, y1, z, r=0.016, mat=AL):
    """A pull bar on two standoffs."""
    P.tube((x, y0, z + 0.07), (x, y1, z + 0.07), r, mat, 8)
    for y in (y0 + 0.06, y1 - 0.06):
        P.tube((x, y, z), (x, y, z + 0.07), r * 0.8, mat, 8)
    return P


def closer(P, x0, x1, y, z, mat='PaintedMetal'):
    """An overhead door closer on the push face at the head, its arm to the frame."""
    P.box((x0, y - 0.07, z), (x0 + 0.3, y, z + 0.06), mat)
    P.box((x0 + 0.28, y - 0.03, z + 0.06), (x1, y - 0.015, z + 0.075), 'DarkMetal')
    return P


def threshold(P, x0, x1, z0, z1, y=0.0):
    """An aluminium saddle with bevelled edges across a doorway, from z0 (in) to z1 (out)."""
    return P.ext_x([(z0, y), (z1, y), (z1 - 0.015, y + 0.018), (z0 + 0.015, y + 0.018)], x0, x1, AL)


def drip(P, x0, x1, y, z0, z1, mat=FR):
    """A drip cap over a bar from the face z0 out to z1: a sloped top, a lip under."""
    return P.ext_x([(z0, y), (z1, y - 0.015), (z1, y + 0.01), (z0, y + 0.04)], x0, x1, mat)


def shop_window(P, x0, x1, y0=D.STALL, head=HEAD, z=-0.15, lights=None):
    """A display window: a stall riser under it, glass to the transom bar, transom lights over it, framing. Near:
    the riser's plinth and raised panels, a sloped sill, glazing beads, mullion caps, the transom's bars and drip."""
    zr = z + 0.05
    P.box((x0, 0, z - 0.05), (x1, y0 - 0.05, zr), 'Stone')                       # stall riser
    P.box((x0 - 0.01, y0 - 0.05, z - 0.08), (x1 + 0.01, y0, zr + 0.04), FR)      # its cap / bottom rail
    pane(P, x0, y0, x1, D.TRANSOM_BAR, z)
    pane(P, x0, D.TRANSOM_BAR + 0.08, x1, head, z)
    n = lights or max(1, round((x1 - x0) / 1.4))
    for i in range(1, n):                                                        # mullions
        x = x0 + (x1 - x0) * i / n
        P.box((x - 0.025, y0, z - 0.03), (x + 0.025, D.TRANSOM_BAR, z + 0.085), AL)
        if P.near:
            P.box((x - 0.033, y0, z + 0.085), (x + 0.033, D.TRANSOM_BAR, z + 0.1), AL)   # snap-on cap
    for i in range(1, n + 1):
        x = x0 + (x1 - x0) * i / (n + 1) if n > 1 else (x0 + x1) / 2
        if n > 1:
            P.box((x - 0.02, D.TRANSOM_BAR, z - 0.02), (x + 0.02, head, z + 0.06), AL)
    P.box((x0, D.TRANSOM_BAR, z - 0.03), (x1, D.TRANSOM_BAR + 0.08, z + 0.1), FR)  # transom bar
    if P.near:
        P.box((x0, 0, zr), (x1, 0.12, zr + 0.025), 'Stone')                        # plinth
        for i in range(n):                                                         # a raised field per light
            a, b = x0 + (x1 - x0) * i / n + 0.08, x0 + (x1 - x0) * (i + 1) / n - 0.08
            P.box((a, 0.18, zr), (b, y0 - 0.12, zr + 0.012), 'Stone', bev=0.006)
            P.frame(a - 0.03, 0.15, b + 0.03, y0 - 0.09, 0.03, zr, zr + 0.02, 'Stone')
        P.ext_x([(z - 0.02, y0), (zr + 0.08, y0 - 0.02), (zr + 0.08, y0 - 0.005), (z - 0.02, y0 + 0.025)], x0 - 0.01, x1 + 0.01, FR)  # sill
        for i in range(n):                                                         # beads round each light
            a, b = x0 + (x1 - x0) * i / n + (0.025 if i else 0), x0 + (x1 - x0) * (i + 1) / n - (0.025 if i < n - 1 else 0)
            bead(P, a, y0 + 0.025, b, D.TRANSOM_BAR, z + 0.001)
        k = max(2, round((x1 - x0) / 0.32))                                        # transom lights in small panes
        for i in range(1, k):
            x = x0 + (x1 - x0) * i / k
            P.box((x - 0.012, D.TRANSOM_BAR + 0.08, z - 0.01), (x + 0.012, head, z + 0.025), FR)
        drip(P, x0 - 0.01, x1 + 0.01, D.TRANSOM_BAR + 0.08, z + 0.1, z + 0.14)
    return P


def piers(P, W, head=HEAD, mat=FR):
    """The shopfront's surround on the bay's two 0.3 m piers: a cladding plate 3.5 cm proud (mid too); near, a plinth,
    two raised panels, a capital block on a bed moulding with a rosette."""
    for xa, xb in ((0.0, 0.3), (W - 0.3, W)):
        P.box((xa + 0.02, 0, 0), (xb - 0.02, head, 0.035), mat, skip=('z-', 'y-'))
        if not P.near:
            continue
        P.box((xa + 0.01, 0, 0), (xb - 0.01, 0.3, 0.06), mat, skip=('z-', 'y-'))
        for ya, yb in ((0.42, 1.6), (1.75, head - 0.4)):
            P.frame(xa + 0.065, ya, xb - 0.065, yb, 0.025, 0.035, 0.05, mat)
        P.box((xa, head - 0.25, 0), (xb, head, 0.075), mat, skip=('z-',))
        P.ext_x([(0, head - 0.31), (0.035, head - 0.31), (0.075, head - 0.25), (0, head - 0.25)], xa + 0.02, xb - 0.02, mat)
        P.tube(((xa + xb) / 2, head - 0.125, 0.075), ((xa + xb) / 2, head - 0.125, 0.09), 0.05, mat, 8, caps=(False, True))
    return P


def door(P, x0, y0, z, w=D.DOOR_W, h=D.DOOR_H, mat='Timber', glass=0.7, handle=True, hinge='l', kick=None):
    """A door leaf in its frame, facing +z at depth z: stiles and rails round a glass light (glass: its share). Near:
    glazing beads, a raised panel under the glass (or two in a solid leaf), a kick plate, hinges on the hinge side
    ('l' or 'r'), a lever on the other (handle) or none."""
    P.box((x0 - 0.06, y0, z - 0.06), (x0, y0 + h + 0.06, z + 0.04), FR)          # frame: jambs and head
    P.box((x0 + w, y0, z - 0.06), (x0 + w + 0.06, y0 + h + 0.06, z + 0.04), FR)
    P.box((x0, y0 + h, z - 0.06), (x0 + w, y0 + h + 0.06, z + 0.04), FR)
    if glass:
        g0, g1 = y0 + h * (1 - glass) * 0.75, y0 + h - 0.12
        P.frame(x0, y0, x0 + w, y0 + h, 0.12, z - 0.02, z + 0.02, mat)
        P.box((x0 + 0.12, y0 + 0.12, z - 0.02), (x0 + w - 0.12, g0, z + 0.02), mat)  # kick panel
        pane(P, x0 + 0.12, g0, x0 + w - 0.12, g1, z - 0.005)
        if P.near:
            bead(P, x0 + 0.12, g0, x0 + w - 0.12, g1, z + 0.0, mat=mat)
            if g0 - y0 > 0.45:
                P.box((x0 + 0.19, y0 + 0.19, z + 0.02), (x0 + w - 0.19, g0 - 0.07, z + 0.032), mat, bev=0.008)
    else:
        P.box((x0, y0, z - 0.02), (x0 + w, y0 + h, z + 0.02), mat)
        if P.near and mat == 'Timber':
            for a, b in ((0.18, h * 0.42), (h * 0.5, h - 0.18)):
                P.box((x0 + 0.16, y0 + a, z + 0.02), (x0 + w - 0.16, y0 + b, z + 0.032), mat, bev=0.008)
    if P.near:
        hx = x0 + (0.004 if hinge == 'l' else w - 0.004)
        hinges(P, hx, y0, h, z + 0.025)
        if kick or (kick is None and glass):
            P.box((x0 + 0.02, y0 + 0.01, z + 0.02), (x0 + w - 0.02, y0 + 0.26, z + 0.024), kick or AL)
        if handle:
            lever(P, x0 + (w - 0.08 if hinge == 'l' else 0.08), y0 + 1.05, z + 0.02, -1 if hinge == 'l' else 1)
    elif handle:
        P.box((x0 + w - 0.12, y0 + 0.95, z + 0.02), (x0 + w - 0.09, y0 + 1.25, z + 0.07), 'DarkMetal')
    return P


# ------------------------------------------------------------------ bays
def shop_bay_door(lod):
    """Shop bay with a recessed door: a 1.2 m deep entry lobby on the left (door at its back, a splayed glass return),
    a display window on the right. Stands in for one bay of detailWall row 0 (FACADE.STOREFRONT unit)."""
    L = 0.3 + 1.25
    e = ex('bay', 'detailWall row 0 STOREFRONT unit (one bay)', 3500, sx=(L + 0.05, 0.3), Wr=(2.6, 4.8),
           opening=(0.3, 0, W0 - 0.3, HEAD), mirror=True)
    if lod == 'far':
        return None, e
    P = Parts(lod)
    x0, x1, d = 0.3, W0 - 0.3, 1.2
    reveal(P, x0, 0, x1, HEAD, 0.3, 'Stone', sill=False)
    # lobby: floor, soffit under the transom, left jamb return, the door and sidelight at the back
    P.face([(x0, 0.01, 0), (L, 0.01, 0), (L, 0.01, -d), (x0, 0.01, -d)], 'Stone', (0, 1, 0))
    P.face([(x0, D.TRANSOM_BAR, -0.3), (L, D.TRANSOM_BAR, -0.3), (L, D.TRANSOM_BAR, -d), (x0, D.TRANSOM_BAR, -d)], FR, (0, -1, 0))
    P.face([(x0, 0, -0.3), (x0, D.TRANSOM_BAR, -0.3), (x0, D.TRANSOM_BAR, -d), (x0, 0, -d)], 'Stone', (1, 0, 0))
    door(P, x0 + 0.12, 0.02, -d, w=D.DOOR_W, hinge='l')
    pane(P, x0 + 0.12 + D.DOOR_W + 0.06, 0.02, L, D.TRANSOM_BAR, -d - 0.02)
    if P.near:
        threshold(P, x0 + 0.06, x0 + 0.18 + D.DOOR_W, -d - 0.05, -d + 0.12, 0.0)
        threshold(P, x0, x1, -0.02, 0.06, 0.0)                                              # the step at the face
        P.box((x0 + 0.005, 1.25, -0.75), (x0 + 0.035, 1.45, -0.62), AL)                       # a bell push on the return
        P.tube((x0 + 0.035, 1.38, -0.685), (x0 + 0.045, 1.38, -0.685), 0.012, 'DarkMetal', 8)
        y = D.TRANSOM_BAR
        P.lathe([(0.0, y - 0.005), (0.11, y - 0.005), (0.1, y - 0.03)], AL, 12, c=(x0 + 0.62, -0.75), caps=(False, False))  # lobby down-light
        P.lathe([(0.1, y - 0.03), (0.0, y - 0.031)], 'Emissive', 12, c=(x0 + 0.62, -0.75), caps=(False, False))
    # the splayed return: glass from the window's corner back to the door line
    P.plate([(L, D.STALL, -0.15), (L - 0.12, D.STALL, -d), (L - 0.12, D.TRANSOM_BAR, -d), (L, D.TRANSOM_BAR, -0.15)],
            'Glass', (-1, 0, 0.1))
    P.loft([[(L - 0.03, 0, -0.15), (L + 0.03, 0, -0.15), (L - 0.09, 0, -d), (L - 0.15, 0, -d)],
            [(L - 0.03, D.STALL, -0.15), (L + 0.03, D.STALL, -0.15), (L - 0.09, D.STALL, -d), (L - 0.15, D.STALL, -d)]], 'Stone')
    P.box((L - 0.03, D.STALL, -0.2), (L + 0.03, D.TRANSOM_BAR, -0.1), AL)                    # corner post
    shop_window(P, L, x1)
    pane(P, x0, D.TRANSOM_BAR + 0.08, L, HEAD, -0.15)                                        # transom over the lobby
    P.box((x0, D.TRANSOM_BAR, -0.18), (L, D.TRANSOM_BAR + 0.08, -0.05), FR)
    P.box((x0, HEAD - 0.08, -0.2), (x1, HEAD, -0.05), FR)                                     # head
    piers(P, W0)
    return P, e


def display_bay(lod):
    """A full-width display window: stall riser, mullions every ~1.4 m, transom bar and lights."""
    e = ex('bay', 'detailWall row 0 STOREFRONT unit (one bay)', 3000, sx=(0.3, 0.3), Wr=(1.8, 6.0),
           opening=(0.3, 0, W0 - 0.3, HEAD), note='mullions stretch with the glass; past 4.5 m use two')
    if lod == 'far':
        return None, e
    P = Parts(lod)
    reveal(P, 0.3, 0, W0 - 0.3, HEAD, 0.3, 'Stone', sill=False)
    shop_window(P, 0.3, W0 - 0.3, lights=2)
    P.frame(0.3, 0, W0 - 0.3, HEAD, 0.06, -0.2, -0.05, FR, bars=(False, True, True, True))
    P.box((0.3, 0, 0), (W0 - 0.3, 0.02, -0.3), 'Stone', skip=('z-',))                      # threshold
    if P.near:
        P.box((0.3, HEAD - 0.2, -0.05), (W0 - 0.3, HEAD - 0.06, -0.03), FR)                 # a blind box under the head
        for x in (0.45, W0 - 0.45):
            P.box((x - 0.02, 0.06, -0.05), (x + 0.02, 0.1, -0.03), 'DarkMetal')            # weep vents
    piers(P, W0)
    return P, e


def double_door_canopy(lod):
    """A pair of glass doors with sidelights and a transom, under a flat metal canopy (massing's entrance)."""
    W, cw = 3.6, 3.0
    e = ex('bay', 'massing() entrance glass and canopy box', 6000, W=W, sx=(0.3, 0.3), Wr=(3.0, 6.0),
           opening=(0.3, 0, W - 0.3, HEAD), canopy=dict(out=1.5, y=HEAD + 0.12))
    P = Parts(lod)
    if lod == 'far':
        P.box((W / 2 - cw / 2, HEAD + 0.12, 0), (W / 2 + cw / 2, HEAD + 0.4, 1.5), 'PaintedMetal')
        return P, e
    reveal(P, 0.3, 0, W - 0.3, HEAD, 0.25, 'Stone', sill=False)
    c, z = W / 2, -0.2
    for s in (-1, 1):                                                                         # the two leaves
        door(P, c + (0 if s > 0 else -D.DOOR_W - 0.01), 0.02, z, mat=AL, glass=0.92, handle=False, hinge='r' if s > 0 else 'l')
        if P.near:
            pull(P, c + s * 0.08, 0.85, 1.65, z + 0.02)
        else:
            P.tube((c + s * 0.08, 0.9, z + 0.08), (c + s * 0.08, 1.6, z + 0.08), 0.015, 'Aluminium', 6)  # pull bars
    if P.near:
        threshold(P, 0.3, W - 0.3, z - 0.05, 0.02)
    for xa, xb in ((0.3, c - D.DOOR_W - 0.07), (c + D.DOOR_W + 0.07, W - 0.3)):                # sidelights
        pane(P, xa, 0.05, xb, D.TRANSOM_BAR, z)
        P.frame(xa, 0, xb, D.TRANSOM_BAR, 0.05, z - 0.03, z + 0.05, AL)
    pane(P, 0.3, D.TRANSOM_BAR + 0.08, W - 0.3, HEAD, z)
    P.box((0.3, D.TRANSOM_BAR, z - 0.03), (W - 0.3, D.TRANSOM_BAR + 0.08, z + 0.08), AL)
    # canopy: a 0.28 slab on two hangers back to the wall, a fascia lip, two down-lights
    canopy(P, c - cw / 2, c + cw / 2, HEAD + 0.12, 1.5)
    return P, e


def canopy(P, xa, xb, y0, out, h=0.28):
    """A flat metal canopy from the wall out to `out` at underside y0, a fascia lip, two tie rods back up to the wall,
    down-lights. Near: the fascia moulded, soffit panel joints, rods with clevises, turnbuckles and wall plates."""
    P.box((xa, y0, 0), (xb, y0 + h, out), 'PaintedMetal')
    P.box((xa, y0 + h, out - 0.08), (xb, y0 + h + 0.08, out), 'PaintedMetal')
    lights = [xa + (xb - xa) * f for f in ((0.27, 0.73) if xb - xa > 2 else (0.5,))]
    for s in (-1, 1):
        x = (xa + xb) / 2 + s * ((xb - xa) / 2 - 0.2)
        a, b = (x, y0 + h, out - 0.2), (x, y0 + h + 1.22, 0.02)
        if P.near:
            P.tube(a, b, 0.012, 'DarkMetal')
            m = (a[0], (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
            P.tube((m[0], m[1] - 0.06, m[2] + 0.055), (m[0], m[1] + 0.06, m[2] - 0.055), 0.022, 'DarkMetal', 8)   # turnbuckle
            P.box((x - 0.02, y0 + h, out - 0.25), (x + 0.02, y0 + h + 0.06, out - 0.15), 'DarkMetal')            # clevis
            P.box((x - 0.08, y0 + h + 1.1, 0), (x + 0.08, y0 + h + 1.34, 0.02), 'DarkMetal')                  # wall plate
            bolts(P, [(x - 0.05, y0 + h + 1.14), (x + 0.05, y0 + h + 1.14), (x - 0.05, y0 + h + 1.3), (x + 0.05, y0 + h + 1.3)], 0.02)
        else:
            P.tube(a, b, 0.02, 'DarkMetal')
    for x in lights:
        if P.near:
            P.lathe([(0.0, y0 - 0.002), (0.075, y0 - 0.002), (0.08, y0 + 0.0)], AL, 12, c=(x, out * 0.45), caps=(False, False))
            P.lathe([(0.06, y0 - 0.006), (0.0, y0 - 0.007)], 'Emissive', 12, c=(x, out * 0.45), caps=(False, False))
        else:
            P.box((x - 0.08, y0 - 0.01, out * 0.45 - 0.08), (x + 0.08, y0, out * 0.45 + 0.08), 'Emissive')
    if P.near:
        P.ext_x([(out, y0 - 0.02), (out + 0.03, y0 - 0.02), (out + 0.03, y0 + h + 0.1), (out - 0.01, y0 + h + 0.1)], xa - 0.01, xb + 0.01, 'PaintedMetal')
        for k in range(1, 4):
            zz = out * k / 4
            P.box((xa + 0.02, y0 - 0.006, zz - 0.006), (xb - 0.02, y0, zz + 0.006), 'PaintedMetal')
        P.box((xa, y0 + h, 0), (xb, y0 + h + 0.03, 0.06), 'DarkMetal')                                  # the flashing
    return P


def single_door_canopy(lod):
    """An office or flats entrance too narrow for double-door-canopy: one glass door (hinged on the left; mirror for
    the right) with a sidelight that stretches and a transom, under a flat metal canopy on two tie rods."""
    W, cw = 2.2, 2.0
    e = ex('bay', 'massing() entrance glass and canopy box (bays under 3 m)', 4000, W=W, sx=(1.32, 0.3), Wr=(1.7, 3.0),
           opening=(0.3, 0, W - 0.3, HEAD), canopy=dict(out=1.2, y=HEAD + 0.12), mirror=True)
    P = Parts(lod)
    if lod == 'far':
        P.box((W / 2 - cw / 2, HEAD + 0.12, 0), (W / 2 + cw / 2, HEAD + 0.4, 1.2), 'PaintedMetal')
        return P, e
    z = -0.2
    reveal(P, 0.3, 0, W - 0.3, HEAD, 0.25, 'Stone', sill=False)
    door(P, 0.36, 0.02, z, mat=AL, glass=0.92, handle=False, hinge='l')
    if P.near:
        pull(P, 0.36 + D.DOOR_W - 0.08, 0.85, 1.65, z + 0.02)
        threshold(P, 0.3, W - 0.3, z - 0.05, 0.02)
        closer(P, 0.45, 0.85, D.DOOR_H - 0.0, z + 0.02, mat=AL)
    else:
        P.tube((0.36 + D.DOOR_W - 0.08, 0.9, z + 0.08), (0.36 + D.DOOR_W - 0.08, 1.6, z + 0.08), 0.015, AL, 6)
    xa = 0.36 + D.DOOR_W + 0.07                                                               # the sidelight
    pane(P, xa, 0.05, W - 0.3, D.TRANSOM_BAR, z)
    P.frame(xa, 0, W - 0.3, D.TRANSOM_BAR, 0.05, z - 0.03, z + 0.05, AL)
    pane(P, 0.3, D.TRANSOM_BAR + 0.08, W - 0.3, HEAD, z)
    P.box((0.3, D.TRANSOM_BAR, z - 0.03), (W - 0.3, D.TRANSOM_BAR + 0.08, z + 0.08), AL)
    if P.near:
        bead(P, xa + 0.05, 0.05, W - 0.35, D.TRANSOM_BAR - 0.05, z)
        bead(P, 0.3, D.TRANSOM_BAR + 0.08, W - 0.3, HEAD, z)
    canopy(P, W / 2 - cw / 2, W / 2 + cw / 2, HEAD + 0.12, 1.2)
    return P, e


def lobby_entrance(lod):
    """An office lobby: a 4.8 m glass front set 0.6 m back between stone jambs, a revolving door drum in the middle,
    swing doors either side, a deep stone surround and a lit soffit."""
    W, H = 4.8, 4.5
    e = ex('bay', 'massing() entrance (office: 2.6 m glass, canopy box)', 8000, W=W, H=H, sx=(1.4, 1.4), sy=(2.3, 0.4),
           Wr=(4.0, 7.0), Hr=(3.6, 6.0), opening=(0.4, 0, W - 0.4, H - 0.4))
    P = Parts(lod)
    if lod == 'far':
        P.box((0.1, 0, 0), (0.4, H, 0.15), 'Stone')
        P.box((W - 0.4, 0, 0), (W - 0.1, H, 0.15), 'Stone')
        P.box((0.1, H - 0.4, 0), (W - 0.1, H, 0.15), 'Stone')
        return P, e
    d = 0.6
    reveal(P, 0.4, 0, W - 0.4, H - 0.4, d, 'Stone', sill=False)
    P.face([(0.4, H - 0.4, -0.01), (W - 0.4, H - 0.4, -0.01), (W - 0.4, H - 0.4, -d), (0.4, H - 0.4, -d)], 'Stone', (0, -1, 0))
    P.face([(0.4, 0.01, 0), (W - 0.4, 0.01, 0), (W - 0.4, 0.01, -d), (0.4, 0.01, -d)], 'Stone', (0, 1, 0))
    # the stone surround: a raised frame 0.15 proud with a deeper head
    P.box((0.1, 0, 0), (0.4, H, 0.15), 'Stone')
    P.box((W - 0.4, 0, 0), (W - 0.1, H, 0.15), 'Stone')
    P.box((0.1, H - 0.4, 0), (W - 0.1, H, 0.18), 'Stone')
    # glass wall: full height, mullions every 0.95
    c, z = W / 2, -d
    pane(P, 0.4, 0, W - 0.4, H - 0.4, z)
    n = 4
    for i in range(1, n):
        x = 0.4 + (W - 0.8) * i / n
        if abs(x - c) > 0.9:
            P.box((x - 0.03, 0, z), (x + 0.03, H - 0.4, z + 0.12), AL)
    P.box((0.4, 2.6, z), (W - 0.4, 2.68, z + 0.1), AL)
    # revolving door: drum of 2.0 diameter half outside the glass, canopy disc over it
    r = 1.0
    P.lathe([(r, 0.0), (r, 2.4)], 'Glass', 12, c=(c, z), caps=(False, False))
    P.lathe([(r + 0.05, 2.4), (r + 0.05, 2.6), (0.0, 2.6)], AL, 12, c=(c, z), caps=(True, False))
    P.box((c - 0.02, 0, z - r), (c + 0.02, 2.4, z + r), AL)
    P.box((c - r, 0, z - 0.02), (c + r, 2.4, z + 0.02), AL)
    for s in (-1, 1):                                                                          # swing doors beside it
        door(P, c + s * 1.6 - D.DOOR_W / 2, 0.01, z + 0.01, mat=AL, glass=0.92, handle=False)
    P.box((0.6, H - 0.45, -d), (W - 0.6, H - 0.4, -0.1), 'Emissive')                              # soffit light strip
    return P, e


def stoop_door(lod):
    """A residential door raised 0.9 m: five risers out to 1.6 m, cheek walls, railings, a door with a transom
    light and a small hood (flats' entrance; massing's res doorway)."""
    W = 2.4
    e = ex('bay', "massing() entrance (res: 1.8 m glass)", 3500, W=W, sx=(0.3, 0.3), Wr=(2.0, 3.2), sy=None,
           opening=(0.6, 0.9, 1.8, 0.9 + D.DOOR_H + 0.4), steps=dict(rise=0.9, out=1.6, risers=5))
    P = Parts(lod)
    if lod == 'far':
        P.box((0.4, 0, 0), (2.0, 0.9, 1.6), 'Concrete')
        return P, e
    y0, n, run = 0.9, 5, 1.6 / 5
    for k in range(n):                                                     # treads, each 0.18 up and 0.32 in
        if P.near:                                                         # a riser, then a tread with a nosing
            ya, yb, za = y0 * k / n, y0 * (k + 1) / n, 1.6 - (k + 1) * run
            P.box((0.45, ya, za), (1.95, yb - 0.04, za + 0.02), 'Concrete', skip=('y-', 'x-', 'x+'), bev=0)
            P.box((0.45, yb - 0.04, za - 0.03), (1.95, yb, 1.6 - k * run), 'Concrete', skip=('x-', 'x+'), bev=0.008)
        else:
            P.box((0.45, 0, 1.6 - (k + 1) * run), (1.95, y0 * (k + 1) / n, 1.6 - k * run), 'Concrete',
                  skip=('y-', 'z-', 'x-', 'x+'))
    P.box((0.45, y0 - 0.03, 0), (1.95, y0, 0.32), 'Concrete', skip=('y-',))
    for xa, xb in ((0.3, 0.45), (1.95, 2.1)):                              # cheek walls
        P.loft([[(xa, 0, 1.65), (xb, 0, 1.65), (xb, 0, 0), (xa, 0, 0)],
                [(xa, y0 + 0.15, 1.65), (xb, y0 + 0.15, 1.65), (xb, y0 + 0.15, 0), (xa, y0 + 0.15, 0)]], 'Concrete')
        x = (xa + xb) / 2
        if P.near:                                                         # a cap stone, a newel with a ball
            P.box((xa - 0.03, y0 + 0.15, 0.0), (xb + 0.03, y0 + 0.22, 1.68), 'Stone')
            P.box((x - 0.035, y0 + 0.22, 1.52), (x + 0.035, y0 + 1.15, 1.59), 'DarkMetal')
            P.lathe([(0.0, y0 + 1.15), (0.03, y0 + 1.16), (0.04, y0 + 1.2), (0.03, y0 + 1.24), (0.0, y0 + 1.26)], 'DarkMetal', 8, c=(x, 1.555))
            rail(P, [(x, y0 + 0.22, 1.5), (x, y0 + 0.22, 0.05)], 0.85, 'DarkMetal', post_every=0.8, balusters=0.12)
        else:
            rail(P, [(x, y0 + 0.15, 1.6), (x, y0 + 0.15, 0.05)], 0.85, 'DarkMetal', post_every=0.8, balusters=0.12)
    reveal(P, 0.6, y0, 1.8, y0 + D.DOOR_H + 0.4, 0.2, 'Stone', sill=False)
    door(P, 0.725, y0, -0.2, glass=0.4, hinge='l')
    pane(P, 0.6, y0 + D.DOOR_H + 0.06, 1.8, y0 + D.DOOR_H + 0.4, -0.2)
    P.box((0.45, y0 + D.DOOR_H + 0.45, 0), (1.95, y0 + D.DOOR_H + 0.6, 0.45), 'Stone')       # hood
    if P.near:
        top = y0 + D.DOOR_H + 0.45
        P.ext_x([(0, top + 0.15), (0.45, top + 0.15), (0.5, top + 0.18), (0.5, top + 0.22), (0.42, top + 0.26), (0, top + 0.26)], 0.4, 2.0, 'Stone')
        for x in (0.55, 1.85):                                             # scrolled brackets (a corbel's profile)
            P.ext_z([(x - 0.045, top), (x + 0.045, top), (x + 0.045, top - 0.38), (x - 0.045, top - 0.3)], 0, 0.06, 'Stone')
            P.loft([[(x - 0.04, top, 0.06), (x + 0.04, top, 0.06), (x + 0.04, top - 0.12, 0.06), (x - 0.04, top - 0.12, 0.06)],
                    [(x - 0.04, top, 0.42), (x + 0.04, top, 0.42), (x + 0.04, top - 0.05, 0.42), (x - 0.04, top - 0.05, 0.42)]], 'Stone')
        k = 4                                                               # the transom's bars, a lamp, the door's letter plate
        for i in range(1, k):
            x = 0.6 + 1.2 * i / k
            P.box((x - 0.012, y0 + D.DOOR_H + 0.06, -0.21), (x + 0.012, y0 + D.DOOR_H + 0.4, -0.18), 'Timber')
        P.box((0.725 + 0.3, y0 + 0.8, -0.18), (0.725 + 0.65, y0 + 0.85, -0.17), AL)
        P.box((2.15, y0 + 1.75, 0), (2.27, y0 + 1.95, 0.03), 'DarkMetal')
        P.lathe([(0.0, y0 + 2.0), (0.06, y0 + 1.98), (0.07, y0 + 1.94), (0.05, y0 + 1.7), (0.0, y0 + 1.66)], 'Emissive', 8, c=(2.21, 0.1))
        P.box((2.18, y0 + 1.83, 0.03), (2.24, y0 + 1.87, 0.06), 'DarkMetal')
    else:
        for x in (0.55, 1.85):
            P.box((x - 0.04, y0 + D.DOOR_H + 0.25, 0), (x + 0.04, y0 + D.DOOR_H + 0.45, 0.4), 'Stone')  # its brackets
    return P, e


def garage_door(lod):
    """A sectional garage door 3.0 x 2.75 in a steel-angle frame, a header, two bollards."""
    W = 3.6
    e = ex('bay', 'new (car park and service bays; Buildings.js has none)', 2500, W=W, sx=(0.3, 0.3), Wr=(2.8, 6.0),
           sy=(2.0, 0.5), opening=(0.3, 0, W - 0.3, 2.75))
    if lod == 'far':
        return None, e
    P = Parts(lod)
    x0, x1, h = 0.3, W - 0.3, 2.75
    reveal(P, x0, 0, x1, h, 0.25, 'Concrete', sill=False)
    for k in range(4):                                                     # four panels with a groove between
        y = h * k / 4
        P.box((x0, y + 0.015, -0.25), (x1, y + h / 4 - 0.015, -0.19), 'PaintedMetal')
    P.box((x0, h * 0.5 + 0.12, -0.19), (x1, h * 0.75 - 0.12, -0.185), 'Glass')                  # window row
    if P.near:
        # raised panels pressed in each section (the window row's lights in frames), a bottom seal, a lift handle
        # and lock, the hinge leaves on the section joints
        k = max(3, round((x1 - x0) / 0.8))
        for j in range(4):
            ya, yb = h * j / 4 + 0.07, h * (j + 1) / 4 - 0.07
            for i in range(k):
                xa, xb = x0 + (x1 - x0) * i / k + 0.06, x0 + (x1 - x0) * (i + 1) / k - 0.06
                if j == 2:
                    P.frame(xa, ya + 0.05, xb, yb - 0.05, 0.03, -0.19, -0.175, 'PaintedMetal')
                else:
                    P.box((xa, ya, -0.19), (xb, yb, -0.178), 'PaintedMetal', bev=0.006)
            if j:
                for i in range(k + 1):
                    x = x0 + 0.1 + (x1 - x0 - 0.2) * i / k
                    P.box((x - 0.04, h * j / 4 - 0.05, -0.19), (x + 0.04, h * j / 4 + 0.05, -0.183), 'DarkMetal')
        P.box((x0, -0.005, -0.24), (x1, 0.02, -0.18), 'DarkMetal')
        P.box(((x0 + x1) / 2 - 0.1, 0.33, -0.19), ((x0 + x1) / 2 + 0.1, 0.36, -0.15), 'DarkMetal', bev=0.004)
        P.tube(((x0 + x1) / 2 + 0.25, 0.4, -0.19), ((x0 + x1) / 2 + 0.25, 0.4, -0.17), 0.025, 'DarkMetal', 8)
    P.frame(x0 - 0.06, 0, x1 + 0.06, h + 0.06, 0.06, 0, 0.03, 'DarkMetal', bars=(False, True, True, True))
    for x in (0.15, W - 0.15):                                             # bollards
        P.lathe([(0.1, 0), (0.1, 1.0), (0.06, 1.08), (0.0, 1.1)], 'PaintedMetal', 8, c=(x, 0.3), caps=(False, False))
    return P, e


def loading_dock(lod):
    """A loading dock: a 2.7 x 3.0 roller door over a 1.2 m dock face, black bumpers, a steel edge, a rubber hood."""
    W, H = 4.0, 4.5
    e = ex('bay', 'new (industrial and warehouse ground floors)', 3000, W=W, H=H, sx=(0.6, 0.6), sy=(1.25, 0.6),
           Wr=(3.6, 5.0), Hr=(4.2, 6.0), opening=(0.65, 1.2, W - 0.65, 4.2))
    P = Parts(lod)
    if lod == 'far':
        P.box((0.5, 0, 0), (W - 0.5, 1.2, 0.25), 'Concrete')
        return P, e
    x0, x1 = 0.65, W - 0.65
    P.box((0.5, 0, 0), (W - 0.5, 1.2, 0.25), 'Concrete')                              # dock face
    P.box((0.5, 1.16, 0.2), (W - 0.5, 1.2, 0.27), 'DarkMetal')                        # edge angle
    for x in (0.8, W - 0.8):
        if P.near:                                                                    # laminated rubber on a bolted plate
            P.box((x - 0.16, 0.7, 0.25), (x + 0.16, 1.15, 0.265), 'DarkMetal')
            for k in range(7):
                y = 0.76 + k * 0.05
                P.box((x - 0.13, y, 0.265), (x + 0.13, y + 0.042, 0.36), 'DarkMetal', bev=0.004)
            bolts(P, [(x - 0.145, 0.72), (x + 0.145, 0.72), (x - 0.145, 1.13), (x + 0.145, 1.13)], 0.265)
        else:
            P.box((x - 0.13, 0.75, 0.25), (x + 0.13, 1.1, 0.36), 'DarkMetal')        # bumpers
    reveal(P, x0, 1.2, x1, 4.2, 0.2, 'Concrete', sill=False)
    for k in range(10 if not P.near else 30):                                         # roller slats
        n = 10 if not P.near else 30
        y = 1.2 + 3.0 * k / n
        if P.near:                                                                    # curled slats in their guides
            P.ext_x([(-0.2, y), (-0.17, y), (-0.165, y + 0.02), (-0.17, y + 0.08), (-0.175, y + 0.098), (-0.2, y + 0.1)],
                    x0, x1, 'Aluminium', caps=(False, False))
        else:
            P.box((x0, y + 0.01, -0.2), (x1, y + 0.29, -0.16), 'Aluminium')
    if P.near:
        P.box((x0, 1.2, -0.2), (x1, 1.26, -0.15), 'DarkMetal', bev=0.004)                # bottom bar, handle
        P.box(((x0 + x1) / 2 - 0.12, 1.32, -0.15), ((x0 + x1) / 2 + 0.12, 1.35, -0.11), 'DarkMetal')
        for x in (x0, x1 - 0.06):
            P.box((x, 1.2, -0.2), (x + 0.06, 4.2, -0.13), 'DarkMetal', skip=('z-',))          # guides
        P.box((0.5, 1.12, 0.2), (W - 0.5, 1.2, 0.205), 'DarkMetal')                       # leveller lip
        bolts(P, [(x, 1.18) for x in [0.7 + 0.4 * i for i in range(int((W - 1.4) / 0.4) + 1)]], 0.27)
        for x in (x0 - 0.15, x1):                                                        # pleated seal pads
            for k in range(6):
                y = 1.25 + k * 0.5
                P.box((x + 0.01, y, 0.3), (x + 0.14, y + 0.42, 0.34), 'DarkMetal', bev=0.008)
        P.tube((x1 + 0.4, 3.0, 0.05), (x1 + 0.4, 3.0, 0.5), 0.02, 'DarkMetal', 8)            # dock light on its arm
        P.lathe([(0.03, 3.02), (0.09, 3.0), (0.12, 2.86), (0.1, 2.84)], 'DarkMetal', 10, c=(x1 + 0.4, 0.5), caps=(True, False))
    P.box((x0 - 0.15, 4.2, 0), (x1 + 0.15, 4.55, 0.35), 'DarkMetal')                  # hood / seal head
    for x in (x0 - 0.15, x1):
        P.box((x, 1.2, 0), (x + 0.15, 4.2, 0.3), 'DarkMetal')                         # side seals
    P.box((W - 0.45, 1.5, 0), (W - 0.3, 1.9, 0.08), 'PaintedMetal')                  # control box
    if P.near:
        for y, m in ((1.78, 'Emissive'), (1.68, 'DarkMetal'), (1.58, 'DarkMetal')):
            P.tube((W - 0.375, y, 0.08), (W - 0.375, y, 0.1), 0.018, m, 8)
    return P, e


def roller_shutter(lod):
    """A shopfront closed by a roller shutter: the coil box at the head, guide channels, the slatted curtain down."""
    e = ex('bay', 'detailWall row 0 STOREFRONT unit (a shop closed at night or empty)', 2500, sx=(0.3, 0.3),
           Wr=(1.8, 6.0), opening=(0.3, 0, W0 - 0.3, HEAD))
    if lod == 'far':
        return None, e
    P = Parts(lod)
    x0, x1 = 0.3, W0 - 0.3
    reveal(P, x0, 0, x1, HEAD, 0.3, 'Stone', sill=False)
    P.box((x0 - 0.05, HEAD - 0.05, 0), (x1 + 0.05, HEAD + 0.35, 0.32), 'Aluminium')          # coil box
    if P.near:
        for x in (x0 - 0.06, x1 + 0.05):                                                   # its end plates
            P.box((x, HEAD - 0.07, -0.0), (x + 0.012, HEAD + 0.37, 0.34), 'Aluminium')
        bolts(P, [(x0 + 0.2 + (x1 - x0 - 0.4) * i / 4, HEAD + 0.15) for i in range(5)], 0.32, mat=AL)
        for x in (x0, x1 - 0.07):                                                          # guides: a U channel
            P.box((x, 0, 0), (x + 0.07, HEAD - 0.05, 0.015), AL)
            for xx in (x, x + 0.064):
                P.box((xx, 0, 0.015), (xx + 0.006, HEAD - 0.05, 0.1), AL)
        n = 34
        for k in range(n):                                                                 # curved slats
            y, t = (HEAD - 0.05) * k / n, (HEAD - 0.05) / n
            prof = [(0.045, y), (0.06, y + t * 0.2), (0.062, y + t * 0.5), (0.058, y + t * 0.85), (0.05, y + t)]
            P.ext_x(list(reversed(prof)) + [(0.035, y), (0.035, y + t)], x0 + 0.012, x1 - 0.012, AL,
                    caps=(False, False))
        P.box((x0 + 0.012, 0, 0.03), (x1 - 0.012, 0.09, 0.085), 'DarkMetal')               # bottom bar
        c = (x0 + x1) / 2
        P.box((c - 0.07, 0.015, 0.085), (c + 0.07, 0.075, 0.115), 'DarkMetal')            # lock box
        P.tube((c, 0.045, 0.115), (c, 0.045, 0.125), 0.012, AL, 8)
        for x in (x0 + 0.35, x1 - 0.35):                                                   # lift handles
            P.sweep([(x - 0.06, 0.05, 0.085), (x - 0.05, 0.05, 0.12), (x + 0.05, 0.05, 0.12), (x + 0.06, 0.05, 0.085)], 0.01, 'DarkMetal', 6)
        return P, e
    for x in (x0, x1 - 0.06):
        P.box((x, 0, 0), (x + 0.06, HEAD - 0.05, 0.1), 'Aluminium')                       # guides
    n = 18
    for k in range(n):                                                                     # slats
        y = (HEAD - 0.05) * k / n
        P.loft([[(x0 + 0.06, y, 0.03), (x1 - 0.06, y, 0.03), (x1 - 0.06, y, 0.06), (x0 + 0.06, y, 0.06)],
                [(x0 + 0.06, y + (HEAD - 0.05) / n, 0.04), (x1 - 0.06, y + (HEAD - 0.05) / n, 0.04),
                 (x1 - 0.06, y + (HEAD - 0.05) / n, 0.05), (x0 + 0.06, y + (HEAD - 0.05) / n, 0.05)]], 'Aluminium',
               caps=(False, False))
    P.box((x0 + 0.06, 0, 0.02), (x1 - 0.06, 0.08, 0.08), 'DarkMetal')                     # bottom bar
    return P, e


def service_door(lod):
    """A plain steel service door 0.9 x 2.1 in a steel frame with a small hood, a lamp over it and a step."""
    W = 1.6
    e = ex('bay', 'new (side and back walls, between shop fronts)', 1200, W=W, sx=(0.3, 0.3), Wr=(1.4, 3.0), sy=None,
           opening=(0.35, 0.15, 1.25, 2.25))
    if lod == 'far':
        return None, e
    P = Parts(lod)
    reveal(P, 0.35, 0.15, 1.25, 2.25, 0.15, 'Concrete', sill=False)
    door(P, 0.35, 0.15, -0.15, w=0.9, h=2.1, mat='PaintedMetal', glass=0, hinge='r', kick='PaintedMetal')
    P.box((0.2, 0, 0), (1.4, 0.15, 0.4), 'Concrete')                                         # step
    P.box((0.25, 2.45, 0), (1.35, 2.5, 0.45), 'DarkMetal')                                    # hood
    if P.near:                                     # the hood's brackets, a closer, a wall pack with a louvred face
        for x in (0.3, 1.3):
            P.ext_x([(0, 2.45), (0.4, 2.45), (0, 2.1)], x - 0.006, x + 0.006, 'DarkMetal')
        closer(P, 0.4, 0.75, 2.24, -0.13)
        P.loft([[(0.68, 2.6, 0), (0.92, 2.6, 0), (0.92, 2.84, 0), (0.68, 2.84, 0)],
                [(0.7, 2.62, 0.13), (0.9, 2.62, 0.13), (0.9, 2.8, 0.1), (0.7, 2.8, 0.1)]], 'DarkMetal', caps=(False, True))
        P.face([(0.7, 2.62, 0.13), (0.9, 2.62, 0.13), (0.9, 2.6, 0.0), (0.7, 2.6, 0.0)], 'Emissive', (0, -1, 0.2))
        for k in range(3):
            y = 2.66 + 0.04 * k
            P.box((0.71, y, 0.12 - 0.01 * k), (0.89, y + 0.012, 0.135 - 0.01 * k), 'DarkMetal')
        P.box((0.2, 0.13, 0.38), (1.4, 0.15, 0.42), 'DarkMetal')                              # the step's nosing angle
    else:
        P.box((0.7, 2.6, 0), (0.9, 2.8, 0.15), 'DarkMetal')                                  # lamp
        P.box((0.72, 2.6, 0.13), (0.88, 2.66, 0.15), 'Emissive')
    return P, e


def blank_bay(lod):
    """A blank bay: a louvred vent, a gas meter bank on its riser, two pipes up the wall, a conduit and a box."""
    e = ex('bay', 'solid wall of detailWall row 0 (a bay without a shop or a door)', 1500, sx=None, sy=None,
           opening=None, note='fixed size: centre it on any bay of 2.6 m or more')
    if lod == 'far':
        return None, e
    P = Parts(lod)
    P.box((0.4, 1.9, -0.05), (1.3, 2.5, 0.03), 'Aluminium', skip=('z+',) if not P.near else ())     # louvre
    if P.near:
        for k in range(6):
            y = 1.95 + 0.09 * k
            P.loft([[(0.45, y, 0.03), (1.25, y, 0.03)], [(0.45, y + 0.07, -0.02), (1.25, y + 0.07, -0.02)]], 'Aluminium',
                   caps=(False, False))
        P.loft([[(0.45, 1.95, 0.03), (1.25, 1.95, 0.03)], [(0.45, 1.95, -0.02), (1.25, 1.95, -0.02)]], 'DarkMetal', caps=(False, False))
        bolts(P, [(0.43, 1.93), (1.27, 1.93), (0.43, 2.47), (1.27, 2.47)], 0.03, mat=AL)
    else:                                                                                     # a card: no blades to flicker
        P.face([(0.4, 1.9, 0.03), (1.3, 1.9, 0.03), (1.3, 2.5, 0.03), (0.4, 2.5, 0.03)], 'Aluminium', (0, 0, 1), uv='Grille')
    from trim import meter_bank_parts, pipe_parts
    meter_bank_parts(P, 1.7, 0.6)
    pipe_parts(P, 2.85, 0, 3.7, 0.05, 0.08)
    pipe_parts(P, 2.65, 0, 3.7, 0.03, 0.06)
    P.box((0.2, 0.9, 0), (0.45, 1.2, 0.1), 'PaintedMetal')                                    # a box on a conduit
    P.tube((0.325, 1.2, 0.05), (0.325, 3.7, 0.05), 0.012 if P.near else 0.016, 'PaintedMetal', 4)
    if P.near:
        P.box((0.21, 0.91, 0.1), (0.44, 1.19, 0.108), 'PaintedMetal')                         # its cover and screws
        bolts(P, [(0.23, 0.93), (0.42, 0.93), (0.23, 1.17), (0.42, 1.17)], 0.108, r=0.006)
        for y in (1.6, 2.4, 3.2):                                                              # conduit straps
            P.sweep([(0.3, y, 0.0), (0.3, y, 0.05), (0.325, y, 0.068), (0.35, y, 0.05), (0.35, y, 0.0)], 0.006, 'DarkMetal', 4)
    return P, e


def restaurant_bay(lod):
    """A restaurant front: timber bifold doors over a 0.3 sill opening the whole bay, a lit transom, wall lamps."""
    e = ex('bay', 'detailWall row 0 STOREFRONT unit (one bay)', 4000, sx=(0.45, 0.45), Wr=(2.6, 5.0),
           opening=(0.3, 0, W0 - 0.3, HEAD))
    if lod == 'far':
        return None, e
    P = Parts(lod)
    x0, x1, z = 0.3, W0 - 0.3, -0.12
    reveal(P, x0, 0, x1, HEAD, 0.3, 'Timber', sill=False)
    P.box((x0, 0, z - 0.1), (x1, 0.3, z + 0.08), 'Timber')                                 # low sill
    n = 4
    for k in range(n):                                                                     # bifold leaves, ajar
        xa, xb = x0 + (x1 - x0) * k / n, x0 + (x1 - x0) * (k + 1) / n
        zz = z + (0.03 if k % 2 else -0.03)
        P.frame(xa, 0.3, xb, D.TRANSOM_BAR, 0.08, zz - 0.025, zz + 0.025, 'Timber')
        pane(P, xa + 0.08, 0.38, xb - 0.08, D.TRANSOM_BAR - 0.08, zz)
        P.box((xa + 0.08, 1.0, zz - 0.02), (xb - 0.08, 1.06, zz + 0.02), 'Timber')         # a glazing bar
        if P.near:
            P.box((xa + 0.08, 0.38, zz - 0.02), (xb - 0.08, 0.62, zz + 0.022), 'Timber')     # bottom panel
            P.box((xa + 0.12, 0.42, zz + 0.022), (xb - 0.12, 0.58, zz + 0.032), 'Timber', bev=0.006)
            bead(P, xa + 0.08, 0.62, xb - 0.08, 1.0, zz + 0.0, mat='Timber')
            bead(P, xa + 0.08, 1.06, xb - 0.08, D.TRANSOM_BAR - 0.08, zz + 0.0, mat='Timber')
            if k % 2:
                hinges(P, xa, 0.3, D.TRANSOM_BAR - 0.3, zz + 0.03)
            if k == 1:
                pull(P, xb - 0.07, 1.0, 1.5, zz + 0.025, r=0.012, mat='DarkMetal')
    P.box((x0, D.TRANSOM_BAR, z - 0.05), (x1, D.TRANSOM_BAR + 0.1, z + 0.08), 'Timber')
    pane(P, x0, D.TRANSOM_BAR + 0.1, x1, HEAD, z)
    P.box((x0 + 0.05, HEAD - 0.1, z - 0.2), (x1 - 0.05, HEAD - 0.06, z - 0.1), 'Emissive')  # light behind the transom
    for x in (0.15, W0 - 0.15):
        P.box((x - 0.06, 2.3, 0), (x + 0.06, 2.5, 0.05), 'DarkMetal')
        if P.near:                                                                         # a lantern: cap, glass, base
            P.box((x - 0.05, 2.36, 0.05), (x + 0.05, 2.44, 0.07), 'DarkMetal')
            P.lathe([(0.0, 2.58), (0.05, 2.57), (0.09, 2.52), (0.08, 2.5)], 'DarkMetal', 8, c=(x, 0.14), caps=(False, False))
            P.lathe([(0.07, 2.5), (0.07, 2.32)], 'Emissive', 8, c=(x, 0.14), caps=(False, False))
            P.lathe([(0.08, 2.32), (0.08, 2.29), (0.03, 2.25), (0.0, 2.22)], 'DarkMetal', 8, c=(x, 0.14), caps=(False, False))
        else:
            P.lathe([(0.0, 2.25), (0.07, 2.3), (0.07, 2.5), (0.0, 2.55)], 'Emissive', 8, c=(x, 0.14))
    if P.near:
        P.ext_x([(z + 0.08, 0.3), (z + 0.16, 0.28), (z + 0.16, 0.3), (z + 0.08, 0.33)], x0, x1, 'Timber')   # sill drip
        k = 8
        for i in range(1, k):
            x = x0 + (x1 - x0) * i / k
            P.box((x - 0.012, D.TRANSOM_BAR + 0.1, z - 0.01), (x + 0.012, HEAD, z + 0.025), 'Timber')
    return P, e


def corner_entrance(lod):
    """A splayed corner entrance: the building's corner cut back 1.4 m on each face at 45 degrees, a door in the cut
    under a transom, a column at the corner holding the floor above. CORNER frame (README): origin at the corner
    point on the floor line; wall A runs x <= 0 facing +z, wall B runs z <= 0 facing +x."""
    c = 1.4
    e = dict(kind='corner', replaces='new (Buildings.js turns corners plainly)', nearTris=5000, cut=c, H=H0,
             sy=SY, Hr=[3.0, 4.5])
    P = Parts(lod)
    if lod == 'far':
        P.lathe([(0.2, 0), (0.2, HEAD)], 'Stone', 6, c=(0, 0))
        return P, e
    a, b = (-c, 0), (0, -c)                                         # where the cut leaves face A and face B
    # the soffit (floor above) over the cut, the floor, the splayed front with its door
    P.face([(a[0], HEAD, a[1]), (0, HEAD, 0), (b[0], HEAD, b[1])], 'Stone', (0, -1, 0))
    P.face([(a[0], 0.01, a[1]), (0, 0.01, 0), (b[0], 0.01, b[1])], 'Stone', (0, 1, 0))
    import math
    m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    ux, uz = (b[0] - a[0]) / (c * math.sqrt(2)), (b[1] - a[1]) / (c * math.sqrt(2))
    nx, nz = -uz, ux                                                # the cut face's outward normal (+x, +z)
    L = c * math.sqrt(2)
    P.plate([(a[0], D.STALL, a[1]), (b[0], D.STALL, b[1]), (b[0], HEAD, b[1]), (a[0], HEAD, a[1])], 'Glass', (nx, 0, nz))
    P.face([(a[0], 0, a[1]), (b[0], 0, b[1]), (b[0], D.STALL, b[1]), (a[0], D.STALL, a[1])], 'Stone', (nx, 0, nz))
    p = lambda s, y, o=0.0: (a[0] + ux * s + nx * o, y, a[1] + uz * s + nz * o)
    s0, s1 = L / 2 - 0.5, L / 2 + 0.5                                # a door in the middle of the cut
    P.face([p(s0, 0.02, 0.03), p(s1, 0.02, 0.03), p(s1, D.DOOR_H, 0.03), p(s0, D.DOOR_H, 0.03)], 'Timber', (nx, 0, nz))
    P.face([p(s0 + 0.12, 0.9, 0.04), p(s1 - 0.12, 0.9, 0.04), p(s1 - 0.12, 2.05, 0.04), p(s0 + 0.12, 2.05, 0.04)], 'Glass', (nx, 0, nz))
    for s in (0.0, s0, s1, L):                                       # mullions
        P.loft([[p(s - 0.03, 0, 0), p(s + 0.03, 0, 0), p(s + 0.03, 0, 0.08), p(s - 0.03, 0, 0.08)],
                [p(s - 0.03, HEAD, 0), p(s + 0.03, HEAD, 0), p(s + 0.03, HEAD, 0.08), p(s - 0.03, HEAD, 0.08)]], FR)
    P.loft([[p(0, D.TRANSOM_BAR, 0), p(L, D.TRANSOM_BAR, 0), p(L, D.TRANSOM_BAR, 0.1), p(0, D.TRANSOM_BAR, 0.1)],
            [p(0, D.TRANSOM_BAR + 0.08, 0), p(L, D.TRANSOM_BAR + 0.08, 0), p(L, D.TRANSOM_BAR + 0.08, 0.1),
             p(0, D.TRANSOM_BAR + 0.08, 0.1)]], FR)
    # the corner column with a base and a capital
    P.lathe([(0.26, 0), (0.26, 0.3), (0.2, 0.35), (0.18, HEAD - 0.35), (0.24, HEAD - 0.2), (0.28, HEAD)], 'Stone', 12, c=(0, 0))
    return P, e


# ------------------------------------------------------------------ sign hardware, awnings, lamp
def sign_fascia(lod):
    """The sign band's fascia box: a 0.7 x 0.15 box with a lip; its front is SignFace (uv 0..1, the engine paints
    it). Origin at its left end, bottom, on the wall face. Stands in for storefront()'s sign board."""
    W = 3.2
    e = dict(kind='run', replaces='storefront() sign board (front + top quads)', nearTris=400, W=W, H=D.SIGN_H,
             sx=[0.06, 0.06], Wr=[1.5, 12.0], note='one per shop: stretch to the shop (1 to 3 bays less 0.15 each end)')
    P = Parts(lod)
    h, d = D.SIGN_H, D.SIGN_D
    if lod == 'far':
        P.box((0, 0, 0), (W, h, d), 'PaintedMetal', skip=('z-', 'z+', 'y-'))
        P.face([(0, 0, d), (W, 0, d), (W, h, d), (0, h, d)], 'SignFace', (0, 0, 1))
        return P, e
    P.box((0, 0, 0), (W, h, d), 'PaintedMetal', skip=('z-', 'z+'))
    P.face([(0.06, 0.06, d + 0.005), (W - 0.06, 0.06, d + 0.005), (W - 0.06, h - 0.06, d + 0.005), (0.06, h - 0.06, d + 0.005)], 'SignFace', (0, 0, 1))
    P.frame(0, 0, W, h, 0.06, d, d + 0.02, 'PaintedMetal')
    if P.near:                                     # a moulded drip cap, its brackets back to the wall, the feed
        P.ext_x([(0, h), (d + 0.06, h), (d + 0.06, h + 0.02), (d + 0.03, h + 0.035), (d + 0.03, h + 0.05), (0, h + 0.07)], -0.02, W + 0.02, 'PaintedMetal')
        for x in (0.03, W - 0.03):
            P.box((x - 0.02, h + 0.05, 0), (x + 0.02, h + 0.2, 0.012), 'DarkMetal')
            P.box((x - 0.02, h + 0.05, 0.012), (x + 0.02, h + 0.07, d * 0.7), 'DarkMetal')
        P.box((0.02, 0.06, d + 0.02), (W - 0.02, 0.075, d + 0.03), 'PaintedMetal')            # the face's bottom lip
        P.sweep([(0.12, 0.0, d * 0.5), (0.12, -0.08, d * 0.5), (0.12, -0.14, 0.03), (0.12, -0.3, 0.03)], 0.012, 'DarkMetal', 6)
        P.box((0.07, -0.42, 0.0), (0.17, -0.3, 0.06), 'DarkMetal')                            # its junction box
        bolts(P, [(0.09, -0.32), (0.15, -0.4)], 0.06)
    else:
        P.box((-0.02, h, 0), (W + 0.02, h + 0.05, d + 0.05), 'PaintedMetal')                   # drip cap
    return P, e


def blade_sign(lod):
    """A projecting blade sign: a wall plate, two arms out to 1.15 m, a 0.6 x 0.9 panel hung under the top arm
    (both faces SignFace). Origin on the wall at the top arm's height. Stands in for storefront()'s blade sign."""
    e = dict(kind='wall', replaces='storefront() blade sign (two quads and an edge)', nearTris=800, W=0.2, H=1.2,
             out=1.15, note='the panel lies in the y-z plane; faces +x and -x')
    P = Parts(lod)
    pw, ph, t = 0.85, 1.0, 0.06
    z0, z1 = 0.25, 0.25 + pw
    if lod == 'far':
        P.box((-t, -ph - 0.05, z0), (t, -0.05, z1), 'PaintedMetal', skip=('x-', 'x+'))
        P.face([(t, -ph - 0.05, z0), (t, -0.05, z0), (t, -0.05, z1), (t, -ph - 0.05, z1)], 'SignFace', (1, 0, 0))
        P.face([(-t, -ph - 0.05, z0), (-t, -0.05, z0), (-t, -0.05, z1), (-t, -ph - 0.05, z1)], 'SignFace', (-1, 0, 0))
        return P, e
    P.box((-0.1, -1.2, 0), (0.1, 0.1, 0.02), 'DarkMetal')                                     # wall plate
    P.box((-0.02, -0.03, 0), (0.02, 0.03, 1.15), 'DarkMetal')                                 # top arm
    if P.near:                                                     # a scrolled strut, plate bolts, eye hooks
        sc = [(0, -1.1, 0.02), (0, -0.85, 0.2), (0, -0.55, 0.42), (0, -0.3, 0.68), (0, -0.12, 0.92), (0, -0.03, 1.1)]
        P.sweep(sc, 0.014, 'DarkMetal', 6)
        P.sweep([(0, -0.06, 0.05), (0, -0.22, 0.12), (0, -0.28, 0.26), (0, -0.2, 0.36), (0, -0.1, 0.33), (0, -0.12, 0.25)], 0.01, 'DarkMetal', 6)
        bolts(P, [(-0.06, 0.05), (0.06, 0.05), (-0.06, -1.15), (0.06, -1.15)], 0.02)
        P.lathe([(0.0, -0.03), (0.035, -0.03), (0.035, 0.03), (0.0, 0.03)], 'DarkMetal', 8, c=(0, 1.15))   # end knob
        for z in (z0 + 0.1, z1 - 0.1):
            P.tube((0, -0.03, z), (0, -0.085, z), 0.006, 'DarkMetal', 4)
            P.sweep([(-0.015, -0.085, z), (0, -0.1, z), (0.015, -0.085, z)], 0.005, 'DarkMetal', 4)
    else:
        P.tube((0, -1.1, 0.02), (0, -0.03, 1.1), 0.015, 'DarkMetal', 4)                       # strut
        for z in (z0 + 0.1, z1 - 0.1):
            P.box((-0.015, -0.08, z - 0.015), (0.015, -0.03, z + 0.015), 'DarkMetal')        # hangers
    P.box((-t, -ph - 0.08, z0), (t, -0.08, z1), 'PaintedMetal', skip=('x-', 'x+'))
    for s in (-1, 1):
        P.face([(s * (t + 0.003), -ph - 0.03, z0 + 0.05), (s * (t + 0.003), -0.13, z0 + 0.05),
                (s * (t + 0.003), -0.13, z1 - 0.05), (s * (t + 0.003), -ph - 0.03, z1 - 0.05)], 'SignFace', (s, 0, 0))
        for y0, y1, za, zb in ((-ph - 0.08, -ph - 0.03, z0, z1), (-0.13, -0.08, z0, z1), (-ph - 0.08, -0.08, z0, z0 + 0.05), (-ph - 0.08, -0.08, z1 - 0.05, z1)):
            xs = sorted((s * t, s * (t + 0.015)))
            P.box((xs[0], y0, za), (xs[1], y1, zb), 'PaintedMetal', skip=('x-',) if s > 0 else ('x+',))
    return P, e


def _awning_frame(P, W, top, out, drop, n_arms, near=False):
    for k in range(n_arms):
        x = 0.05 + (W - 0.1) * k / (n_arms - 1)
        if near:                                     # the arm, its elbow knuckle and its wall bracket
            P.tube((x, top - drop - 0.02, out - 0.02), (x, top - drop - 0.6, 0.03), 0.013, 'DarkMetal', 6)
            P.tube((x - 0.02, top - drop - 0.02, out - 0.02), (x + 0.02, top - drop - 0.02, out - 0.02), 0.022, 'DarkMetal', 8)
            P.box((x - 0.04, top - drop - 0.7, 0), (x + 0.04, top - drop - 0.52, 0.03), 'DarkMetal')
        else:
            P.tube((x, top - drop - 0.02, out), (x, top - drop - 0.6, 0.01), 0.015, 'DarkMetal', 4)   # lateral arm


def awning_shed(lod):
    """A shed awning: sloped canvas on a frame, a 0.25 valance, side cheeks, arms back to the wall. Origin at its
    left end on the wall at the top line (it hangs down from y = 0). Stands in for storefront()'s awning quads."""
    W, out, drop, val = W0, D.AWNING_OUT, D.AWNING_DROP, D.VALANCE
    e = dict(kind='run', replaces='storefront() awning (slope, valance, cheeks)', nearTris=1500, W=W, H=drop + val,
             out=out, sx=[0.05, 0.05], Wr=[1.5, 12.0], note='top line at 0.80 fh + 0.05; Canvas tinted by code')
    P = Parts(lod)
    slope = [(0, 0, 0.02), (W, 0, 0.02), (W, -drop, out), (0, -drop, out)]
    if lod == 'far':
        P.face(slope, 'Canvas', (0, 1, 0.5))
        P.face([(0, -drop, out), (W, -drop, out), (W, -drop - val, out), (0, -drop - val, out)], 'Canvas', (0, 0, 1))
        return P, e
    P.plate(slope, 'Canvas', (0, 1, 0.5))
    for k in range(int(W / 0.25)):                                          # the scalloped valance as tabs
        x0, x1 = k * W / int(W / 0.25), (k + 1) * W / int(W / 0.25)
        P.plate([(x0, -drop, out), (x1, -drop, out), (x1, -drop - val + 0.05, out), ((x0 + x1) / 2, -drop - val, out),
                 (x0, -drop - val + 0.05, out)], 'Canvas', (0, 0, 1))
    for x, s in ((0, -1), (W, 1)):
        P.plate([(x, 0, 0.02), (x, -drop, out), (x, -drop, 0.02)], 'Canvas', (s, 0, 0))
    P.box((0, -0.03, 0), (W, 0.03, 0.06), 'DarkMetal')                         # header bar
    P.tube((0, -drop, out - 0.02), (W, -drop, out - 0.02), 0.015, 'DarkMetal', 4)  # front bar
    _awning_frame(P, W, 0, out, drop, 3, P.near)
    if P.near:                          # rafters under the canvas, a hem on the valance, the header's wall brackets
        for k in range(1, 4):
            x = W * k / 4
            P.tube((x, -0.045, 0.04), (x, -drop - 0.02, out - 0.06), 0.012, 'DarkMetal', 6)
        P.plate([(0, -drop - 0.03, out + 0.004), (W, -drop - 0.03, out + 0.004), (W, -drop + 0.0, out + 0.004), (0, -drop + 0.0, out + 0.004)], 'Canvas', (0, 0, 1))
        for x in (0.15, W / 2, W - 0.15):
            P.box((x - 0.05, -0.1, 0), (x + 0.05, 0.1, 0.01), 'DarkMetal')
            bolts(P, [(x, -0.07), (x, 0.07)], 0.01)
    return P, e


def awning_dome(lod):
    """A dome (barrel) awning: a quarter-round canvas shell on hoops, closed ends. Origin as awning-shed."""
    W, R = 2.0, 0.9
    e = dict(kind='run', replaces='storefront() awning (an arched door or window)', nearTris=2000, W=W, H=R, out=R,
             sx=[0.05, 0.05], Wr=[1.0, 4.0])
    P = Parts(lod)
    n = 4 if lod == 'far' else 14 if P.near else 8
    pr = arc(0, -R, R, 90, 0, n)                                            # (z, y) from the wall top out and down
    for (z0, y0), (z1, y1) in zip(pr, pr[1:]):
        quad = [(0, y0, z0), (W, y0, z0), (W, y1, z1), (0, y1, z1)]
        (P.face if lod == 'far' else P.plate)(quad, 'Canvas', (0, y0 + y1 + 2 * R, z0 + z1))
    for x, s in ((0, -1), (W, 1)):
        (P.face if lod == 'far' else P.plate)([(x, -R, 0)] + [(x, y, z) for z, y in pr], 'Canvas', (s, 0, 0))
    if lod != 'far':
        for x in ((0.02, W / 3, 2 * W / 3, W - 0.02) if P.near else (0.02, W / 2, W - 0.02)):
            P.sweep([(x, y - 0.012, z - 0.012) for z, y in pr], 0.01 if P.near else 0.015, 'DarkMetal', 6 if P.near else 4)
    if P.near:                                                              # the front hem, the wall rail
        P.plate([(0, -R - 0.03, R + 0.004), (W, -R - 0.03, R + 0.004), (W, -R + 0.02, R + 0.004), (0, -R + 0.02, R + 0.004)], 'Canvas', (0, 0, 1))
        P.box((0, -R - 0.02, 0), (W, -R + 0.03, 0.04), 'DarkMetal')
        P.box((0, -0.03, 0), (W, 0.02, 0.04), 'DarkMetal')
    return P, e


def canopy_rods(lod):
    """A flat canopy on tie rods: a steel-framed glass deck 1.8 m out, two rods to wall plates 1.2 m above."""
    W, out = 3.0, 1.8
    e = dict(kind='run', replaces='massing() entrance canopy box', nearTris=1500, W=W, H=0.15, out=out,
             sx=[0.15, 0.15], Wr=[1.5, 8.0], note='origin at its left end on the wall at its underside')
    P = Parts(lod)
    if lod == 'far':
        P.box((0, 0, 0), (W, 0.12, out), 'PaintedMetal', skip=('z-',))
        return P, e
    for x0, x1, z0, z1 in ((0, W, 0, 0.12), (0, W, out - 0.12, out), (0, 0.1, 0, out), (W - 0.1, W, 0, out), (W / 2 - 0.05, W / 2 + 0.05, 0, out)):
        P.box((x0, 0, z0), (x1, 0.15, z1), 'PaintedMetal')
    P.plate([(0.1, 0.12, 0.12), (W - 0.1, 0.12, 0.12), (W - 0.1, 0.12, out - 0.12), (0.1, 0.12, out - 0.12)], 'Glass', (0, 1, 0))
    for x in (0.2, W - 0.2):
        P.tube((x, 0.15, out - 0.1), (x, 1.3, 0.03), 0.015, 'DarkMetal', 6)
        P.box((x - 0.08, 1.2, 0), (x + 0.08, 1.45, 0.03), 'DarkMetal')
        if P.near:
            P.tube((x, 0.68, out / 2 + 0.07), (x, 0.82, out / 2 - 0.13), 0.024, 'DarkMetal', 8)     # turnbuckle
            P.box((x - 0.02, 0.12, out - 0.2), (x + 0.02, 0.22, out - 0.05), 'DarkMetal')          # clevis
            bolts(P, [(x - 0.05, 1.25), (x + 0.05, 1.25), (x - 0.05, 1.4), (x + 0.05, 1.4)], 0.03)
    if P.near:
        for x in (W * 0.25, W * 0.75):                                                       # glass clamps
            P.box((x - 0.04, 0.12, 0.12), (x + 0.04, 0.14, out - 0.12), 'PaintedMetal')
    return P, e


def gooseneck_lamp(lod):
    """A gooseneck sign lamp: a wall plate, a curved arm 0.6 m out, a 0.35 shade over a lit lens. Origin on the
    wall at the plate's middle."""
    e = dict(kind='wall', replaces='new', nearTris=600, W=0.12, H=0.6, out=0.65)
    P = Parts(lod)
    if lod == 'far':
        return None, e
    P.box((-0.06, -0.06, 0), (0.06, 0.06, 0.02), 'DarkMetal')
    if P.near:
        g = [(0, 0, 0.02), (0, 0.04, 0.07), (0, 0.1, 0.11), (0, 0.18, 0.16), (0, 0.26, 0.24), (0, 0.31, 0.33),
             (0, 0.335, 0.44), (0, 0.335, 0.55)]
        P.sweep(g, 0.015, 'DarkMetal', 8)
        P.tube((0, 0, 0.02), (0, 0, 0.06), 0.028, 'DarkMetal', 8)                                     # collar
        bolts(P, [(-0.04, -0.04), (0.04, -0.04), (-0.04, 0.04), (0.04, 0.04)], 0.02, r=0.007)
        P.lathe([(0.0, 0.36), (0.025, 0.36), (0.03, 0.34), (0.06, 0.32), (0.17, 0.215), (0.185, 0.2), (0.18, 0.19), (0.165, 0.2)],
                'DarkMetal', 16, c=(0, 0.6), caps=(False, False))
    else:
        P.sweep([(0, 0, 0.01), (0, 0.15, 0.12), (0, 0.32, 0.35), (0, 0.33, 0.55)], 0.015, 'DarkMetal', 6)
        P.lathe([(0.03, 0.34), (0.06, 0.32), (0.17, 0.22), (0.175, 0.2)], 'DarkMetal', 10, c=(0, 0.6), caps=(True, False))
    P.lathe([(0.17, 0.205), (0.0, 0.215)], 'Emissive', 10, c=(0, 0.6), caps=(False, False))
    return P, e


# name, builder, triangle budgets (mid, far)
PIECES = [
    ('shop-bay-door', shop_bay_door, (700, 0)),
    ('display-bay', display_bay, (500, 0)),
    ('double-door-canopy', double_door_canopy, (900, 24)),
    ('single-door-canopy', single_door_canopy, (700, 24)),
    ('lobby-entrance', lobby_entrance, (1400, 36)),
    ('stoop-door', stoop_door, (900, 12)),
    ('garage-door', garage_door, (500, 0)),
    ('loading-dock', loading_dock, (600, 12)),
    ('roller-shutter', roller_shutter, (500, 0)),
    ('service-door', service_door, (300, 0)),
    ('blank-bay', blank_bay, (500, 0)),
    ('restaurant-bay', restaurant_bay, (700, 0)),
    ('corner-entrance', corner_entrance, (700, 24)),
    ('sign-fascia', sign_fascia, (100, 12)),
    ('blade-sign', blade_sign, (200, 12)),
    ('awning-shed', awning_shed, (300, 4)),
    ('awning-dome', awning_dome, (300, 24)),
    ('canopy-rods', canopy_rods, (250, 12)),
    ('gooseneck-lamp', gooseneck_lamp, (250, 0)),
]
