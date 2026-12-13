"""Bake five contiguous, in-place clips. Units stay in the bind drawing until export."""

from math import atan2, cos, pi, sin, sqrt, tau

import bpy
import numpy as np
from anatomy import H, T, digits, parent, sides
from casting import UNIT, X, Y, Z, ramp, sat
from mathutils import Quaternion as Q
from mathutils import Vector as V

# 30 fps. During contact, each planted ankle travels precisely this distance per cycle.
TIMELINE = {"Idle": 126, "Walk": 36, "Windup": 27, "Strike": 11, "Recover": 24}
TRAVEL = 256
SUPPORT = 0.5555555555555556


def turn(x=0.0, y=0.0, z=0.0):
    return Q(Z, z) @ Q(Y, y) @ Q(X, x)


class Pose:
    def __init__(self, offset):
        self.root = offset
        self.axes = {}

    def orient(self, key, absolute):
        self.axes[key] = absolute

    def carry(self, key, x=0.0, y=0.0, z=0.0):
        self.axes[key] = self.axes.get(parent[key], Q()) @ turn(x, y, z)

    def leg(self, side, s, phi, walk):
        thigh = "Thigh" + side
        shin = "Shin" + side
        foot = "Foot" + side
        toe = "Toe" + side
        phase = (phi + (0 if s > 0 else 0.5)) % 1
        f = sat((phase - SUPPORT) / (1 - SUPPORT))
        lift = sin(pi * f) ** 2 * walk
        step = TRAVEL * SUPPORT
        if phase < SUPPORT:
            sweep = TRAVEL * phase - step * 0.5
        else:
            # Quintic swing with continuous stance velocity at both contact boundaries.
            unit = 10 * f**3 - 15 * f**4 + 6 * f**5
            sweep = step * 0.5 + TRAVEL * (phase - SUPPORT) - TRAVEL * unit
        offset = V((s * 4.1 * lift, sweep * walk, 43.7 * lift))
        hip = H["Pelvis"] + self.root + self.axes["Pelvis"] @ (H[thigh] - H["Pelvis"])
        ankle = H[foot] + offset
        span = ankle - hip
        axis = span.normalized()
        a = T[thigh] - H[thigh]
        b = T[shin] - H[shin]
        n = a - axis * a.dot(axis)
        pole = (n + V((s * 11.6 * lift, -21 * lift, 0))).normalized()
        pole = (pole - axis * pole.dot(axis)).normalized()
        radius = span.length
        if radius > a.length + b.length - 0.05:
            raise ValueError(("Unreachable stance", side, phi, radius, a.length + b.length))
        centre = (a.length_squared - b.length_squared + radius * radius) / (2 * radius)
        bow = sqrt(max(0.0, a.length_squared - centre * centre))
        knee = hip + centre * axis + bow * pole
        self.orient(thigh, a.rotation_difference(knee - hip))
        self.orient(shin, b.rotation_difference(ankle - knee))
        self.orient(foot, turn(0.217 * lift * cos(pi * f), -0.086 * s * lift, -0.084 * s * lift))
        self.carry(toe, -0.119 * lift)
        return knee - hip - a

    def channels(self, rest):
        out = {}
        for name, par in parent.items():
            target = self.axes[name]
            relative = self.axes[par].inverted() @ target if par else target
            out[name, "rotation_quaternion"] = rest[name].inverted() @ relative @ rest[name]
        out["Pelvis", "location"] = (rest["Pelvis"].inverted() @ self.root) * UNIT
        return out


