"""Author seamless physical surface fields in the UV coordinates of cut pieces.
The cracked dye and exposed undyed leather share one distance field. A separate
height field supplies the warp, weft and burnished edges of the raincoat.
"""

from workbench import *
import OpenImageIO as oiio


def clamp(a):
    return np.clip(a, 0, 1)


def step(a, b, x):
    s = clamp((x - a) / (b - a))
    return s * s * (3 - 2 * s)


def color(c):
    return np.asarray(list(bytes.fromhex(c)), dtype=np.float32)


def encode(path, pixels, quality=95):
    h, w, channels = pixels.shape
    desc = oiio.ImageSpec(w, h, channels, oiio.UINT8)
    desc.attribute("CompressionQuality", quality)
    desc.attribute("jpeg:subsampling", "4:4:4")
    dest = oiio.ImageOutput.create(str(path))
    block = np.ascontiguousarray(np.clip(pixels[::-1] + 0.5, 0, 255), dtype=np.uint8)
    if not (dest.open(str(path), desc) and dest.write_image(block) and dest.close()):
        raise OSError(dest.geterror())
    tex = bpy.data.images.load(str(path))
    if "dye" not in path.stem:
        tex.colorspace_settings.name = "Non-Color"
    tex.pack()
    return tex


def finish(directory, key, base, rough, depth, met=0.0, strength=1):
    x = (np.roll(depth, 1, axis=1) - np.roll(depth, -1, axis=1)) * strength
    y = (np.roll(depth, 1, axis=0) - np.roll(depth, -1, axis=0)) * strength
    unit = 1 / np.sqrt(x * x + y * y + 1)
    normal = np.stack([unit * x, unit * y, unit], axis=2)
    packed = np.stack([np.ones_like(rough), clamp(rough), np.zeros_like(rough) + met], axis=2)
    return [
        encode(directory / (key + "-dye.jpg"), base, 94),
        encode(directory / (key + "-response.jpg"), packed * 255, 86),
        encode(directory / (key + "-normal.jpg"), 127.5 + 127.5 * normal, 96),
    ]


class Grain:
    def __init__(self, side, seed):
        self.rng = np.random.default_rng(seed)
        self.side = side
        self.v, self.u = np.mgrid[:side, :side].astype(np.float32) / side

    def noise(self, n, m=None, x=None, y=None):
        if m is None:
            m = n
        u = (self.u if x is None else x) * n
        v = (self.v if y is None else y) * m
        i = np.floor(u).astype(np.int32)
        j = np.floor(v).astype(np.int32)
        a = step(0, 1, u - i)
        b = step(0, 1, v - j)
        n0 = self.rng.random((m, n), dtype=np.float32) * 2 - 1
        return np.float32(
            (1 - b) * ((1 - a) * n0[j % m, i % n] + a * n0[j % m, (i + 1) % n])
            + b * ((1 - a) * n0[(j + 1) % m, i % n] + a * n0[(j + 1) % m, (i + 1) % n])
        )

    def cells(self, n, m, x, y):
        point = self.rng.random((m, n, 2), dtype=np.float32)
        x = x * n
        y = y * m
        i = np.floor(x).astype(np.int32)
        j = np.floor(y).astype(np.int32)
        d1 = np.full_like(x, 10.0)
        d2 = d1.copy()
        for u in [-1, 0, 1]:
            for v in [-1, 0, 1]:
                p = point[(j + v) % m, (i + u) % n]
                dx = np.float32(x - i - u) - p[:, :, 0]
                dy = np.float32(y - j - v) - p[:, :, 1]
                dist = dx * dx + dy * dy
                d2 = np.minimum(d2, np.maximum(dist, d1))
                d1 = np.minimum(dist, d1)
        return np.sqrt(d2) - np.sqrt(d1)

    def jitter(self):
        return (
            0.0122 * self.noise(8)
            + 0.0023 * self.noise(31)
            + 0.0016 * self.noise(89)
            + 0.00052 * self.noise(250)
        )

    def dust(self):
        return self.rng.standard_normal(self.u.shape, dtype=np.float32)


