"""Bake an in-place two-stride walk and the three contiguous phases of a chant.

The fitting pose is the rest pose. Coordinates here are XYZ millimetres in
armature space, looking along -Y. FK controls which are specified in world
space are converted back to the bones' local rest bases before curve baking.
"""

from math import radians
from collections import defaultdict
from math import sin, cos, sqrt, tau, pi
import bpy
import numpy as np
from mathutils import Quaternion as Q, Vector as V
from forge import X, Y, Z, bones, smooth

FPS = 30
FRAMES = {"Idle": 120, "Walk": 48, "Windup": 30, "Strike": 12, "Recover": 30}
CYCLE_MM = 840
STANCE = 0.5625


def pitch(a):
    return Q(X, radians(a))


def roll(a):
    return Q(Y, radians(a))


def yaw(a):
    return Q(Z, radians(a))


class Pose:
    def __init__(self):
        self.world = {}
        self.local = {}
        self.offset = {}

    def inherited(self, name):
        parent, start, _ = bones[name]
        if not parent:
            return start, Q()
        pos, r = self.world[parent]
        return pos + r @ (start - bones[parent][1]), r

    def bind(self, name, rot=None, point=None, absolute=False):
        origin, base = self.inherited(name)
        if rot is None:
            rot = Q()
        self.world[name] = (point if point is not None else origin, rot if absolute else base @ rot)
        self.local[name] = base.inverted() @ rot if absolute else rot
        if point is not None:
            self.offset[name] = base.inverted() @ (point - origin)


def leg(pose, side, ankle, tilt):
    thigh = "Thigh" + side
    shin = "Shin" + side
    foot = "Foot" + side
    origin, _ = pose.inherited(thigh)
    _, a, b = bones[thigh]
    c = bones[shin][2]
    ab, bc = b - a, c - b
    # The projection of the fitted kneecap gives the pole. Keep both links
    # rigid and solve against the planted ankle for every animation sample.
    pole = ab - ab.project(c - a)
    d = ankle - origin
    t = (ab.length_squared - bc.length_squared + d.length_squared) / (2 * d.length)
    bend = sqrt(max(0, ab.length_squared - t * t))
    delta = d.normalized() * t + (pole - pole.project(d)).normalized() * bend
    pose.bind(thigh, ab.rotation_difference(delta), absolute=True)
    pose.bind(shin, bc.rotation_difference(d - delta), absolute=True)
    pose.bind(foot, pitch(tilt), absolute=True)
    pose.bind("Toe" + side, pitch(-0.27 * tilt))


def step(phase):
    reach = CYCLE_MM * STANCE * 0.5
    if phase < STANCE:
        return -reach + phase * CYCLE_MM, 0, 0
    p = (phase - STANCE) / (1 - STANCE)
    # A modest overshoot keeps the end of ground contact continuous.
    s = smooth(0, 1, p)
    y = reach * (1 - 2 * s) + CYCLE_MM * (1 - STANCE) * p * (1 - p) * (1 - 2 * p)
    lift = sin(p * pi) ** 2
    return y, 113 * lift, -13 * lift * cos(p * pi)


