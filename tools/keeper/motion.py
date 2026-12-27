"""Tide Mark character motion. Coordinates in armature millimetres, facing -Y.

All curves are pure functions of clip phase. The heel / toe trajectories, not a
thigh sine, set both legs. Wind-up and braking use a separate ground trajectory
so the moving phase has the same length in the showroom and in the world.
"""
from math import cos, sin, pi, tau, sqrt, radians
from mathutils import Quaternion, Vector

CLIPS = {
    '持灯待机': 5.2,
    '行走': 1.2,
    '起步与收步': 3.4,
    '原地转身': 3.6,
    '坐下与起身': 5.0,
    '举灯观察': 4.2,
    '疲惫待机': 4.8,
    '慢走': 40/30,
    '跑步': 22/30,
}
PACE_MM = {'慢走': 1000 * CLIPS['慢走'], '跑步': 2800 * CLIPS['跑步']}
CHECK_SECONDS = 6.0
STRIDE_MM = 1200
# Contact marks for both the idle stance and the ends of the stepping clips.
# Keep the actual tracks narrow under the centre of mass once travelling.
STANCE = 151
TOE_OUT = 6
SIDES = ((1, '.L'), (-1, '.R'))
# Contact corners of the tapered forefoot tread in accessories.py.
TREAD = tuple((cy+offset, -35 + max(0,-cy-142)*.14)
              for cy in (-182,-159,-134,-108,-81)
              for offset in (-11.2,-6.8,6.8,11.2))
REST = {b.name: b.head_local.copy() * 1000 for b in arm.data.bones}
AXIS = {b.name: b.matrix_local.to_quaternion() for b in arm.data.bones}
X, Y, Z = (Vector(v) for v in ((1,0,0), (0,1,0), (0,0,1)))


def clamp(x):
    return min(max(0, x), 1)


def ease(x):
    u = clamp(x)
    return u*u*(3-2*u)


def ramp(t, a, b):
    return ease((t-a)/(b-a))


def arc(t, a, b, c, d):
    return ramp(t, a, b) - ramp(t, c, d)


def spline(t, keys):
    """Piecewise Hermite, slopes are in units per entire clip."""
    if t <= keys[0][0]:
        return keys[0][1]
    for (a, va, ma), (b, vb, mb) in zip(keys, keys[1:]):
        if t < b:
            u = (t-a)/(b-a)
            return va + (vb-va)*ease(u) + u*(u-1)*(b-a)*((u-1)*ma+u*mb)
    return keys[-1][1]


def rx(angle):
    return Quaternion(X, radians(angle))


def ry(angle):
    return Quaternion(Y, radians(angle))


def rz(angle):
    return Quaternion(Z, radians(angle))


def tune_fit_weights(mesh):
    """Spread concave-side weights away from the fold line before flex tests.

    Each zone is expressed in A-pose coordinates. A broad inner elbow and
    knee keep a continuous volume without softening the bony outer contour.
    """
    groups = mesh.vertex_groups
    for v in mesh.data.vertices:
        x,y,z = v.co * 1000
        side = '.L' if x > 0 else '.R'
        x = abs(x)
        if 30 <= z < 162 and y > -116:
            f = ramp(z+.22*y, 26, 140)
            weights = {'foot'+side:1-f, 'shin'+side:f}
        elif 340 < z < 620:
            width = 89 + 44*ramp(y,-40,16)
            f = ramp(z,480-width,480+width)
            weights = {'shin'+side:1-f,'thigh'+side:f}
        elif x>264 and 990<z<1290:
            width = 64 + 32*ramp(y,28,-17)
            f = ramp(.68*(x-364) - .73*(z-1136),-width,width)
            weights = {'upper_arm'+side:1-f,'forearm'+side:f}
        elif 110<x<292 and 1130<z<1355:
            fac = ramp(z,1130,1220)*ramp(z,1355,1285)
            old = {groups[g.group].name:g.weight for g in v.groups}
            f = ramp(x,119,281)
            weights = {key:(1-fac)*w for key,w in old.items()}
            weights['upper_arm'+side] = weights.get('upper_arm'+side,0) + f*fac
            weights['ribs'] = weights.get('ribs',0) + (1-f)*fac
        else:
            continue
        for idx in [g.group for g in v.groups]:
            groups[idx].remove([v.index])
        weights = dict(sorted(weights.items(), key=lambda item: -item[1])[:4])
        for key,w in weights.items():
            if w>0:
                groups[key].add([v.index],w/sum(weights.values()),'REPLACE')