def pose(clip, t):
    phi = t if clip == "Walk" else 0.0
    walk = 1 if clip == "Walk" else 0.0
    angle = tau * phi
    shift = sin(angle) * walk
    stride = cos(angle) * walk
    bounce = cos(2 * angle) * walk
    inhale = tau * t if clip == "Idle" else 0.0

    def breath(lag=0, freq=1):
        return sin(inhale * freq - lag) + sin(lag)

    # The three non-looping clips share the exact same end poses.
    wind, hit, lash, follow, coil = 0.0, 0.0, 0.0, 0.0, 0.0
    if clip == "Windup":
        wind = ramp(t, 0.04, 0.95)
        coil = sin(pi * t) ** 2
    elif clip == "Strike":
        hit = ramp(t, 0.0, 0.96)
        wind = 1 - hit
        lash = sin(pi * t) ** 2
    elif clip == "Recover":
        hit = 1 - ramp(t, 0.0, 0.93)
        follow = sin(pi * t) ** 2
    drop = V(
        (
            2.17 * breath(0.53) + 24 * shift + 17 * wind - 19 * hit - 6 * lash,
            -2.47 * breath() + 2.82 * shift + 13 * wind - 17 * hit - 4.43 * lash,
            2.21 * breath(0.26) - 6.7 * walk - 4.38 * bounce - 13 * wind - 24 * hit - 5 * lash - 3 * coil,
        )
    )
    p = Pose(drop)
    p.orient(
        "Pelvis",
        turn(
            0.012 * breath(0.86) + 0.013 * bounce + 0.052 * hit,
            -0.014 * breath(0.47) + 0.042 * shift + 0.048 * wind - 0.041 * hit,
            -0.092 * stride - 0.095 * wind + 0.119 * hit,
        ),
    )
    p.carry(
        "Spine",
        0.013 * breath(0.17) + 0.027 * walk - 0.058 * wind + 0.081 * hit - 0.037 * coil,
        -0.013 * shift + 0.032 * wind - 0.047 * hit,
        0.037 * stride - 0.043 * wind + 0.071 * hit,
    )
    p.carry(
        "Ribs",
        0.021 * breath(0.52) + 0.028 * walk + 0.024 * bounce - 0.082 * wind + 0.108 * hit - 0.049 * follow,
        -0.011 * breath(1.1) - 0.042 * shift + 0.037 * wind - 0.034 * hit,
        0.058 * stride - 0.081 * wind + 0.072 * hit + 0.049 * lash,
    )
    p.carry(
        "Thorax",
        0.019 * breath(0.86) + 0.026 * walk - 0.012 * bounce - 0.032 * wind + 0.041 * hit + 0.073 * lash,
        0.014 * breath(0.27) - 0.027 * shift + 0.024 * wind - 0.051 * hit,
        0.013 * breath(1.35) + 0.069 * stride - 0.062 * wind + 0.081 * hit,
    )
    p.carry(
        "Nape",
        -0.046 * breath(0.61) - 0.034 * walk - 0.042 * bounce - 0.047 * wind + 0.033 * hit - 0.044 * lash,
        -0.014 * breath(1.1) + 0.021 * shift - 0.096 * wind + 0.053 * hit,
        -0.029 * breath() - 0.031 * stride + 0.049 * wind - 0.047 * hit,
    )
    p.carry(
        "Mask",
        0.051 * breath(1.91)
        - 0.017 * breath(0.49, 2)
        - 0.045 * walk
        + 0.017 * shift
        - 0.148 * wind
        - 0.136 * hit
        - 0.11 * lash
        + 0.067 * follow,
        0.027 * breath(0.19, 2) - 0.069 * shift - 0.142 * wind + 0.037 * hit,
        0.069 * breath(0.51) - 0.038 * stride + 0.019 * shift + 0.156 * wind - 0.209 * hit - 0.079 * lash,
    )
    p.carry("Eye")
    p.carry(
        "Drum",
        0.017 * breath(1.8) + 0.022 * shift + 0.041 * wind - 0.043 * hit - 0.071 * lash + 0.044 * follow,
        0.018 * breath(0.42) - 0.054 * shift + 0.023 * wind - 0.053 * hit + 0.064 * lash,
        -0.017 * breath(0.31) + 0.027 * stride + 0.038 * wind - 0.029 * hit,
    )
    p.carry(
        "Harness",
        0.02 * breath(0.43) + 0.022 * shift + 0.031 * wind - 0.024 * hit,
        -0.014 * shift + 0.028 * wind - 0.021 * hit,
        0.014 * stride - 0.033 * wind + 0.041 * hit,
    )
    p.carry(
        "Lashing",
        0.029 * breath(0.83) + 0.052 * stride - 0.062 * shift + 0.093 * wind - 0.105 * hit + 0.11 * follow,
        -0.062 * stride + 0.034 * wind + 0.051 * lash,
        0.059 * shift,
    )
    p.carry(
        "Wake",
        0.031 * breath(1.29) - 0.089 * stride + 0.047 * shift + 0.126 * wind - 0.143 * hit + 0.18 * follow,
        0.098 * stride - 0.041 * wind - 0.106 * lash,
        0.089 * shift,
    )
    p.carry(
        "BeltTail",
        0.037 * breath(0.17) - 0.136 * stride + 0.041 * shift - 0.072 * wind - 0.153 * lash + 0.117 * follow,
        -0.11 * stride + 0.042 * wind + 0.047 * hit,
        0.049 * shift,
    )
    for side, s in sides:
        left = s > 0
        sway = s * stride
        swing = sin(angle - 0.51) * walk * s
        lead = cos(angle - 0.34) * walk * s
        p.carry(
            "Collar" + side,
            0.02 * s * breath(0.36) + 0.069 * sway + 0.026 * shift + (0.026 if left else -0.11) * wind,
            -0.024 * s * breath(1.07) + 0.033 * lead + (-0.047 if left else 0.152) * wind - 0.062 * s * hit,
            0.091 * stride + 0.031 * shift - 0.048 * wind + 0.031 * hit,
        )
        if left:
            p.carry(
                "UpperL",
                0.031 * breath(0.39) + 0.294 * lead - 0.11 * wind + 0.116 * hit + 0.085 * lash,
                -0.013 * breath(0.74) - 0.082 * walk - 0.116 * wind - 0.21 * hit - 0.15 * lash,
                0.019 * breath(1.13) - 0.039 * swing + 0.039 * wind - 0.153 * hit,
            )
            p.carry(
                "ForeL",
                -0.043 * breath(0.67)
                - 0.107 * walk
                - 0.068 * swing
                - 0.209 * wind
                + 0.023 * hit
                - 0.11 * follow,
                0.029 * breath(1.64) + 0.063 * stride + 0.072 * wind - 0.039 * hit,
                0.031 * breath(0.39) - 0.068 * swing - 0.08 * wind + 0.09 * hit,
            )
            p.carry(
                "PalmL",
                0.082 * breath(1.91)
                + 0.21 * swing
                + 0.092 * wind
                - 0.084 * hit
                - 0.263 * lash
                + 0.17 * follow,
                -0.038 * breath(1.71) + 0.042 * lead + 0.121 * wind - 0.111 * hit,
                -0.033 * breath(0.22) + 0.113 * lead + 0.17 * wind - 0.138 * hit,
            )
        else:
            # Draw the heavy arm out to the side, then sweep down across the player's approach.
            p.carry(
                "UpperR",
                -0.026 * breath(0.61)
                + 0.352 * lead
                + 0.23 * wind
                - 1.24 * hit
                - 0.17 * lash
                + 0.085 * follow,
                0.029 * breath(0.95) + 0.084 * walk + 0.927 * wind + 0.023 * hit + 0.21 * lash,
                -0.018 * breath(1.21) + 0.054 * swing + 0.083 * wind - 0.111 * hit,
            )
            p.carry(
                "ForeR",
                0.039 * breath(1.36)
                - 0.053 * walk
                - 0.091 * swing
                - 0.814 * wind
                + 0.088 * hit
                - 0.269 * lash
                - 0.17 * follow,
                0.017 * breath(0.68) - 0.064 * stride - 0.529 * wind - 0.216 * hit - 0.154 * lash,
                0.028 * breath(0.74) + 0.059 * swing + 0.24 * wind + 0.153 * hit - 0.104 * lash,
            )
            p.carry(
                "PalmR",
                0.072 * breath(1.77)
                + 0.191 * swing
                + 0.271 * wind
                + 0.194 * hit
                - 0.364 * lash
                + 0.34 * follow,
                0.042 * breath(0.81) + 0.078 * lead - 0.29 * wind - 0.163 * hit + 0.121 * lash,
                0.031 * breath(1.02) - 0.117 * lead - 0.39 * wind + 0.19 * hit - 0.059 * follow,
            )
        for j, digit in enumerate(digits):
            thumb = digit == "thumb"
            for k in (1, 2, 3):
                delayed = breath(0.34 * j + 0.49 * k + 0.41 * s, 2)
                flutter = 0.074 * delayed + 0.039 * breath(0.63 * k + 1.17 * j)
                curl = flutter + 0.136 * swing - 0.023 * lead
                if left:
                    curl += 0.186 * wind + 0.081 * hit - 0.097 * lash - 0.096 * follow
                else:
                    curl += -0.122 * wind + 0.267 * hit - 0.211 * lash + 0.198 * follow
                spread = (
                    (1.48 - j) * s * (0.027 * breath(0.94) - 0.061 * wind + 0.21 * lash + 0.082 * follow)
                    if k == 1
                    else 0.0
                )
                if thumb:
                    p.carry("Thumb" + str(k) + side, 0.27 * curl, 0.42 * s * curl, 0.68 * s * curl)
                else:
                    p.carry(
                        digit.capitalize() + str(k) + side,
                        curl * (0.76 + 0.17 * k),
                        spread,
                        0.041 * s * delayed,
                    )
        p.carry(
            "Drip" + side,
            0.063 * breath(0.64 + s * 0.17)
            + 0.051 * bounce
            + 0.142 * swing
            + 0.19 * wind
            - 0.217 * hit
            + 0.146 * follow,
            -0.041 * breath(0.64) - 0.074 * stride + 0.093 * wind - 0.067 * hit + 0.091 * lash,
            0.061 * shift - 0.061 * wind + 0.057 * hit,
        )
        knee = p.leg(side, s, phi, walk)
        advance = atan2(knee.y, 184)
        # Plates catch the leading knee. Their free edges lag and then settle.
        p.carry(
            "Flank" + side,
            0.54 * advance - 0.071 * lead + 0.061 * wind - 0.069 * hit,
            -s * (0.031 * walk + 0.058 * hit + 0.037 * wind),
            -0.081 * swing,
        )
        p.carry(
            "Apron" + side,
            min(0, advance) * 0.98 - 0.036 * walk - 0.072 * hit - 0.05 * wind - 0.026 * lash,
            -s * (0.039 * walk + 0.041 * wind + 0.037 * hit),
            0.033 * shift,
        )
        p.carry(
            "EdgeApron" + side,
            -0.043 * breath(0.84)
            + 0.141 * lead
            - 0.084 * swing
            - 0.034 * wind
            + 0.072 * hit
            - 0.179 * lash
            + 0.089 * follow,
            0.032 * shift + 0.034 * stride - 0.047 * hit,
            0.073 * shift,
        )
        p.carry(
            "Train" + side,
            max(0, advance) * 0.74 + 0.063 * walk + 0.098 * wind + 0.045 * hit,
            -s * (0.052 * walk + 0.021 * wind + 0.028 * hit),
            -0.038 * shift,
        )
        p.carry(
            "EdgeTrain" + side,
            0.034 * breath(1.33)
            + 0.097 * lead
            - 0.14 * swing
            + 0.075 * wind
            - 0.042 * hit
            + 0.174 * lash
            - 0.143 * follow,
            -0.077 * stride + 0.053 * shift + 0.051 * lash,
            0.073 * shift,
        )
    return p