def sample(kind, t):
    pose = Pose()
    walking = kind == "Walk"
    w = float(walking)
    cycle = t * tau
    inhale = sin(cycle) if kind == "Idle" else 0
    exhale = (0.5 - 0.5 * cos(cycle)) if kind == "Idle" else 0
    recoil = sweep = chant = linger = reach = 0.0
    if kind == "Chant":
        # One two-handed ritual. Attack boundaries fall at 30 and 42 frames.
        f = t * 72
        recoil = smooth(0, 6, f) * (1 - smooth(6, 21, f))
        chant = smooth(4, 30, f) * (1 - smooth(30, 40, f))
        sweep = smooth(30, 42, f) * (1 - smooth(43, 70, f))
        linger = smooth(40, 49, f) * (1 - smooth(50, 72, f))
        # Move the crook of the raised hand outside the opening valve.
        reach = smooth(30, 36, f) * (1 - smooth(36, 42, f))
    stride = w * cos(cycle - 0.2)
    transfer = w * sin(cycle - 0.20)
    weight = w * (0.5 + 0.5 * cos(cycle * 2 - 0.29))
    delay = w * sin(cycle - 0.97)
    # With R forward, transfer weight onto R until the heel of L lands.
    root = V(
        (
            -46 * transfer + 8 * inhale + 31 * chant - 34 * sweep,
            -9 * weight + 6 * exhale + 38 * chant - 73 * sweep,
            -22 * w - 26 * weight - 5 * exhale - 19 * chant - 63 * sweep - 12 * recoil - 19 * linger,
        )
    )
    pelvis = yaw(stride * 5 + 2 * inhale + 3 * chant - 4 * sweep) @ roll(
        transfer * 2.3 + 1.3 * chant - 1.5 * sweep
    )
    feet = {}
    for side in "LR":
        ankle = bones["Foot" + side][1].copy()
        tilt = 0.0
        if walking:
            y, z, tilt = step((t + (0.5 if side == "L" else 0)) % 1)
            ankle.y = 28 + y
            ankle.z += z
            ankle.x *= 0.81
        feet[side] = (ankle, tilt)
        hip = bones["Pelvis"][1] + pelvis @ (bones["Thigh" + side][1] - bones["Pelvis"][1])
        d = hip + root - ankle
        length = sum((bones[link + side][2] - bones[link + side][1]).length for link in ["Thigh", "Shin"])
        if d.length > length - 0.25:
            root.z += sqrt((length - 0.25) ** 2 - d.x * d.x - d.y * d.y) - d.z
    pose.bind("Pelvis", pelvis, bones["Pelvis"][1] + root)
    for side, (ankle, tilt) in feet.items():
        leg(pose, side, ankle, tilt)
    nod = (
        -inhale * 1.3
        + exhale * 1.2
        + 3.4 * w
        + 1.3 * weight
        + 3 * recoil
        - 10 * chant
        + 18 * sweep
        + 3 * linger
    )
    turn = -stride * 10 + 3.8 * exhale + 2.4 * recoil + 7 * chant - 11 * sweep + 2 * linger
    bend = -2.9 * transfer + 1.58 * inhale - 4.6 * chant + 5 * sweep
    for name, p, twist in [("Spine", 0.37, 0.28), ("Ribs", 0.34, 0.4), ("Chest", 0.29, 0.32)]:
        pose.bind(name, yaw(turn * twist) @ roll(bend * p) @ pitch(nod * p))
    pose.bind(
        "Neck", pitch(-inhale * 1.8 + 0.78 * weight - 3.8 * chant + 6 * sweep - 3 * linger) @ roll(2 * exhale)
    )
    pose.bind(
        "Mask",
        yaw(stride * 6 + exhale * 6 - 5 * chant + 10 * sweep)
        @ roll(-4.2 * inhale + 8 * chant - 9 * sweep + 5 * linger)
        @ pitch(3.2 * inhale + 1.8 * exhale - 5 * w - 4 * chant - 11 * sweep + 3 * linger),
    )
    pose.bind("Eye")
    opening = 0.39 * inhale + 0.53 * exhale + 1.7 * chant + 1.8 * sweep + 0.6 * linger + 0.37 * weight
    for s, key in [(-1, "RightValve"), (1, "LeftValve")]:
        # The hinges open along the full vertical length of the mask.
        pose.bind(key, yaw(s * opening * 4.8))
    for side in "LR":
        s = 1 if side == "L" else -1
        pose.bind(
            "Collar" + side,
            roll(-s * (2 * inhale + 0.93 * weight + 7 * chant + 4 * sweep))
            @ yaw(-s * (3 * exhale + 7 * chant + 3 * sweep)),
        )
        if side == "R":
            humerus = roll(
                2 * exhale + 3.4 * inhale + 3 * transfer + 3 * recoil + 16 * chant + 14 * sweep
            ) @ pitch(8 * stride - 3 * inhale - 5 * chant - 21 * sweep)
            ulna = pitch(
                3 * inhale + 3 * exhale - 4 * transfer + 2 * recoil - 11 * chant + 19 * sweep
            ) @ roll(-4 * inhale + 2 * stride - 23 * chant + 2 * sweep - 3 * linger - 12 * reach)
            palm = yaw(-8 * inhale + 13 * exhale + 5 * stride + 25 * chant - 26 * sweep) @ pitch(
                7 * exhale - 7 * inhale - 7 * chant + 22 * sweep
            )
        else:
            humerus = pitch(-10 * stride + 2.7 * inhale + 5 * recoil - 18 * chant - 38 * sweep) @ roll(
                4 * inhale - 5 * exhale - 3 * transfer + 4 * recoil - 23 * chant - 4 * sweep
            )
            ulna = yaw(-5 * inhale + 3 * delay - 12 * chant - 17 * sweep) @ pitch(
                -5 * exhale + 4 * transfer - 14 * chant - 17 * sweep + 3 * linger
            )
            palm = roll(7 * inhale + 3 * exhale - 11 * chant + 14 * sweep) @ yaw(
                3 * inhale + 5 * delay + 4 * recoil - 13 * chant - 23 * sweep + 11 * linger
            )
        pose.bind("UpperArm" + side, humerus)
        pose.bind("Forearm" + side, ulna)
        pose.bind("Palm" + side, palm)
        for k, digit in enumerate(["Little", "Ring", "Middle", "Index", "Thumb"]):
            thumb = k == 4
            for j in range(3):
                name = digit + side + str(j + 1)
                curl = (
                    4.8 * inhale * cos(k * 0.77)
                    + 6.2 * exhale
                    + 0.9 * weight
                    - 1.8 * delay
                    + 5 * recoil
                    + (-4.6 + 1.24 * k) * chant
                    + (8 + 4.4 * cos(k)) * sweep
                    + 3 * linger
                )
                curl *= (0.69, 1, 0.78)[j]
                spread = (1.55 - k) * (1.28 * exhale + 0.52 * inhale + 2.8 * chant - 1.35 * sweep)
                if thumb:
                    pose.bind(name, roll(-0.46 * curl) @ yaw(-0.55 * curl))
                elif side == "R":
                    pose.bind(name, pitch(curl) @ roll(-spread if j == 0 else 0))
                else:
                    pose.bind(name, roll(curl) @ yaw(spread if j == 0 else 0))
        # Folds at the sleeve head follow the limb. The train drags low, and
        # the free strip is heavier than the silk around the elbow.
        drape = 2 * exhale - 2 * inhale + 3 * delay * s + 5 * chant - 6 * sweep + 3 * linger
        pose.bind(
            "Sleeve" + side, pitch(drape) @ roll(-s * (0.74 * drape + 4 * chant + 5 * sweep)), absolute=True
        )
        pose.bind(
            "Rag" + side,
            pitch(-0.42 * drape + 3 * linger + delay * 2) @ roll(-s * (1.4 * exhale + 1.4 * delay)),
        )
        h = "Hem" + side
        train = "Train" + side
        knee = "Skirt" + side
        stride_y = feet[side][0].y - bones["Foot" + side][1].y
        lift = feet[side][0].z - bones["Foot" + side][1].z
        pose.bind(knee, pitch(0.038 * stride_y + 1.3 * drape) @ roll(-s * 0.87 * drape), absolute=True)
        hem = bones[h][1] + V(
            (root.x * 0.17 - s * lift * 0.1, stride_y * 0.53 + drape * 3.1, 1.6 * abs(drape) + lift * 0.31)
        )
        pose.bind(h, yaw(-0.38 * drape + s * 2 * stride), hem, absolute=True)
        tide = 1.65 * inhale + 2.7 * exhale + 2 * transfer + 6 * chant - 6 * sweep + 3 * linger
        tail = bones[train][1] + V((tide * 0.74, 2.9 * drape, abs(tide) * 0.43))
        pose.bind(train, yaw(0.55 * tide), tail, absolute=True)
    pose.bind(
        "Pneuma",
        roll(-0.8 * inhale - 0.67 * weight - 5 * chant + 4 * sweep) @ pitch(1.4 * exhale + 3 * sweep),
    )
    for j in range(10):
        key = "Resonator" + str(j + 1)
        delta = (j - 4.5) / 4.5
        flute = 0.68 * inhale + 0.46 * exhale + 0.45 * weight + 3.8 * chant + 1.9 * sweep
        pose.bind(key, roll(delta * flute) @ pitch(0.28 * sin(j) * flute))
    return pose