def leather(directory):
    g = Grain(768, 48315)
    n = g.noise
    u = g.u
    v = g.v
    x = u + g.jitter()
    y = v + g.jitter()
    flakes = g.cells(13, 11, x, y)
    cells = g.cells(73, 91, x, y)
    pore = g.cells(149, 196, u + 0.16 * g.jitter(), v + 0.16 * g.jitter())
    strip = n(33, 127, x, y)
    dust = g.dust()
    stain = 0.61 * n(5) + 0.31 * n(15) + 0.17 * n(58)
    finish_loss = n(6) + 0.71 * n(23) + 0.36 * n(132) + 0.11 * dust
    wear = step(0.63, 1.16, finish_loss)
    wrinkle = n(38, 192, x, y)
    line = step(0.07, 0.005, flakes)
    crack = step(0.037, 0, flakes) * step(0.12, 0.6, finish_loss + 0.3 * n(41))
    pits = step(-1.56, -2.64, dust) * step(-0.19, 0.34, n(9))
    fine = step(0.37, 0.04, cells)
    crest = step(0, 0.08, flakes) * step(0.16, 0.04, flakes)
    islands = clamp(0.6 * wear + 0.64 * step(0.82, 0.98, n(41)) + 0.54 * step(1.52, 1.89, finish_loss))
    # Broken, worn through creases expose warm flesh-colored leather. Cool
    # darks survive in the same grooves on the less travelled inner panels.
    dye = color("4d3c36") + (0.18 * stain[..., None] + 0.052 * strip[..., None]) * color("554338")
    depth = 0.031 * dust + 0.028 * n(287) + 0.071 * strip - 0.183 * fine - 0.058 * line
    depth -= 0.069 * step(0.22, 0.01, pore) + 0.16 * pits + 0.19 * crack + 0.074 * wrinkle + 0.099 * islands
    value = 3.26 * dust + 3.7 * n(185) + 3 * strip - 4.3 * fine - 5 * line + 7.7 * wrinkle
    dye += value[..., None]
    dye += (0.19 * crest * wear + 0.145 * islands + 0.68 * crack + 0.25 * pits)[..., None] * color("915a37")
    rough = 0.543 + 0.076 * strip + 0.067 * dust - 0.086 * stain + 0.114 * wear + 0.068 * pits - 0.073 * n(19)
    return finish(directory, "hide", dye, np.clip(rough, 0.265, 0.86), depth, strength=1.36)


def oil(directory):
    g = Grain(896, 3164)
    n = g.noise
    x = g.u + g.jitter() * 0.4
    y = g.v + g.jitter() * 0.33
    chip = g.cells(21, 23, g.u + g.jitter(), g.v + g.jitter())
    dried = 0.64 * n(4) + 0.31 * n(12) + 0.26 * n(52)
    dust = g.dust()
    spots = step(0.087, 0.01, chip) * step(0.19, 0.87, n(8) + n(35) * 0.54 + n(89) * 0.36 + dust * 0.14)
    wet = step(-0.38, 0.69, dried + 0.35 * n(32))
    # One-over-one duck canvas; the perpendicular fibres have distinct highlights.
    a = tau * 88 * (x + 0.00033 * n(136, 52))
    b = tau * 91 * (y + 0.00027 * n(48, 148))
    warp = np.cos(a)
    weft = np.cos(b)
    basket = np.maximum(warp * warp + 0.54 * weft * warp, weft * weft - 0.54 * weft * warp)
    channel = np.minimum(abs(warp), abs(weft))
    seam = step(1.31, 1.6, dust) * step(0.65, 1, n(48)) * 0.55
    yarn = 0.21 * n(192, 34) + 0.14 * n(82, 225) + 0.09 * n(241, 61) + 0.11 * dust
    pilling = step(0.85, 1.31, n(42) + 0.39 * n(135) + 0.28 * dust) * step(0.28, 0.82, n(10))
    height = 0.138 * basket + 0.068 * channel + 0.217 * yarn + 0.158 * pilling - 0.31 * spots + 0.074 * n(62)
    dye = (
        color("293f4a")
        + (10 * basket + 9 * channel - 13 + 19 * yarn + 3 * dust - 14 * dried - 5 * wet)[..., None]
    )
    dye += color("ae7e38") * (0.525 * spots + 0.36 * seam + 0.43 * pilling)[..., None]
    response = 0.81 - 0.24 * wet + 0.13 * yarn - 0.065 * channel + 0.215 * spots + 0.083 * n(95)
    return finish(directory, "oilcloth", dye, np.clip(response, 0.28, 0.9), height, strength=1.45)


def snaps(directory):
    g = Grain(320, 1051)
    n = g.noise
    corrosion = step(0.27, 0.94, 0.58 * n(6) + 0.41 * n(21) + 0.31 * n(45) + 0.19 * g.dust())
    dye = color("d6a568") + (0.41 * n(16) + 0.21 * n(30) + 0.09 * g.dust())[..., None] * color("8f6931")
    dye -= corrosion[..., None] * color("976947")
    rough = 0.36 + 0.3 * corrosion + 0.095 * n(27)
    return finish(
        directory,
        "snaps",
        dye,
        rough,
        0.06 * n(112) - 0.32 * corrosion + 0.02 * g.dust(),
        met=0.92 - 0.5 * corrosion,
    )
