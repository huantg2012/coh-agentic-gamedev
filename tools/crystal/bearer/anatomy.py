"""Reform the CC0 human as one continuous bind surface, including each digit."""

from math import atan2, cos, pi, sin, tau
from pathlib import Path

import bpy
import casting as c
import numpy as np
from casting import UNIT, P, Y, Z, curve, frame, ramp, sat
from mathutils import Vector as V

H = {}
T = {}
parent = {}
source = {}
names = {}
sides = (("L", 1), ("R", -1))
digits = ("index", "middle", "ring", "little", "thumb")


# Joint landmarks in the two orthographic silhouettes. Right is the reaching arm.
def bone(name, base, tip, par=None, original=None):
    H[name] = V(base)
    T[name] = V(tip)
    parent[name] = par
    if original:
        names[original] = name


def skeleton():
    bone("Pelvis", P(310, 924, 414), P(307, 920, 369), None, "pelvis")
    bone("Spine", T["Pelvis"], P(305, 902, 320), "Pelvis", "spine")
    bone("Ribs", T["Spine"], P(297, 873, 274), "Spine", "ribs")
    bone("Thorax", T["Ribs"], P(292, 839, 224), "Ribs", "chest")
    bone("Nape", T["Thorax"], P(281, 779, 242), "Thorax", "neck")
    bone("Mask", T["Nape"], P(274, 703, 250), "Nape", "head")
    eye = P(276, 735, 246) + V((0.04, -1, -0.093)).normalized() * 76
    bone("Eye", eye, eye - Y * 11, "Mask")
    bone("Drum", P(352, 969, 338), P(413, 990, 137), "Thorax")
    bone("Harness", P(337, 931, 186), P(354, 955, 229), "Thorax")
    for side, s in sides:
        left = s > 0
        tag = "." + side
        arm = "Upper" + side
        palm = "Palm" + side
        bone(
            "Collar" + side,
            P(291 + 14 * s, 830, 242),
            P(376, 829, 246) if left else P(202, 859, 269),
            "Thorax",
            "clavicle" + tag,
        )
        bone(
            arm,
            T["Collar" + side],
            P(444, 888, 379) if left else P(162, 839, 403),
            "Collar" + side,
            "upper_arm" + tag,
        )
        bone("Fore" + side, T[arm], P(468, 816, 513) if left else P(119, 767, 565), arm, "forearm" + tag)
        bone(
            palm,
            T["Fore" + side],
            P(473, 808, 584) if left else P(126, 775, 646),
            "Fore" + side,
            "hand" + tag,
        )
        paths = (
            [
                [(456, 793, 581), (459, 788, 614), (454, 798, 640), (447, 813, 657)],
                [(469, 802, 585), (473, 799, 621), (467, 810, 647), (458, 824, 667)],
                [(482, 810, 584), (485, 811, 617), (479, 822, 641), (469, 836, 660)],
                [(493, 818, 581), (496, 822, 609), (492, 832, 631), (483, 845, 646)],
                [(456, 798, 550), (449, 780, 566), (446, 767, 591), (450, 765, 610)],
            ]
            if left
            else [
                [(144, 761, 643), (146, 765, 679), (151, 778, 707), (159, 793, 730)],
                [(132, 769, 648), (130, 775, 686), (136, 788, 720), (146, 804, 746)],
                [(118, 778, 647), (116, 786, 683), (123, 799, 714), (133, 816, 741)],
                [(107, 787, 642), (105, 795, 673), (110, 808, 700), (119, 822, 722)],
                [(136, 754, 604), (151, 746, 624), (163, 744, 653), (166, 754, 681)],
            ]
        )
        for d, path in zip(digits, paths):
            prev = palm
            for j in range(3):
                key = d.capitalize() + str(j + 1) + side
                bone(key, P(*path[j]), P(*path[j + 1]), prev, d + ".0" + str(j + 1) + tag)
                prev = key
        knee = P(412, 881, 607) if left else P(209, 852, 604)
        ankle = P(452, 954, 793) if left else P(193, 937, 793)
        bone("Thigh" + side, P(310 + s * 43, 925, 410), knee, "Pelvis", "thigh" + tag)
        bone("Shin" + side, knee, ankle, "Thigh" + side, "shin" + tag)
        shoe = ankle + V((s * 25, -72, -42))
        bone("Foot" + side, ankle, shoe, "Shin" + side, "foot" + tag)
        bone("Toe" + side, shoe, shoe + V((s * 14, -42, -8)), "Foot" + side, "toe" + tag)
        for region, d in [("Apron", -36), ("Flank", 0), ("Train", 42)]:
            p = P(309 + s * (36 if d else 65), 920 + d, 379)
            bone(region + side, p, p + V((s * 37, d, -193)), "Pelvis")
            if d:
                bone(
                    "Edge" + region + side, T[region + side], T[region + side] + V((0, 0, -85)), region + side
                )
        p = P(280 + s * 49, 725, 268)
        bone("Drip" + side, p, p - Z * 65, "Mask")
    bone("Lashing", P(416, 976, 191), P(416, 970, 288), "Drum")
    bone("Wake", P(370, 1040, 390), P(370, 1040, 471), "Drum")
    bone("BeltTail", P(283, 845, 400), P(288, 831, 492), "Pelvis")