def suspension(poses, index, loop):
    chain = "Pendulum" + str(index)
    bell = "Chime" + str(index)
    clapper = "Tongue" + str(index)
    length = (
        (bones[chain][2] - bones[chain][1]).length + (bones[bell][2] - bones[bell][1]).length * 0.67
    ) * 0.001
    path = np.asarray([tuple(p.inherited(chain)[0]) for p in poses]) * 0.001
    if loop:
        path = path[:-1]

    # Lateral forces come from the attachment point of each chain. Solve the
    # damped pendulum at 180 Hz. The bell and the clapper lag behind the bail.
    def offset(a, i):
        if loop:
            return np.roll(a, i, axis=0)
        return np.vstack((a[:1], a[:-1])) if i > 0 else np.vstack((a[1:], a[-1:]))

    for _ in range(3):
        path = (2 * path + offset(path, 1) + offset(path, -1)) * 0.25
    accel = (offset(path, 1) + offset(path, -1) - 2 * path) * FPS**2
    angle = np.zeros(2)
    omega = np.zeros(2)
    skirt = angle.copy()
    tongue = angle.copy()
    dt = 1 / (FPS * 6)
    for _ in range(8 if loop else 1):
        values = []
        for f in accel:
            for _ in range(6):
                omega -= (angle * max(4.0, 9.81 + f[2]) + omega * 1.11 + f[:2] * 0.74) * (dt / length)
                angle += omega * dt
                skirt += (angle - skirt) * dt * 16.6
                tongue += (skirt - tongue) * dt * 10.8
            values.append(np.stack([angle, skirt * 1.21, tongue * 1.53]))
    if loop:
        values.append(values[0])
    values = np.array(values)
    if len(poses) == FRAMES["Idle"] + 1:
        values -= values[0]
    for i, (pose, swing) in enumerate(zip(poses, values)):
        fade = 1.0 if loop else smooth(0, 4, i) * smooth(len(poses) - 1, len(poses) - 15, i)
        for name, raw in zip([chain, bell, clapper], swing):
            a, b = 0.41 * np.tanh(raw / 0.41) * fade
            pose.bind(name, Q(Y, -a) @ Q(X, b), absolute=True)


