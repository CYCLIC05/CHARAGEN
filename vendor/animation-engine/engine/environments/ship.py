from math import cos, pi, sin

import numpy as np

from ..core import V, eye3, roll, rot, tilt, up
from . import lantern, terrain


def _barrel(m, o, scale=1.0):
    m.shape(
        o,
        [0.01, 0.30 * scale, 0.37 * scale, 0.39 * scale, 0.37 * scale, 0.30 * scale, 0.01],
        [0.0, 0.02 * scale, 0.22 * scale, 0.48 * scale, 0.74 * scale, 0.94 * scale, 0.96 * scale],
        44,
        0.38,
        n=17,
    )
    for y in (0.16 * scale, 0.48 * scale, 0.78 * scale):
        r = (0.35 if y != 0.48 * scale else 0.395) * scale
        m.shape(o, [r, r + 0.015 * scale, r], [y - 0.03 * scale, y, y + 0.03 * scale], 35, n=17)


def _crate(m, o, size=(0.82, 0.68, 0.82), yaw=0.0):
    w, h, d = size
    R = rot(yaw)
    m.box(o + up * (h * 0.5), (w, h, d), 44, 0.55, R)
    for dy in (-h * 0.32, h * 0.32):
        m.box(o + up * (h * 0.5 + dy), (w + 0.05, 0.07, d + 0.05), 44, 0.22, R)
    for s in (-1, 1):
        m.box(o + R @ V(s * w * 0.46, h * 0.5, 0), (0.08, h + 0.02, d + 0.04), 44, 0.18, R)


def _coil(m, o, radius=0.34):
    for ring in range(3):
        y = 0.045 + ring * 0.055
        r = radius - ring * 0.045
        segs = 14
        for i in range(segs):
            a0 = 2 * pi * i / segs
            a1 = 2 * pi * (i + 1) / segs
            m.rod(o + V(r * cos(a0), y, r * sin(a0)), o + V(r * cos(a1), y, r * sin(a1)), 0.038, 31, 0, 6)


def _bucket(m, o):
    m.shape(o, [0.01, 0.20, 0.24, 0.25, 0.01], [0.0, 0.01, 0.28, 0.42, 0.42], 44, 0.45, n=15)
    m.shape(o, [0.225, 0.245, 0.225], [0.14, 0.16, 0.18], 35, n=15)
    m.shape(o, [0.248, 0.265, 0.248], [0.34, 0.36, 0.38], 35, n=15)
    m.rod(o + V(-0.24, 0.38, 0), o + V(0.24, 0.54, 0), 0.014, 35, 0, 6)