if 'args' in globals() and args.stage == 4:
    tune_fit_weights(body)


def sit_amount(clip, t):
    if clip == '坐下与起身':
        return arc(t, .127, .37, .63, .874)
    if clip == '关节检查':
        return .403 * arc(t, .57, .734, .762, .9)
    return 0


def lift_amount(clip, t):
    if clip == '举灯观察':
        return arc(t, .116, .397, .643, .91)
    return 0


def ground_distance(clip, t):
    """Forward root travel removed from this clip, in mm."""
    if clip in PACE_MM:
        return PACE_MM[clip] * t
    if clip == '行走':
        return STRIDE_MM * t
    if clip == '起步与收步':
        return spline(t, [
            (.054,0,0), (.259,195,2660), (.435,726,3190),
            (.612,1230,2390), (.837,1500,0),
        ])
    return 0


# Heel and ball pivots are defined in the undeformed boot. In stance the heel
# or toe is fixed to the ground even as the ankle moves forward over it.
def step_foot(suffix, x, y, z, yaw, heel=0, toe=0):
    q = rz(yaw)
    ankle = REST['foot'+suffix]
    ball = REST['toe'+suffix]
    ankle0 = Vector((x, y, z + ankle.z))
    qf = rx(heel)
    qt = rx(toe)
    if heel < 0:
        pivot = Vector((ankle.x, 84.2, -35))
        ankle0 += q @ (pivot-ankle + qf @ (ankle-pivot))
        qt = qf
    elif heel > 0:
        tip = Vector((ball.x, -193.2, -29.4))
        joint = tip - ankle + qt @ (ball-tip)
        # Lowest edge of the stepped boot tread after bending. The sole is
        # skinned over the ball, so the neutral A-pose toe height is not a
        # valid contact point once the heel has left the floor.
        lowest = 0.0
        for py, pz in TREAD:
            p = Vector((ball.x,py,pz)) - ball
            flex = clamp((-74-py)/79)
            lowest = min(lowest, (qf @ p).lerp(qt @ p,flex).z)
        joint.z = -35 - ankle.z - lowest
        ankle0 += q @ (joint + qf @ (ankle-ball))
    return ankle0, q @ qf, q @ qt, yaw


def stride_foot(s, suffix, t):
    phase = (t + (0 if s==1 else .5)) % 1
    swing = (phase-.62)/.38
    y = 11 - 332 + STRIDE_MM*(phase-ease(swing))
    z = spline(phase,[(.62,0,0),(.73,49,0),(.85,37,-100),(.96,15,-310),(1,0,-350)])
    pitch = spline(phase,[
        (0,-14,0), (.094,0,0), (.394,0,0), (.52,15,250), (.62,42,175),
        (.68,47,0), (.79,17,-298), (.91,-7,-107), (.97,-14,0),
    ])
    # The toe box stays planted through heel rise. In swing it unfolds again.
    toe = spline(phase,[
        (.53,0,0), (.62,20,230), (.68,33,0), (.785,16,-210), (.85,0,0),
    ])
    toe += (pitch-toe)*ramp(phase,.722,.82)
    toe = max(0,min(toe,pitch))
    x = s * (81 + 13*sin(pi*clamp(swing))**2)
    return step_foot(suffix, x, y, z, s * 2.5, pitch, toe)


