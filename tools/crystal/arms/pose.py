"""Hand choreography. Knuckles are fitted to the iron bail at the closed key.
Each triplet describes directions of the phalanges from the metacarpal onward,
measured in the wrist frame. Thumb directions are authored independently.
"""

from workbench import *
from math import radians as deg

# Three flexions, three lateral offsets in degrees, ordered from index to little.
POSES = [
    (
        0,
        [
            ((1, 8, 17), (-13, -11, -8)),
            ((5, 22, 34), (-4, -2, -1)),
            ((12, 40, 55), (6, 7, 6)),
            ((22, 48, 73), (17, 15, 12)),
        ],
        [(-0.81, 0.15, -0.51), (-0.18, 0.82, -0.51), (0.19, 0.96, -0.18)],
    ),
    (
        8,
        [
            ((6, 23, 39), (-9, -8, -6)),
            ((16, 47, 68), (-2, 0, 2)),
            ((26, 62, 85), (4, 3, 2)),
            ((32, 78, 99), (11, 8, 4)),
        ],
        [(-0.65, 0.17, -0.74), (0.12, 0.85, -0.58), (0.5, 0.84, -0.15)],
    ),
    (
        17,
        [
            ((17, 49, 73), (-6, -3, -1)),
            ((29, 73, 105), (-1, 0, 2)),
            ((37, 83, 123), (3, 2, 0)),
            ((45, 96, 128), (7, 5, 2)),
        ],
        [(-0.56, 0.224, -0.79), (0.22, 0.85, -0.54), (0.64, 0.77, -0.06)],
    ),
    (
        25,
        [
            ((31, 83, 119), (-3, -1, 0)),
            ((39, 95, 131), (-1, 1, 3)),
            ((45, 102, 139), (2, 1, 0)),
            ((49, 112, 147), (5, 3, 1)),
        ],
        [(-0.49, 0.29, -0.865), (0.235, 0.82, -0.51), (0.69, 0.72, 0.045)],
    ),
    (
        34,
        [
            ((39, 106, 158), (-4, -2, -1)),
            ((47, 113, 161), (0, 2, 2)),
            ((49, 119, 168), (1, 1, 1)),
            ((46, 121, 166), (3, 2, 1)),
        ],
        [(-0.39, 0.30, -0.86), (-0.008, 0.811, -0.597), (0.301, 0.909, -0.211)],
    ),
    (
        40,
        [
            ((42, 120, 175), (-4, -2, 0)),
            ((56, 135, 187), (1, 0, 1)),
            ((58, 136, 185), (0, 0, 0)),
            ((40, 111, 161), (0, -2, -2)),
        ],
        [(-0.37, 0.275, -0.91), (-0.212, 0.823, -0.57), (0.167, 0.975, -0.088)],
    ),
]


def finger_pose(arm, values, thumb):
    s = arm.sign
    for k, digit in enumerate(FINGERS):
        parent = Q()
        for i in range(3):
            name = digit + str(i + 1)
            a, b, _, _ = arm.bones[name]
            old = (b - a).normalized()
            if digit == "thumb":
                x, y, z = thumb[i]
                axis = V((s * x, y, z)).normalized()
                delta = old.rotation_difference(axis)
            else:
                curl, splay = values[k]
                delta = Q(X, -deg(curl[i])) @ Q(UP, -s * deg(splay[i])) @ old.rotation_difference(AXIS)
            pbone = arm.rig.pose.bones[arm.s + "_" + name]
            basis = pbone.bone.matrix_local.to_quaternion()
            rot = basis.inverted() @ parent.inverted() @ delta @ basis
            if pbone.rotation_quaternion.dot(rot) < 0:
                rot.negate()
            pbone.rotation_quaternion = rot
            parent = delta


def bake(arm):
    obj = arm.rig
    sc = bpy.context.scene
    for f, pose, thumb in POSES:
        finger_pose(arm, pose, thumb)
        for key in FINGERS:
            for i in range(1, 4):
                piece = obj.pose.bones[f"{arm.s}_{key}{i}"]
                piece.keyframe_insert(data_path="rotation_quaternion", frame=f, group=key)
    act = obj.animation_data.action
    act.name = "Flex" + arm.s
    for fc in act.layers[0].strips[0].channelbags[0].fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"
            kp.handle_left_type = kp.handle_right_type = "AUTO_CLAMPED"
        fc.update()
    return act