def ship_deck(m, o, length=20.0, width=8.6, sail="furled", sea_state="calm"):
    """1600s wooden sailing ship deck with planks, bulwarks, mast, rigging,
    limp/full sail, ship wheel, cargo hatch, casks, crates, coiled rope, buckets, and lanterns."""
    half_w = width * 0.5
    half_l = length * 0.5

    def box(x, y, z, a, b, e, k, v=0.0, R=eye3):
        m.box(o + V(x, y, z), V(a, b, e), k, v, R)

    # Planked main deck (individual longitudinal planks with subtle wood variation)
    num_planks = 14
    pw = width / num_planks
    for i in range(num_planks):
        px = -half_w + (i + 0.5) * pw
        box(px, -0.14, 0.0, pw - 0.03, 0.28, length, 44, (i * 0.37) % 1.0)

    # Lower hull apron below deck so low angles never see underneath
    box(0, -1.35, 0.0, width + 0.4, 2.2, length + 0.4, 44, 0.15)
    # Tapered bow prow
    box(0, -0.45, half_l + 1.35, width * 0.55, 2.2, 2.7, 44, 0.22, rot(pi / 4))

    # Raised aft quarterdeck + steps
    aft_z = -half_l + 2.7
    box(0, 0.48, aft_z, width - 0.2, 0.96, 5.2, 44, 0.42)
    for step_i in range(3):
        box(0, 0.16 + step_i * 0.30, aft_z + 2.75 + (2 - step_i) * 0.38, 1.8, 0.28, 0.42, 44, 0.3)

    # Port & starboard bulwark walls, cap rails, and stanchions
    for side in (-1, 1):
        bx = side * (half_w + 0.12)
        box(bx, 0.52, 0.0, 0.28, 1.16, length, 44, 0.25)
        box(bx, 1.16, 0.0, 0.42, 0.14, length + 0.2, 44, 0.65)
        for rz in np.linspace(-half_l + 1.0, half_l - 1.0, 9):
            box(bx - side * 0.16, 0.52, float(rz), 0.18, 1.08, 0.22, 44, 0.45)
            box(bx, 1.18, float(rz), 0.46, 0.08, 0.26, 35)

    # Stern taffrail & lantern
    box(0, 1.48, -half_l + 0.15, width + 0.2, 1.06, 0.28, 44, 0.3)
    box(0, 2.04, -half_l + 0.15, width + 0.35, 0.14, 0.38, 44, 0.65)
    lantern(m, o + V(-1.9, 2.48, -half_l + 0.25))
    lantern(m, o + V(1.9, 2.48, -half_l + 0.25))

    # Ship wheel at aft helm
    helm = o + V(0.0, 0.96, aft_z + 1.1)
    m.box(helm + up * 0.48, (0.28, 0.96, 0.34), 44, 0.4)
    wheel_c = helm + V(0.0, 1.08, 0.24)
    m.ball(wheel_c, (0.62, 0.62, 0.09), 44, 0.55, n=25)
    m.ball(wheel_c + V(0, 0, 0.06), (0.14, 0.14, 0.12), 48)
    for sp in range(8):
        a = sp * pi / 4
        m.rod(wheel_c, wheel_c + V(0.74 * cos(a), 0.74 * sin(a), 0.0), 0.028, 44, 0.5, 6)

    # Mainmast, crow's nest, yardarm, rigging shrouds, and limp/full sail
    mast_o = o + V(0.0, 0.0, -3.4)
    m.rod(mast_o, mast_o + up * 12.6, 0.34, 44, 0.35, 14)
    for band_y in (1.6, 3.8, 6.2, 8.6):
        m.shape(mast_o, [0.35, 0.38, 0.35], [band_y - 0.08, band_y, band_y + 0.08], 35, n=15)
    # Lantern mounted on mast
    m.box(mast_o + V(0.0, 2.95, 0.45), (0.10, 0.10, 0.44), 35)
    lantern(m, mast_o + V(0.0, 2.58, 0.66))

    # Yardarm + sail
    yard_y = 6.7
    m.rod(mast_o + V(-3.8, yard_y, 0.25), mast_o + V(3.8, yard_y, 0.25), 0.13, 44, 0.4, 10)
    if sail == "full":
        # Billowing sail sheets
        for j in range(9):
            sy = yard_y - 0.35 - j * 0.42
            bulge = 0.75 * sin(pi * (j + 1) / 10)
            m.box(mast_o + V(0.0, sy, 0.32 + bulge), (6.4, 0.46, 0.12), 31, 0.1)
    else:
        # Becalmed doldrums: limp furled canvas hanging slack along the yardarm
        for i in range(9):
            sx = -3.1 + i * 0.775
            sag = 0.26 + 0.22 * (1.0 - (sx / 3.4) ** 2) + 0.08 * sin(i * 2.1)
            m.ball(mast_o + V(sx, yard_y - sag, 0.34), (0.56, 0.28 + 0.12 * (i % 2), 0.30), 31, 0.05, n=12, m=8)
        # Limp lower corner drapes
        for sx in (-2.5, 2.5):
            m.rod(mast_o + V(sx, yard_y - 0.3, 0.32), mast_o + V(sx * 0.92, yard_y - 1.45, 0.45), 0.09, 31, 0, 8)

    # Rigging shrouds & stays
    for side in (-1, 1):
        for rz in (-4.8, -3.4, -2.0):
            m.rod(o + V(side * (half_w - 0.1), 1.15, rz), mast_o + V(side * 0.24, 9.8, 0.0), 0.026, 31, 0, 6)
        m.rod(mast_o + V(side * 3.5, yard_y, 0.25), o + V(side * (half_w - 0.2), 1.18, 2.8), 0.022, 31, 0, 6)
    m.rod(mast_o + up * 10.6, o + V(0.0, 1.25, half_l - 0.4), 0.030, 31, 0, 6)

    # Central cargo hatch
    box(0.0, 0.22, 2.4, 2.6, 0.44, 2.4, 44, 0.25)
    for plank_i in range(-2, 3):
        box(plank_i * 0.48, 0.46, 2.4, 0.44, 0.08, 2.25, 44, 0.55 + plank_i * 0.08)

    # Period 1600s deck props: water casks/barrels, crates, coiled ropes, buckets
    for bx, bz, sc in ((-3.1, -1.8, 1.0), (-2.9, -0.7, 0.92), (3.1, -1.4, 1.0), (2.9, 1.8, 0.95)):
        _barrel(m, o + V(bx, 0.0, bz), sc)
    _crate(m, o + V(-2.9, 0.0, 2.2), (0.95, 0.72, 0.85), yaw=0.18)
    _crate(m, o + V(-2.7, 0.72, 2.25), (0.66, 0.54, 0.66), yaw=-0.25)
    _crate(m, o + V(3.0, 0.0, 0.4), (0.88, 0.68, 0.88), yaw=-0.12)
    _coil(m, o + V(1.6, 0.0, -2.5), 0.34)
    _coil(m, o + V(-1.8, 0.0, 0.4), 0.30)
    _bucket(m, o + V(2.1, 0.0, 2.9))
    _bucket(m, o + V(-1.9, 0.0, -2.4))


def open_sea(m, offset=0.0, snow=False, time_of_day="dusk", sea_state="calm", sail="furled"):
    """Open-sea 1600s sailing ship environment: animated water plane + ship deck."""
    x_axis = np.linspace(offset - 85.0, offset + 85.0, 81)
    z_axis = np.linspace(-85.0, 85.0, 81)
    amp = 0.0 if sea_state == "calm" else 0.35 if sea_state == "swell" else 1.15
    x_grid, z_grid = np.meshgrid(x_axis, z_axis)
    if amp > 0.0:
        y_grid = -1.65 + amp * np.sin((x_grid - offset) * 0.18 + z_grid * 0.12)
    else:
        y_grid = np.full_like(x_grid, -1.65)
    q = np.stack((x_grid, y_grid, z_grid), 2)
    v_state = 0.0 if sea_state == "calm" else 0.5 if sea_state == "swell" else 1.0
    m.add(q, 26, v_state)
    ship_deck(m, V(offset, 0.0, 0.0), sail=sail, sea_state=sea_state)