def pace_foot(clip, s, suffix, t):
    # Frame zero is always left contact. Each foot rolls over an immobile
    # patch of tread until lift-off; only the recovery travels in world space.
    u = (t + (0 if s == 1 else .5)) % 1
    stride = PACE_MM[clip]
    if clip == '慢走':
        # Carry the pack over the supporting boot. Both feet share the load
        # for five frames; unroll the toe late and pass close to the floor.
        swing = clamp((u-.625)/.375)
        y = -353 + stride*(u-ease(swing))
        z = spline(u, [(.625,0,0),(.73,40,0),(.84,28,-72),(.96,12,-260),(1,0,-315)])
        pitch = spline(u,[(0,-12,0),(.1,0,0),(.41,0,0),(.54,18,225),
                          (.625,42,153),(.676,46,0),(.79,14,-295),(.92,-8,-84),(1,-12,0)])
        toe = spline(u,[(.535,0,0),(.625,19,231),(.68,32,0),(.795,12,-230)])
        x = 82 + 12*sin(pi*swing)**2
    else:
        # Eight stance frames, three airborne. Recover heel-first, drive
        # the knee through and sweep the boot back before the next contact.
        off = 8/22
        y = spline(u, [(0,-290,stride),(off,stride*off-290,stride),
                       (.49,601,0),(.60,500,-2020),(.734,61,-4360),
                       (.84,-313,-2100),(.908,-392,0),(1,-290,stride)])
        z = spline(u, [(off,0,0),(.46,96,1230),(.56,167,0),(.70,100,-490),
                       (.805,80,0),(.92,46,-520),(1,0,-690)])
        pitch = spline(u,[(0,-5,0),(.062,0,0),(.165,0,0),(.27,19,312),
                          (off,50,245),(.50,71,0),(.66,44,-330),
                          (.813,5,-168),(.925,-9,0),(1,-5,0)])
        # Roll through the two shared tread edges before pushing off. The
        # ball flexes across the -134/-159 mm blocks first, then the front
        # two blocks lie flat together at atan(0.14) before the toe pivots.
        toe = spline(u,[(.176,0,0),(5/22,5.61,78),(6/22,7.97,76),
                        (off,28,415),(.48,65,92)])
        x = 56 + 45*arc(u,off,.61,.68,1)
    toe += (pitch-toe)*ramp(u, .72 if clip == '慢走' else .4, .82 if clip == '慢走' else .52)
    return step_foot(suffix,s*x,y,z,s*2,pitch,max(0,min(toe,pitch)))


def start_foot(s, suffix, t):
    # Each flight has two immobile support positions in world space.
    if s == 1:
        steps = ((.10,.26,100,-448), (.451,.611,STANCE,-1512))
    else:
        steps = ((.275,.436,-97,-1004), (.634,.808,-STANCE,-1448))
    x,y = s*STANCE, 20-32*s
    for k,(a,b,u,v) in enumerate(steps):
        if t <= a-.078:
            break
        if t >= b+.054:
            x,y=u,v
            continue
        roll = arc(t,a-.078,a+.02,a+.02,a+.105)
        heel = arc(t,b-.081,b-.01,b,b+.054)
        lift = arc(t,a,a+.06,a+.06,b)
        alpha = ramp(t,a,b)
        x += alpha*(u-x) + s*13*lift
        y += alpha*(v-y)
        push = 20 if s==1 and k==0 else 37
        reach = 7 if s==-1 and k==1 else 12
        return step_foot(suffix,x,y+ground_distance('起步与收步',t),lift*41,s*TOE_OUT,push*roll-reach*heel,.52*push*roll)
    return step_foot(suffix,x,y+ground_distance('起步与收步',t),0,s*TOE_OUT)


def turn_foot(s, suffix, t):
    a,b,c,d = (.099,.308,.718,.914) if s==1 else (.321,.467,.564,.699)
    theta = 76*arc(t,a,b,c,d)
    height = sin(pi*ramp(t,a,b)) + sin(pi*ramp(t,c,d))
    ankle = rz(theta) @ Vector((s*(STANCE+23*height),20-32*s-23*height,0))
    return step_foot(suffix,ankle.x,ankle.y,48*height,theta+s*TOE_OUT,7*height,7*height)