def torso(p):
    # Bend the trunk around its own centre line; fan the ribs into the high
    # shoulder and carve the valleys before the smooth subdivision.
    x, y, h = p
    t = sat((h - 970) / 467)
    cx = 310 - 18 * t
    cy = 924 - 86 * t**1.61
    z = 435 + (h - 895) * (0.41 - 0.023 * t)
    w = curve(h, [(815, 0.43), (1004, 0.393), (1124, 0.408), (1294, 0.454), (1450, 0.436)])
    d = curve(h, [(890, 0.53), (1025, 0.548), (1230, 0.564), (1470, 0.52)])
    angle = atan2(abs(x), -y - 18)
    fold = sin((h - 1070) * 0.153 + 0.75 * cos(angle * 2.7) + angle * 2.86)
    cage = ramp(h, 1010, 1110) * ramp(h, 1410, 1240)
    rib = (2.57 * fold + 0.67 * cos(2 * fold)) * cage
    ribs = 1 + rib / 66
    outward = (y + 17) * d * ribs
    pitch = 0.15 + 0.65 * t
    q = V(
        (cx - 315 + x * w * ribs, cy - 940 + outward * cos(pitch), z + outward * sin(pitch) + x * 0.063 * t)
    )
    return q


def segment(old):
    name = names[old]
    a, b = source[old]
    u = (b - a).normalized()
    v = (T[name] - H[name]).normalized()
    cross = u.orthogonal().normalized()
    target = u.rotation_difference(v) @ cross
    if old.startswith(("hand", "forearm")):
        tag = "." + old[-1]
        sign = 1 if old[-1] == "L" else -1
        across = source["little.01" + tag][0] - source["index.01" + tag][0]
        cross = (across - u * across.dot(u)).normalized()
        width = V((sign * 0.91, 0.52, 0.06))
        target = (width - v * width.dot(v)).normalized()
    basis = (cross, u.cross(cross), target, v.cross(target))
    length = (b - a).length

    def deform(p):
        t = (p - a).dot(u) / length
        off = p - a - u * (length * t)
        ax, ay, x, y = basis
        xx, yy = off.dot(ax), off.dot(ay)
        r = max(0.1, off.length)
        angle = atan2(yy, xx)
        q = H[name].lerp(T[name], t)

        def radial(width, strength, folds=5):
            # Keep the base mesh's anatomical irregularity under the tendon ridges.
            ridges = sin(folds * angle + 0.91 * sin(t * 3.6)) * 0.057 + sin(3 * angle - t * 1.27) * 0.069
            k = (1 - strength) * 0.351 + strength * width / r
            return q + (x * xx + y * yy) * k * (1 + ridges)

        if old.startswith("upper_arm"):
            w = curve(t, [(-0.22, 22), (0.05, 24), (0.31, 17.8), (0.63, 13.5), (0.84, 11.4), (1, 14)])
            return radial(w, 0.47)
        if old.startswith("forearm"):
            w = curve(t, [(0, 13), (0.19, 15.3), (0.5, 10.45), (0.81, 8.32), (1, 12.62)])
            return radial(w, 0.60, 7)
        if old.startswith("thigh"):
            w = curve(t, [(0, 26), (0.23, 26), (0.8, 19.3), (1, 17.8)])
            return radial(w, 0.58)
        if old.startswith("shin"):
            w = curve(t, [(0, 17.7), (0.21, 18.4), (0.42, 15.8), (0.79, 9.7), (0.97, 14.9), (1.13, 14.0)])
            return radial(w, 0.71, 6)
        if old.startswith("hand"):
            width = 0.515 + 0.037 * sin(t * 3)
            # Widen the knuckles, slim the flat centre of the palm.
            return q + x * (xx * width) + y * (yy * 0.379)
        if old.startswith(digits):
            thumb = old.startswith("thumb")
            tip = ".03" in old
            pad = 1.12 - 0.23 * sin(sat(t) * pi) - (0.31 * ramp(t, 0.7, 1) if tip else 0)
            scale = (0.418 if thumb else 0.457) * pad
            return q + (x * xx + y * yy) * scale
        if old.startswith("clavicle"):
            return q + (x * xx + y * yy) * 0.411
        if old == "neck":
            return radial(34, 0.41)
        if old == "head":
            # The head is completely enclosed in the diving bell.
            return P(276, 735, 246) + V((p.x * 0.338, (p[1] + 19) * 0.32, (p[2] - 1629) * 0.345))
        raise KeyError(old)

    return deform


def foot(side, p):
    s = 1 if side == "L" else -1
    x, y, h = p
    width = (x - s * (148 + 0.029 * (11 - y))) * 0.522
    forward = (11 - y) * 0.566
    theta = 0.338 * s
    center = H["Foot" + side]
    return V(
        (
            center.x + width * cos(theta) + forward * sin(theta),
            center.y + width * sin(theta) - forward * cos(theta),
            max(0, (h - 0.81) * 0.637),
        )
    )