def bake(arm, scene):
    rest = {b.name: b.matrix_local.to_quaternion() for b in arm.data.bones}
    arm["stride_metres"] = UNIT * TRAVEL
    arm["stance_fraction"] = SUPPORT
    arm.animation_data_create()
    actions = []
    for clip, count in TIMELINE.items():
        action = bpy.data.actions.new(clip)
        action.use_fake_user = True
        arm.animation_data.action = action
        frames = np.arange(1, count + 2, dtype=np.float32)
        poses = [pose(clip, k / count).channels(rest) for k in range(count + 1)]
        for name, property_name in poses[0]:
            values = np.asarray([p[name, property_name] for p in poses], dtype=np.float32)
            if property_name == "rotation_quaternion":
                identity = np.array([1, 0, 0, 0])
                if np.max(np.abs(values - identity)) < 0.00001:
                    continue
                for i in range(1, len(values)):
                    if np.dot(values[i], values[i - 1]) < 0:
                        values[i] *= -1
            path = arm.pose.bones[name].path_from_id(property_name)
            for i, data in enumerate(values.T):
                curve = action.fcurve_ensure_for_datablock(arm, path, index=i, group_name=name)
                keys = curve.keyframe_points
                keys.add(len(data))
                keys.foreach_set("co", np.column_stack([frames, data]).ravel())
                keys.foreach_set("interpolation", np.ones(len(data), dtype=np.int32))
                curve.update()
        action.use_frame_range = True
        action.frame_start = 1
        action.frame_end = count + 1
        actions.append(action)
        arm.animation_data.action = None
    arm.animation_data.action = actions[0]
    scene.frame_start = 1
    scene.frame_end = TIMELINE["Idle"] + 1
    scene.frame_set(1)
    bpy.context.view_layer.update()