def fit_leg(rot, foot, hip, s, suffix, rest):
    ankle, qf, qt, yaw = foot
    thigh = 'thigh'+suffix
    shin = 'shin'+suffix
    joint = 'foot'+suffix
    va = REST[shin] - REST[thigh]
    vb = REST[joint] - REST[shin]
    v = ankle - hip
    along = (v.length_squared + va.length_squared - vb.length_squared) / (2*v.length)
    axis = v.normalized()
    pole = rz(yaw + s*4) @ -Y
    if rest > 0:
        vv = (va+vb).normalized()
        pole = pole.lerp((va - vv*vv.dot(va)).normalized(),rest)
    bend = (pole - axis*pole.dot(axis)).normalized()
    knee = hip + along*axis + bend*sqrt(max(0,va.length_squared - along*along))
    for name, initial, target in ((thigh,va,knee-hip), (shin,vb,ankle-knee)):
        orient = rz(yaw)
        rot[name] = (orient @ initial).rotation_difference(target) @ orient
    rot[joint],rot['toe'+suffix] = qf,qt


def pose(clip, t):
    """Set body transforms. The caller adds finger curl and garment controls."""
    slow = clip == '慢走'
    run = clip == '跑步'
    walk = clip == '行走' or slow or run
    start = clip == '起步与收步'
    fatigue = clip == '疲惫待机'
    turn = clip == '原地转身'
    check = clip == '关节检查'
    sit = sit_amount(clip, t)
    lift = lift_amount(clip, t)
    # Offset the three gait events. The belt, the shoulders and the lamp
    # arm take the load in succession as the feet advance below them.
    phase = tau * (t if walk else (t-.26)/.352)
    weight = 1 if walk else arc(t,.074,.298,.566,.829) if start else 0
    stride = weight * cos(phase)
    shift = weight * sin(phase+.18)
    if slow:
        shift = sin(phase-.24)
    if run:
        shift = .62*cos(phase-.95)
        stride = cos(phase+.38)
    breath = sin(tau*t) if not walk else .36*sin(phase-.5)
    if fatigue:
        breath = sin(2*tau*t) + .23*sin(tau*t + .6)
    glance = arc(t,.036,.315,.556,.884)
    turn_head = arc(t,.014,.258,.493,.733) if turn else 0
    yaw = 76*arc(t,.117,.434,.579,.881) if turn else 0
    torso = 76*arc(t,.076,.392,.543,.83) if turn else 0
    if turn:
        shift += (-1.0*arc(t,.002,.112,.216,.378)
                  + .94*arc(t,.244,.398,.424,.55)
                  + .95*arc(t,.49,.591,.651,.799)
                  - .84*arc(t,.661,.77,.855,.998))
    if start:
        shift += -.70 * arc(t,.013,.117,.142,.262) + .81 * arc(t,.596,.699,.763,.932)
    rest = 1 - arc(t,0,.122,.877,1) if check else 0
    reach = arc(t,.128,.264,.307,.454) if check else 0
    mirror = arc(t,.32,.471,.502,.596) if check else 0
    lean = 0
    if clip=='坐下与起身':
        lean = arc(t,.024,.194,.217,.436) + arc(t,.518,.672,.72,.913)
    if check:
        lean = .58 * arc(t,.571,.718,.768,.91)
    look = (6*glance - 4*arc(t,.475,.681,.717,.954))
    if slow or run:
        look = -4.5*cos(phase-.22) if slow else -8*cos(phase+.18)
    if clip=='举灯观察':
        look += 19*arc(t,.026,.252,.405,.77) - 14*arc(t,.438,.594,.657,.9)
    if turn:
        look = max(-28,min(28,76*turn_head-torso))
    if check:
        look = 23*(mirror-reach)
    drift = sin(tau*t + .4)
    tired = int(fatigue)
    motion = 1 if turn else weight
    # Weight shift starts ahead of heel lift and transfers to the planted foot.
    x = (1-motion)*(7 + 12*drift + 16*tired*drift) + (62 if turn else 39)*shift
    x -= 17*lift
    y = -4 - 23*lift - 12*tired - 26*lean + (308 if check else 352)*sit
    z = -8 + 1.55*breath - 21*tired - 4*lift - (420 if check else 414)*sit
    # The rib cage leads a quiet breath over a planted pelvis. Yield to the
    # original reach / crouch before the elbows pass the chest.
    ready = 0 if check or fatigue else (1-weight)*(1-sit)*(1-lift)*(1-lean)
    z += 3.5*ready
    x -= (4 + 5*drift)*ready
    if turn:
        z -= (24*arc(t,.041,.176,.404,.511) + 27*arc(t,.511,.629,.839,.995))
    z += weight*(-17 + 20*cos(2*phase-3.945))
    if slow:
        x = 44*shift
        z = -29 - 20*cos(2*phase-.84)
    if run:
        # Sink on loading, extend into toe-off and crest between contacts.
        y = -28
        z = spline(t % .5, [(0,-49,-505),(.135,-105,0),(.26,-72,435),
                            (.364,-30,265),(.421,-23,0),(.5,-49,-505)])
    if start:
        z -= 8 * arc(t,.032,.097,.135,.207)
    root = rz(yaw) @ (REST['pelvis'] + Vector((x,y,z)))
    feet = {}
    for s, side in SIDES:
        if slow or run:
            foot = pace_foot(clip,s,side,t)
        elif walk:
            foot = stride_foot(s,side,t)
        elif start:
            foot = start_foot(s,side,t)
        elif turn:
            foot = turn_foot(s,side,t)
        elif check:
            foot = REST['foot'+side], Quaternion(), Quaternion(), 0
        else:
            foot = step_foot(side,s*STANCE,20-32*s,0,TOE_OUT*s)
        feet[side] = foot

    belt = rz(yaw - 7.2*stride - 1.8*(1-motion) + 7.2*(mirror-reach)) @ ry(-2.55*shift - .65*drift) @ rx(2+4*lean-6*sit)
    if check:
        root = root.lerp(REST['pelvis'],rest)
        belt = belt.slerp(Quaternion(), rest)
    rot = {'pelvis':belt}
    # Soft-limit pelvic height before the IK solves. There is always a
    # little flexion in the supporting knee, even at an extreme reach.
    for s, side in SIDES:
        hip = belt @ (REST['thigh'+side]-REST['pelvis'])
        reach_to_foot = feet[side][0] - (root+hip)
        available = sum(arm.data.bones[b+side].length*1000 for b in ('thigh','shin')) - 1
        max_z = feet[side][0].z - hip.z + sqrt(max(0,available**2 - reach_to_foot.x**2 - reach_to_foot.y**2))
        gap = max_z - root.z
        root.z -= max(-gap,0) + (1-rest)*max(0,6-abs(gap))**2/24
    for s, side in SIDES:
        hip = root + belt @ (REST['thigh'+side]-REST['pelvis'])
        fit_leg(rot,feet[side],hip,s,side,rest)

    # Local lean, counter-twist and overlap. The neck damps the rise and
    # twist of the ribs so that the eye line can remain stable.
    chest_yaw = torso + 5.95*weight*cos(phase-.22) + (1-motion)*(1.7*drift + 2.5)
    # The lamp shoulder is a little ahead at rest. The arms react before
    # the first heel lift and return after the last planted step.
    clear = arc(t,.005,.105,.645,.88) if start else arc(t,.005,.16,.825,.995) if turn else 0
    hanging = (ready if not fatigue else .84)*(1-clear)
    chest_yaw += 8*lift + 13*(mirror-reach) - 6*hanging
    chest_pitch = 4.2 - 1.6*breath + 5.7*weight + 10.2*tired + 4.8*sit + 18*lean
    chest_roll = (1.55 + 1.65*shift + 1.1*drift + 2*tired - 4*lift)
    chest_pitch -= ready*(1.85-.6*breath)
    chest_roll -= ready*(1.15+.42*drift)
    if slow:
        chest_pitch = 8.2 + 1.1*cos(2*phase-1.1)
        chest_yaw = 4.5*cos(phase-.22)
        chest_roll = 1.7 + 1.9*shift
    if run:
        chest_pitch = 19.8 + 2.2*sin(2*phase-.57)
        chest_yaw = 9*cos(phase+.18)
        chest_roll = 1.3 + 3.6*shift
    trunk = rz(chest_yaw) @ ry(chest_roll) @ rx(chest_pitch)
    rot['spine'] = belt.slerp(trunk,.36)
    rot['ribs'] = belt.slerp(trunk,.74)
    rot['chest'] = trunk
    nod = 3.2 + 2*sin(tau*t-.8) + 13.8*tired + 11*lean + 3.2*sit
    nod += .8*breath + 4*lift + 3*reach - 4*mirror
    nod += ready*(4.8-.95*sin(tau*t-.8))
    if run:
        nod = 6.8 + 1.45*sin(2*phase-1.15)
    glance = rz(chest_yaw+look) @ ry(chest_roll*.4 - 5*lift + 2.5*drift) @ rx(nod)
    rot['neck'] = trunk.slerp(glance,.48)
    rot['head'] = glance

    for s, side in SIDES:
        # Positive pitch is back, lateral extension is independent of swing.
        carrying = s==1 and not check
        load = int(carrying)
        raise_lamp = lift*load
        raise_elbow = arc(t,.102,.342,.624,.89)*raise_lamp if carrying else 0
        opening = (reach if s<0 else mirror)
        bending = (mirror if s<0 else reach)
        swing = weight * s*cos(phase - .28)
        # Clavicles glide with arm elevation, including the forward reach.
        clav = rz(chest_yaw - s*(5*raise_lamp+4*sit)) @ ry(chest_roll+s*(2*load-8*opening-8*raise_lamp-.7*breath)) @ rx(chest_pitch)
        rot['clavicle'+side] = clav
        upper = 'upper_arm'+side
        lower = 'forearm'+side
        hand = 'hand'+side
        az = torso + (chest_yaw-torso)*.5
        forward = 1.45*breath + 1.25*sin(tau*t-.25)
        pitch1 = 4 - 2.6*load + forward + (10 if load else 17)*swing
        pitch2 = -17 - 13*load + .7*forward + (11 if load else 22)*swing
        pitch1 -= 26*sit + 10*lean + 61*raise_lamp + 13*bending
        pitch2 -= 51*sit + 12*lean + 80*raise_lamp + 81*bending
        if check:
            pitch1 -= 40*sit
            pitch2 -= 66*sit
        pitch1 += 6*opening - 4*tired
        pitch2 += 8*opening - 10*tired
        side1 = 16 + 10*load + 2.2*sin(tau*t-.6) - 3.1*raise_elbow + 66*opening + 8*bending
        side2 = 8 + 14*load - 1.7*sin(tau*t-.8) - 14*raise_elbow + 69*opening - 10*bending
        # Upper arms fall beside the ribs. The free elbow sits a little
        # behind the wrist, the loaded one brings the lamp past the pocket.
        # Reserve extra clearance for a stride or a pivot.
        side1 += hanging*((15 if load else 12)-side1+.65*sin(tau*t-.6))
        side2 += hanging*((22 if load else 10)-side2-.6*sin(tau*t-.8))
        pitch1 += (-2 if load else 1)*hanging
        pitch2 += (1 if load else 3)*hanging
        if start:
            # Open the forearms before the forward leg reaches the side seam.
            lead = arc(t,.003,.111,.161,.30)
            side1 += (3 if load else 4)*lead
            side2 += (4 if load else 8)*lead
        if turn and not carrying:
            side1 += 4*clear
            side2 += 10*clear
            pitch2 -= 12*clear
        if carrying:
            # Spread the load across the forearm instead of flaring the elbow.
            side1 -= 6*weight
            side2 += 6*weight
            side1 += 3.5*sit + 2*raise_lamp + (8*shift**2 if turn else 0)
            side2 += 4.5*sit + 1.6*weight + (6*shift**2 if turn else 0)
            # Clear the flaring side panel as the raised foot starts to pivot.
            if turn:
                spread = arc(t,.036,.164,.267,.4)
                side1 += 3.0*spread
                side2 += 3.5*spread
        elif not check:
            # Settle the free hand over the right knee after the descent,
            # then withdraw it before pitching forward to stand again.
            rest_knee = arc(t,.248,.391,.589,.712) if clip=='坐下与起身' else 0
            side1 += 5.9*sit - 4*rest_knee
            side2 += 7*sit - 42*rest_knee
            pitch2 -= 26*sit - 9.65*rest_knee
            clear_coat = weight*(.33+.67*sin(phase)**2) + (1.6*shift**2 if turn else 0)
            side1 += 6.5*clear_coat
            side2 += 5.5*clear_coat
        if slow:
            pitch1 = 4 - 2*load + (6 if load else 13)*swing
            pitch2 = -14 - 18*load + (7 if load else 15)*s*cos(phase-.45)
        if run:
            # The bent load arm holds the lamp wide and steady. The free
            # elbow leads on the backswing; the wrist follows a little later.
            swing = s*cos(phase+.16)
            pitch1 = (7+11*swing) if load else (15+34*swing)
            pitch2 = (-48+10*s*cos(phase-.12)) if load else (-61+29*s*cos(phase-.13))
            side1 = 25 if load else 19 + 4*swing
            side2 = 26 if load else 7 + 6*swing
        for name, target, lateral, pitch in [(upper,lower,side1,pitch1),(lower,hand,side2,pitch2)]:
            v = REST[target] - REST[name]
            desired = rx(pitch) @ ry(-s*lateral) @ -Z
            # Carry the underside of the sleeve towards the crook of the
            # elbow instead of twisting the distal forearm during elevation.
            directed = v.rotation_difference(desired)
            axis_roll = rx(pitch) @ ry(-s*lateral) @ v.rotation_difference(-Z)
            twist = ramp(-pitch, 27, 99)
            rot[name] = rz(az) @ directed.slerp(axis_roll,twist)
        wrist = -5 + .75*forward + (6 if load else 15)*swing - 57*sit - 55*raise_lamp
        wrist -= 66*bending - 9*opening + 6*tired
        wrist -= (5 if load else 4)*ready
        if run:
            wrist = (-18+6*swing) if load else pitch2+12
        if check: wrist -= 59*sit
        hand_rotation = rx(wrist) @ ry(s*(30-65*opening-7*bending))
        if not carrying and not check:
            hand_rotation = rz(-12*rest_knee) @ hand_rotation @ rz(28*rest_knee)
        rot[hand] = rz(az) @ hand_rotation

    # Parent-space channels, derived in rest space. No frame change or
    # dependency-graph update is needed between consecutive limb solves.
    for name, world in rot.items():
        b = arm.pose.bones[name]
        if name=='pelvis':
            b.location = AXIS[name].inverted() @ ((root-REST[name])*.001)
        parent = rot.get(b.parent.name, Quaternion()) if b.parent else Quaternion()
        local = AXIS[name].inverted() @ parent.inverted() @ world @ AXIS[name]
        if check and not name.startswith(('pelvis','thigh','shin','foot','toe')):
            local = local.slerp(Quaternion(),rest)
        b.rotation_mode = 'QUATERNION'
        b.rotation_quaternion = local.normalized()