def build():
    path = Path(__file__).resolve().parents[3] / "docs/art/workshop/keeper-body-01/keeper-fit.blend"
    bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False, use_scripts=False)
    bpy.context.preferences.filepaths.save_version = 0
    scene = bpy.context.scene
    scene.render.fps = 30
    scene.name = "The Bearer"
    src = bpy.data.objects["Keeper rig"]
    body = next(o for o in scene.objects if o.type == "MESH")
    for b in src.data.bones:
        source[b.name] = (b.head_local * 1000, b.tail_local * 1000)
    skeleton()
    assert set(source) == set(names)
    body.parent = None
    body.modifiers.clear()
    for ob in list(scene.objects):
        if ob != body:
            bpy.data.objects.remove(ob, do_unlink=True)
    bpy.data.orphans_purge(do_recursive=True)
    armature = bpy.data.armatures.new("BearerRig")
    arm = bpy.data.objects.new("BearerRig", armature)
    scene.collection.objects.link(arm)
    c.rig = arm
    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for name, head in H.items():
        b = armature.edit_bones.new(name)
        b.head, b.tail = head * UNIT, T[name] * UNIT
        if parent[name]:
            b.parent = armature.edit_bones[parent[name]]
        b.align_roll(V((0, -1, 0)) if abs((T[name] - head).normalized().y) < 0.9 else Z)
    bpy.ops.object.mode_set(mode="OBJECT")
    arm.show_in_front = True
    armature.display_type = "OCTAHEDRAL"
    body.name = "Continuous body"
    body.data.name = "Bearer anatomy"
    funcs = {}
    for g in source:
        if g in ("spine", "pelvis", "chest", "ribs"):
            funcs[g] = torso
        elif g.startswith(("foot", "toe")):
            funcs[g] = lambda p, s=g[-1]: foot(s, p)
        else:
            funcs[g] = segment(g)
    # Morph the entire connected CC0 surface, including the fingers and toes.
    old = [g.name for g in body.vertex_groups]
    for v in body.data.vertices:
        p = v.co.copy() * 1000
        q = V((0, 0, 0))
        total = 0.0
        for g in v.groups:
            q += funcs[old[g.group]](p) * g.weight
            total += g.weight
        v.co = q * (UNIT / total)
    for g in body.vertex_groups:
        g.name = names[g.name]
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    smooth = body.modifiers.new("Knit shoulders", "SMOOTH")
    smooth.factor = 0.37
    smooth.iterations = 2
    bpy.ops.object.modifier_apply(modifier=smooth.name)
    sub = body.modifiers.new("Continuous skin", "SUBSURF")
    sub.levels = 1
    bpy.ops.object.modifier_apply(modifier=sub.name)
    import relief

    relief.refine(body)
    relief.digits_and_claws()
    relief.elevations(body)
    skin = []
    for v in body.data.vertices:
        p = v.co / UNIT
        if p.z < 1.4:
            v.co.z = 0
        amount = 0.94 - 0.18 * ramp(p.z, 50, 0)
        if abs(p.x) > 125:
            amount += 0.14 * ramp(p.z, 340, 236)
        skin.append((amount, amount * 0.956, amount * 0.963))
    body.data.polygons.foreach_set("use_smooth", np.ones(len(body.data.polygons), dtype=bool))
    c.finish(body, "Skin", 3, skin, [(0, 0)] * len(skin))
    # Cylindrical charts keep the grain parallel to each metacarpal, limb and shin.
    layer = body.data.uv_layers.active
    axes = {}
    for name, a in H.items():
        d = T[name] - a
        repeat = 1
        if name in ("Pelvis", "Spine", "Ribs", "Thorax", "Nape", "Mask"):
            a = H["Pelvis"]
            d = T["Thorax"] - a
            repeat = 4
        if name.startswith(("Toe", "Foot")):
            # The dorsal foot is almost flat. Keep the grain ahead of the ankle
            # and eliminate the pole a cylinder chart would leave between toes.
            a = H["Foot" + name[-1]] - Z * 34
            _, d, across = relief.toe_frame(name[-1])
            axes[name] = (a, across, Z, d, 0)
            continue
        x, y, z = frame(d)
        axes[name] = (a, x, y, z, repeat)
    groups = [g.name for g in body.vertex_groups]
    charts = [axes[groups[max(v.groups, key=lambda g: g.weight).group]] for v in body.data.vertices]
    for poly in body.data.polygons:
        a, x, y, z, repeat = charts[poly.vertices[0]]
        for i, loop in enumerate(poly.loop_indices):
            p = body.data.vertices[body.data.loops[loop].vertex_index].co / UNIT - a
            if not repeat:
                layer.data[loop].uv = ((p.dot(x) + 0.29 * p.z) / 87, (p.dot(z) - 0.39 * p.z) / 112)
                continue
            u = atan2(p.dot(y), p.dot(x)) / tau
            if i == 0:
                origin = u
            layer.data[loop].uv = ((u - round(u - origin)) * repeat, p.dot(z) / 129)
    body.parent = arm
    body.modifiers.new("Skin", "ARMATURE").object = arm
    bpy.context.view_layer.update()
    return body
