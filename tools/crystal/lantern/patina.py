"""Author UV-space PBR maps with Blender's bundled NumPy and OpenImageIO.

The metal blank is unrolled in form.py. Wear is deposited on its real folds,
not painted on a projection of the assembled lamp. All maps are packed before
export, so neither Blender nor glTF needs an external shader or an HDR file.
"""

from pathlib import Path

import bpy
import numpy as np
import OpenImageIO as io

F = np.float32


def sat(x):
    return np.clip(x, 0.0, 1.0)


def smooth(a, b, x):
    t = sat((x - a) / (b - a))
    return t * t * (3.0 - 2.0 * t)


def mix(x, y, w):
    return x + (y - x) * w


def tint(base, row, w):
    return mix(base, np.asarray(row, dtype=F), w[..., None])


def save(root, key, a, q=90):
    """Images are evaluated from the bottom of a UV island; files start at the top."""
    suffix = ".png" if a.shape[-1] == 4 or q == 0 else ".jpg"
    path = str(root / (key + suffix))
    h, w, c = a.shape
    pixels = np.ascontiguousarray(np.clip(a[::-1] + 0.5, 0, 255), dtype=np.uint8)
    spec = io.ImageSpec(w, h, c, io.UINT8)
    if suffix == ".jpg":
        spec.attribute("CompressionQuality", q)
        spec.attribute("jpeg:subsampling", "4:4:4")
    out = io.ImageOutput.create(path)
    assert out.open(path, spec), out.geterror()
    assert out.write_image(pixels), out.geterror()
    assert out.close(), out.geterror()
    return path


def normal(height, scale):
    du, dv = map(F, scale)
    x = (np.roll(height, 1, axis=1) - np.roll(height, -1, axis=1)) * du
    y = (np.roll(height, 1, axis=0) - np.roll(height, -1, axis=0)) * dv
    n = np.stack([x, y, np.ones_like(x)], axis=2)
    n /= np.sqrt(np.sum(n * n, axis=2))[..., None]
    return n * 127.5 + 127.5


class Field:
    def __init__(self, w, h, seed):
        self.w, self.h = w, h
        self.rand = np.random.default_rng(seed)
        self.u = (np.arange(w, dtype=F)[None, :] + 0.5) / w
        self.v = (np.arange(h, dtype=F)[:, None] + 0.5) / h

    def noise(self, n, m=None):
        """Periodic value noise, separably sampled to bound temporary memory."""
        if m is None:
            m = round(n * self.h / self.w)
        data = self.rand.random((m, n), dtype=F)
        x = self.u[0] * n
        y = self.v[:, 0] * m
        i = x.astype(np.int32)
        j = y.astype(np.int32)
        fx = smooth(0.0, 1.0, x - np.floor(x))
        fy = smooth(0.0, 1.0, y - np.floor(y))
        half = mix(data[:, i % n], data[:, (i + 1) % n], fx[None, :])
        return mix(half[j % m, :], half[(j + 1) % m, :], fy[:, None])

    def scuffs(self, count, minimum=4, maximum=89):
        """Taper and occasionally branch the lost enamel along each nick."""
        out = np.zeros((self.h, self.w), dtype=F)
        for _ in range(count):
            n = int(minimum + (maximum - minimum) * self.rand.random() ** 3)
            a = self.rand.uniform(-np.pi, np.pi)
            x0 = self.rand.integers(0, self.w)
            y0 = self.rand.integers(0, self.h)
            # A proportion of the abrasions follow the turned metal's circumference.
            if self.rand.random() < 0.28:
                a *= 0.094
            t = np.linspace(0, n, 2 * n, dtype=F)
            bend = self.rand.uniform(-0.058, 0.058)
            wiggle = np.sin(t * 0.34) * self.rand.uniform(0.03, 0.72)
            ox = np.cos(a) * t + wiggle
            oy = np.sin(a) * t + bend * t**2 / n
            x = np.floor(ox).astype(np.int32)
            y = np.floor(oy).astype(np.int32)
            w = (np.sin((t + 0.01) / (n + 0.02) * np.pi) ** 0.48) * self.rand.uniform(0.27, 1)
            # Preserve a faint, continuous groove beneath the brightest nick.
            for i, j in ((0, 0), (1, 0), (0, 1), (1, 1)):
                fade = sat(1.13 - np.hypot(x + i - ox, y + j - oy))
                np.maximum.at(out, ((y0 + y + j) % self.h, (x0 + x + i) % self.w), w * fade)
        return out

    def flecks(self, count, size):
        out = np.zeros((self.h, self.w), dtype=F)
        x = self.rand.integers(0, self.w, count)
        y = self.rand.integers(0, self.h, count)
        r = 0.4 + self.rand.random(count, dtype=F) ** 4 * size
        for j in range(-size, size + 1):
            for i in range(-size, size + 1):
                v = sat(r - np.hypot(i, j) + 0.36)
                np.maximum.at(out, ((y + j) % self.h, (x + i) % self.w), v)
        return out


