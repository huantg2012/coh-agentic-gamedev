"""Tileable shell growth, patina, sailcloth and damp organic hide."""

import bpy
import numpy as np
import firing
from forming import rgb, coat

NACRE = "Basin/Nacre"
BRONZE = "Basin/Verdigris"
CORD = "Basin/Flax"
KELP = "Basin/Tide"
EYES = "Basin/Beacon"
FAMILIES = (NACRE, BRONZE, CORD, KELP)


def dye(mat, name, stage):
    if mat in ("BearerSkin", "Skin"):
        return (1.21, 1.16, 1.13) if mat == "Skin" else (1.10, 1.14, 1.22)
    if "Rope" in mat or "sash" in name or "band" in name:
        return 1.19, 0.86, 0.59
    if stage == 5:
        return 0.51, 0.66, 0.82
    if "Nail" in mat or "Claw" in mat:
        return 0.91, 1.12, 1.13
    return 0.87, 0.93, 1.0


def patina(name, size):
    rng = np.random.default_rng(87257 + FAMILIES.index(name))
    v, u = np.indices((size, size), dtype=np.float32) / size

    def noise(n, m=None):
        m = n if m is None else m
        cells = rng.random((m, n))
        i, j = (u * n).astype(int), (v * m).astype(int)
        f = firing.fade(u * n - i)
        g = firing.fade(v * m - j)
        a = cells[j, i] * (1 - f) + cells[j, (i + 1) % n] * f
        b = cells[(j + 1) % m, i] * (1 - f) + cells[(j + 1) % m, (i + 1) % n] * f
        return a * (1 - g) + b * g

    def palette(r, g, b):
        return np.stack((r, g, b), axis=-1)

    tau = 2 * np.pi
    bloom = 0.49 * noise(5) + 0.27 * noise(12) + 0.17 * noise(29) + 0.07 * noise(57)
    grit = noise(126)
    pores = noise(211)
    tooth = rng.random(u.shape)
    pit = firing.fade((0.34 - 0.71 * grit - 0.29 * pores) / 0.21)
    w = 0.13 * tooth + 0.25 * pores + 0.21 * grit + 0.41 * bloom
    if name == NACRE:
        phase = tau * (7 * v + 1.13 * bloom + 0.16 * np.sin(tau * u * 3) + 0.03 * grit)
        terrace = 0.5 + 0.5 * np.sin(phase)
        threads = noise(130, 17)
        line = 0.5 + 0.5 * np.sin(phase * 7 + threads)
        h = 0.46 * terrace + 0.13 * line + 0.24 * threads + 0.32 * w - 0.47 * pit
        c = 0.71 + 0.36 * w + 0.09 * terrace + 0.11 * line - 0.35 * pit
        iris = np.sin(phase * 2.0 + 3.8 * w) * 0.058
        albedo = palette(c + iris, c - 0.021, c - iris)
        rough = 0.19 + 0.33 * w + 0.21 * pit + 0.12 * threads
        metal = 0.12 + 0.06 * line
    elif name == BRONZE:
        oxide = firing.fade((bloom + 0.12 * grit + 0.07 * tooth - 0.54) / 0.16)
        score = firing.fade((noise(47, 170) - 0.74) / 0.20)
        h = 0.64 * w + 0.16 * grit - 0.8 * pit + 0.11 * oxide - 0.12 * score
        c = 0.69 + 0.26 * w + 0.21 * tooth - 0.38 * pit
        albedo = palette(c - 0.42 * oxide, c - 0.14 * (1 - oxide), c - 0.25 * (1 - oxide))
        metal = 0.73 - 0.57 * oxide - 0.18 * pit
        rough = 0.22 + 0.31 * w + 0.28 * oxide
    elif name == CORD:
        a = np.sin(tau * (u * 76 + bloom * 0.26))
        b = np.sin(tau * (v * 77 + 0.1 * grit))
        thread = noise(194, 7)
        h = 0.31 * thread + 0.46 * w + 0.17 * a + 0.21 * b + 0.07 * a * b
        c = 0.56 + 0.51 * w + 0.21 * thread + 0.08 * a * b - 0.21 * pit
        albedo = palette(c, c - 0.03, c - 0.06)
        metal = 0.04 * grit
        rough = 0.81 + 0.13 * thread
    else:
        layer = noise(167, 28)
        lines = 0.5 + 0.5 * np.sin(tau * (21 * u + 6 * v + bloom * 1.9 + 0.12 * grit))
        h = 0.54 * w + 0.36 * layer - 0.39 * pit + 0.16 * lines
        c = 0.71 + 0.39 * w + 0.22 * layer - 0.43 * pit - 0.19 * lines
        albedo = palette(c - 0.049 * layer, c - 0.023, c - 0.011 * w)
        metal = 0.08 * pores
        rough = 0.28 + 0.3 * layer + 0.11 * w
    return firing.material_images(name, size, albedo, h, rough, metal)


def finish(resolution):
    firing.surfaces(resolution, FAMILIES, patina)
    for name, colour in (("BearerLumen", "ffbb83"), ("ChoirPearl", "82efed"), (EYES, "d2ebd4")):
        if name not in bpy.data.materials:
            continue
        node = coat(name).node_tree.nodes["Principled BSDF"]
        node.inputs["Emission Color"].default_value = (*rgb(colour), 1.0)
        node.inputs["Emission Strength"].default_value = 0.68 if name == EYES else 1.71
        node.inputs["Roughness"].default_value = 0.19