def sequence(kind, count):
    poses = [sample(kind, i / count) for i in range(count + 1)]
    for i in range(1, 5):
        suspension(poses, i, kind != "Chant")
    if kind != "Chant":
        poses[-1] = poses[0]
    return poses


def bake(arm, scene):
    rest = {b.name: b.matrix_local.to_quaternion() for b in arm.data.bones}
    chant = sequence("Chant", sum(FRAMES[clip] for clip in ("Windup", "Strike", "Recover")))
    takes = [
        sequence("Idle", FRAMES["Idle"]),
        sequence("Walk", FRAMES["Walk"]),
        chant[:31],
        chant[30:43],
        chant[42:],
    ]
    actions = []
    for name, poses in zip(FRAMES, takes):
        tracks = defaultdict(list)
        for pose in poses:
            for joint, r in pose.local.items():
                q = rest[joint].inverted() @ r @ rest[joint]
                track = tracks[joint, "rotation_quaternion"]
                if track and track[-1].dot(q) < 0:
                    q.negate()
                track.append(q)
            for joint, v in pose.offset.items():
                tracks[joint, "location"].append(rest[joint].inverted() @ v * 0.001)
        # Store true Blender Actions, including all 30 finger segments.
        action = bpy.data.actions.new(name)
        action.use_fake_user = True
        arm.animation_data_create().action = action
        actions.append(action)
        frames = np.arange(1, len(poses) + 1)
        for (joint, key), points in tracks.items():
            path = arm.pose.bones[joint].path_from_id(key)
            for index, values in enumerate(zip(*points)):
                curve = action.fcurve_ensure_for_datablock(arm, path, index=index, group_name=joint)
                curve.keyframe_points.add(len(frames))
                curve.keyframe_points.foreach_set(
                    "co", np.column_stack((frames, values)).astype(np.float32).ravel()
                )
                curve.keyframe_points.foreach_set("interpolation", np.full(len(values), 1, dtype=np.int32))
                curve.update()
        action.use_frame_range = True
        action.frame_start = 1
        action.frame_end = len(poses)
        arm.animation_data.action = None
    arm.animation_data.action = actions[0]
    scene.frame_start = 1
    scene.frame_end = int(actions[0].frame_end)
    scene.frame_set(1)
    bpy.context.view_layer.update()
    return tuple(FRAMES)