def surface(root, kind, atlas=None):
    if kind == "Iron":
        t = Field(1280, 2688, 985633)
    elif kind == "Brass":
        t = Field(512, 512, 6004)
    else:
        t = Field(512, 384, 235268)
    low = t.noise(12)
    mid = t.noise(47)
    fine = t.noise(177)
    sand = t.noise(t.w // 2)
    grain = t.rand.random((t.h, t.w), dtype=F)
    spots = t.flecks(round(t.w * t.h * 0.00173), 3)
    scrape = t.scuffs(round(t.w * t.h * 0.0016), 4, 61 if kind == "Iron" else 49)
    mottled = F(0.43) * low + 0.27 * mid + 0.18 * fine + 0.12 * grain
    if kind == "Grip":
        craze = t.noise(39, 102)
        grain_map = abs(craze - 0.5) + 0.38 * sand + 0.17 * grain
        crease = smooth(0.57, 0.72, grain_map)
        rubbed = sat(0.47 * scrape + 0.31 * spots + 0.87 * smooth(0.65, 0.81, mottled))
        base = np.array([42, 32, 28], dtype=F)
        colour = base * (0.48 + 1.03 * mottled + 0.29 * grain - 0.38 * crease)[..., None]
        colour = tint(colour, [126, 86, 58], rubbed)
        rough = sat(0.58 + 0.14 * mid - 0.16 * rubbed - 0.12 * crease)
        metal = 0.011 + grain * 0.005
        height = 0.11 * craze + 0.067 * grain + 0.014 * low - 0.09 * crease - 0.21 * scrape
    elif kind == "Brass":
        patent = smooth(0.52, 0.83, mottled + 0.09 * scrape)
        oxide = smooth(0.52, 0.79, 0.38 * low + 0.22 * mid + 0.4 * sand)
        corrosion = smooth(0.65, 0.76, 0.32 * fine + 0.34 * low + 0.34 * mid)
        rubbed = sat(0.85 * scrape + 0.44 * spots + 0.65 * patent)
        colour = np.array([89, 62, 39], dtype=F) * (0.57 + 0.64 * mottled + 0.28 * grain)[..., None]
        colour = tint(colour, [60, 44, 35], oxide * 0.81)
        colour = tint(colour, [39, 86, 73], corrosion * 0.78)
        colour = tint(colour, [191, 136, 82], rubbed)
        metal = sat(0.74 + 0.15 * rubbed - 0.38 * oxide - 0.42 * corrosion)
        rough = sat(0.41 - 0.09 * rubbed + 0.23 * oxide + 0.07 * grain)
        height = 0.029 * grain + 0.042 * sand - 0.06 * spots - 0.09 * scrape + 0.04 * oxide
    else:
        assert atlas is not None
        # Wear follows the developed length of every rolled edge. Break up
        # constant-width lines with exposed islands of plating and dark nicks.
        pos = t.v * atlas.length
        rim = np.zeros_like(pos)
        gutter = np.zeros_like(pos)
        for h, w in atlas.lines:
            dist = abs(pos - h)
            v = (np.exp(-((dist / 0.39) ** 2)) * 0.61 + np.exp(-((dist / 1.48) ** 2)) * 0.63) * abs(w)
            if w > 0:
                rim = np.maximum(rim, v)
            else:
                gutter = np.maximum(gutter, v)
        coast = np.abs(0.59 * mid + 0.21 * low + 0.12 * fine + 0.08 * sand - 0.48)
        checked = (1.0 - smooth(0.006, 0.036, coast)) * smooth(
            0.48, 0.83, 0.65 * fine + 0.23 * low + 0.12 * sand
        )
        edge = sat(rim * (0.03 + 1.19 * smooth(0.24, 0.67, 0.4 * fine + 0.29 * grain + 0.31 * low)))
        cloudy = 0.33 * low + 0.25 * mid + 0.23 * fine + 0.19 * sand
        bloom = smooth(0.65, 0.85, cloudy + 0.37 * edge + 0.25 * spots + 0.23 * checked)
        lost = sat(0.84 * scrape + 0.43 * spots + 0.66 * checked + 0.76 * edge)
        pits = sat(spots * 0.31 + smooth(0.69, 0.85, 0.46 * grain + 0.37 * sand + 0.17 * low) * 0.67)
        pigment = 0.35 + 0.64 * mottled + 0.27 * grain + 0.13 * sand - 0.32 * pits - 0.54 * gutter
        colour = np.array([66, 67, 70], dtype=F) * pigment[..., None]
        colour = tint(colour, [54, 38, 28], smooth(0.3, 0.64, mid) * 0.37)
        colour = tint(colour, [109, 62, 34], bloom * 0.78)
        colour = tint(colour, [190, 121, 71], lost * (0.39 + 0.48 * grain))
        colour = tint(colour, [218, 158, 104], edge * smooth(0.63, 0.87, grain) * 0.73)
        metal = sat(0.53 + 0.14 * lost - 0.32 * bloom - 0.15 * pits + 0.076 * mid)
        rough = np.clip(
            0.53 + 0.12 * grain + 0.08 * pits - 0.16 * lost - 0.14 * edge + 0.16 * bloom - 0.07 * low,
            0.23,
            0.81,
        )
        height = (
            0.13 * mid
            + 0.033 * fine
            + 0.042 * sand
            + 0.041 * grain
            - 0.064 * scrape
            - 0.087 * checked
            - 0.047 * pits
            - 0.052 * bloom
        )
    maps = {}
    maps["colour"] = save(root, kind + "-colour", colour, 89)
    maps["normal"] = save(root, kind + "-relief", normal(height, (1.27, 1.48)), 87)
    maps["packed"] = save(
        root, kind + "-response", np.stack([np.ones_like(rough), rough, metal], axis=2) * 255, 79
    )
    return maps


def glass(root):
    f = Field(1024, 320, 74191)
    u, v = f.u, f.v
    low = f.noise(23, 13)
    grain = f.noise(162, 63)
    ripples = f.noise(138, 9)
    dust = f.flecks(1017, 2)
    scratches = f.scuffs(209, 2, 68)
    smoke = (1 - smooth(0.045, 0.29, v + low * 0.108)) + smooth(0.86, 1.02, v + grain * 0.061)
    fog = smooth(0.39, 0.86, 0.61 * ripples + 0.25 * low + 0.14 * grain)
    # Thin soot at the two glass seats, a cloudy wiping streak and short,
    # scuffed glints. Keep the flame visible through both walls of the globe.
    cold = np.exp(-(((u - 0.343 - 0.019 * low - 0.021 * v) / 0.011) ** 2)) * smooth(
        0.22, 0.73, ripples + grain * 0.26
    )
    cold += 0.41 * np.exp(-(((u - 0.181 - 0.009 * low + 0.015 * v) / 0.004) ** 2))
    cold *= 1 - smooth(0.26, 0.51, v)
    flaws = sat(0.68 * scratches + 0.31 * dust + 0.135 * fog + 0.74 * cold)
    alpha = np.clip(0.087 + 0.077 * low + 0.27 * smoke + 0.46 * flaws, 0.05, 0.81)
    tinting = tint(np.array([55, 36, 22], dtype=F), [18, 13, 10], sat(0.77 * smoke + 0.41 * fog))
    tinting = tint(tinting, [166, 207, 223], sat(cold))
    tinting = tint(tinting, [252, 218, 164], sat(0.71 * dust + 0.87 * scratches))
    tex = np.concatenate([tinting, 255 * alpha[..., None]], axis=2)
    # Amber reflections in disturbed glass become strongest at the burner.
    warm = sat(np.exp(-(((v - 0.696) / 0.36) ** 2)) * (0.51 + 0.21 * fog + 0.31 * low + 0.52 * flaws))
    emission = warm[..., None] * np.array([212, 91, 16], dtype=F)
    emission = tint(emission, [131, 164, 184], sat(0.64 * cold))
    emission = tint(emission, [253, 153, 48], sat((dust * 0.6 + scratches * 0.46) * warm))
    normalmap = normal(
        0.025 * low + 0.016 * grain + 0.009 * ripples - 0.041 * scratches - 0.022 * dust, (0.88, 1.13)
    )
    # The last 160 rows are reserved for the light between flame and glass.
    y = (np.arange(160, dtype=F)[:, None] + 0.5) / 160
    x = abs(u - 0.5) * 2
    dist = (x * 1.17) ** 2 + ((y - 0.659) * 1.72) ** 2
    hotedge = (1 - smooth(0.68, 1.0, x)) * smooth(0.03, 0.31, y) * (1 - smooth(0.89, 0.998, y))
    mist = f.noise(27, 12)[:160]
    a = 0.315 * np.exp(-dist * 1.22) * hotedge * (0.88 + 0.24 * mist)
    mantle = np.zeros((160, f.w, 4), dtype=F)
    mantle[..., 3] = a * 255
    hot = tint(np.array([255, 126, 26], dtype=F), [172, 47, 3], sat(dist * 0.78))
    flat = np.zeros_like(hot)
    flat[:] = [127, 127, 255]
    tex = np.concatenate([tex, mantle])
    emission = np.concatenate([emission, hot])
    normalmap = np.concatenate([normalmap, flat])
    # Only the glass reflects light. Pure black metal gives zero diffuse
    # and specular contributions to the glowing air underneath it.
    response = np.full_like(emission, 255)
    response[:320, :, 1] = 255 * (0.145 + 0.091 * fog + 0.14 * smoke)
    response[:320, :, 2] = 0
    return {
        "colour": save(root, "Globe-dust", tex),
        "normal": save(root, "Globe-pits", normalmap, 95),
        "packed": save(root, "Globe-response", response, 88),
        "emission": save(root, "Globe-scatter", emission, 94),
    }


def flame(root):
    f = Field(256, 256, 2690)
    u, v = f.u, f.v
    twist = 0.5 + 0.5 * np.sin(19 * u + 4 * np.sin(7 * v))
    flow = f.noise(13, 4)
    core = smooth(0.017, 0.64, v + 0.29 * twist - 0.23 * flow) * (1 - smooth(0.77, 0.99, v))
    bright = core * (0.33 + 0.67 * smooth(0.18, 0.72, 0.68 * twist + 0.32 * flow))
    flame = tint(np.array([243, 57, 1], dtype=F), [255, 130, 12], sat(core))
    flame = tint(flame, [255, 239, 125], sat(bright**1.8))
    return {"emission": save(root, "Wick-fire", flame, 0)}


def finish(atlas, out):
    maps = Path(out) / "maps"
    maps.mkdir(parents=True, exist_ok=True)
    result = {}
    for kind in ("Iron", "Brass", "Grip", "Glass", "Wick"):
        if kind == "Glass":
            images = glass(maps)
        elif kind == "Wick":
            images = flame(maps)
        else:
            images = surface(maps, kind, atlas)
        print("Packed", kind)
        m = bpy.data.materials.new(kind)
        m.use_nodes = True
        m.use_backface_culling = True
        nodes = m.node_tree.nodes
        links = m.node_tree.links
        b = nodes.get("Principled BSDF")

        def image(key, position, data=False, nodes=nodes, images=images):
            node = nodes.new("ShaderNodeTexImage")
            node.location = position
            node.image = bpy.data.images.load(images[key], check_existing=True)
            if data:
                node.image.colorspace_settings.name = "Non-Color"
            node.image.pack()
            return node

        if "colour" in images:
            albedo = image("colour", (-510, 370))
            links.new(albedo.outputs["Color"], b.inputs["Base Color"])
            if kind == "Glass":
                m.surface_render_method = "BLENDED"
                links.new(albedo.outputs["Alpha"], b.inputs["Alpha"])
                b.inputs["IOR"].default_value = 1.48
        if "packed" in images:
            packed = image("packed", (-580, 0), True)
            split = nodes.new("ShaderNodeSeparateColor")
            split.mode = "RGB"
            split.location = (-270, 0)
            links.new(packed.outputs["Color"], split.inputs[0])
            links.new(split.outputs[1], b.inputs["Roughness"])
            links.new(split.outputs[2], b.inputs["Metallic"])
        if "normal" in images:
            bumps = image("normal", (-580, -320), True)
            nm = nodes.new("ShaderNodeNormalMap")
            nm.location = (-270, -308)
            links.new(bumps.outputs["Color"], nm.inputs["Color"])
            links.new(nm.outputs[0], b.inputs["Normal"])
        if "emission" in images:
            em = image("emission", (-540, -687))
            links.new(em.outputs["Color"], b.inputs["Emission Color"])
            b.inputs["Emission Strength"].default_value = 3.75 if kind == "Wick" else 1.35
            if kind == "Wick":
                b.inputs["Base Color"].default_value = (0.0, 0.0, 0.0, 1)
                b.inputs["Metallic"].default_value = 1.0
                b.inputs["Roughness"].default_value = 0.88
        result[kind] = m
    return result
