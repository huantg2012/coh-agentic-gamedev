"""Bake independent hand, cloth and lantern movement onto the same production armature."""
from math import atan2, cos, degrees, sin, tau, radians
from collections import defaultdict

V=Vector
Q=Quaternion
X,Y,Z=motion['X'],motion['Y'],motion['Z']
RX,RY,RZ=motion['rx'],motion['ry'],motion['rz']
A,BASE=motion['AXIS'],motion['REST']
bones=arm.pose.bones
clips=dict(motion['CLIPS'])
if args.stage==4:
    clips={'关节检查':motion['CHECK_SECONDS']}
if args.clips:
    clips={c:clips[c] for c in args.clips}
locations=['pelvis']
if args.stage>4:
    locations+=['Lantern','Satchel']+ [b.name for b in bones if b.name.startswith('skirt.')]

def orient(name,relative):
    # Rotation expressed in the parent's undeformed coordinate frame.
    b=bones[name]
    b.rotation_mode='QUATERNION'
    b.rotation_quaternion=(A[name].inverted() @ relative @ A[name]).normalized()

def fingers(s,clip,t):
    side='.L' if s>0 else '.R'
    d=V((s*72,-30,-103)).normalized()
    n=d.cross(V((s*32,60,4))).normalized()*s
    q=n.cross(d)*s
    check=clip=='关节检查'
    if check:
        a=t*motion['CHECK_SECONDS']
        c=motion['arc'](a,.8,1.65,1.82,2.46) if s==1 else motion['arc'](a,2.22,2.87,3.1,3.64)
        c+=motion['arc'](a,3.88,4.4,4.7,5.22)
        c*=.79
    else:
        # The fingers hang partially curled until the keeper breaks into a run.
        close=.28 if clip=='疲惫待机' else .75 if clip=='跑步' else .49
        c=1 if s==1 else close+.035*sin(t*tau)+(.24-close)*motion['sit_amount'](clip,t)
    for j,digit in enumerate(['little','ring','middle','index','thumb']):
        parent=Q()
        for k in range(3):
            name=f'{digit}.0{k+1}'+side
            start=(bones[name].bone.tail_local-bones[name].bone.head_local).normalized()
            if digit=='thumb':
                end=(d*(1-.27*k)+q*(.22+.36*k)-n*(.52-.31*k)).normalized()
            else:
                a=radians([37,113,163][k]+(1.6-j)*4)
                end=(d*cos(a)-n*sin(a)+q*(j-1.5)*.045).normalized()
            target=Q().slerp(start.rotation_difference(end),c)
            orient(name,parent.inverted() @ target)
            parent=target
    return d*130-q*4-n*34

def transform(name):
    b=bones[name]
    if not b.parent:
        return BASE[name]+A[name] @ (b.location*1000),A[name] @ b.rotation_quaternion @ A[name].inverted()
    pn=b.parent.name
    p,r=transform(pn)
    return p+r @ (BASE[name]-BASE[pn]+A[name] @ (b.location*1000)),r @ A[name] @ b.rotation_quaternion @ A[name].inverted()

def drape(clip,t):
    seat=motion['sit_amount'](clip,t)
    belt=transform('pelvis')[1]
    for s,side in [(1,'.L'),(-1,'.R')]:
        thigh=transform('thigh'+side)[1]
        direction=belt.inverted() @ thigh @ -Z
        angle=degrees(atan2(-direction.y,-direction.z))
        forward=max(0,angle)
        aft=max(0,-angle)
        wave=sin(t*tau+s*1.25)
        unload=motion['arc'](t,.5,.61,.66,.73) if clip=='坐下与起身' else 0
        # A wide pivot leads with the knee. Push out that side panel only.
        knee=belt.inverted() @ (transform('shin'+side)[0]-transform('pelvis')[0])
        open_angle=max(0,s*knee.x-132)*(.23 if clip=='原地转身' else .151)*(1-seat)
        # The narrower side seam needs extra room as the knee comes up.
        # Let the leading thigh carry the panel out and forward.
        knee_lift=motion['ramp'](forward,9,38)*(1-seat)
        # A running heel can rise behind the skirt while its thigh is
        # already advancing. Let the tail lift with the recovering boot.
        tail=0
        if clip=='跑步':
            phase=(t+(.5 if s<0 else 0))%1
            tail=motion['arc'](phase,.375,.53,.606,.773)
        rotations={
            'front':((forward*1.03+1.2+wave)*(1-seat)+82*seat, 4*seat+.26*open_angle, -8*seat, (39+22*unload)*seat),
            'side':((forward*.65-aft*.55+1.5*wave)*(1-seat)+50*seat-5*tail+5*knee_lift,
                    11*seat+open_angle+4*knee_lift, -10*seat, 98*seat),
            'back':(-aft-5.6-1.7*wave-7*seat-14*tail,1.5*seat+.35*open_angle, 20*seat, 75*seat),
        }
        orient('hem'+side,RX(32*seat+1.65*wave))
        for part,(pitch,spread,y,z) in rotations.items():
            name='skirt.'+part+side
            orient(name,RY(-s*spread) @ RX(-pitch))
            bones[name].location=A[name].inverted() @ V((s*(4+14*seat),y,z))*.001
        if s==1:
            name='Satchel'
            orient(name,RY(-6-17*seat) @ RX(-5-66*seat-.41*forward*(1-seat)))
            bones[name].location=A[name].inverted() @ V((47*seat,-24*seat,(26+14*unload)*seat))*.001

def sample(clip,t):
    motion['pose'](clip,t)
    grip=fingers(1,clip,t)
    fingers(-1,clip,t)
    if args.stage==4:return None
    drape(clip,t)
    pos,rot=transform('hand.L')
    return pos+rot @ grip

def pendulum(path,seconds):
    # Solve a damped pendulum forced by grip acceleration, with a cyclic boundary
    # condition and a 24 cm effective length. Damping represents friction in the bail.
    dt=1/30
    p=np.array([tuple(x) for x in path[:-1]])*.001
    def shift(a,j):return np.roll(a,j,axis=0)
    for i in range(3):p=.5*p+.25*(shift(p,1)+shift(p,-1))
    accel=(shift(p,-1)+shift(p,1)-2*p)/dt**2
    ang=np.zeros(2);velocity=ang.copy()
    result=[]
    for cycle in range(1+int(12/seconds)+1):
        result=[]
        for force in accel:
            for i in range(4):
                velocity-=(ang*max(4,9.81+force[2])+force[:2]*.64+velocity*1.14)*dt/(.24*4)
                ang+=velocity*(dt/4)
            result.append(.30*np.tanh(ang/.30))
    return result+[result[0]]

def lamp(hand,angles):
    p,q=transform('hand.L')
    direction=q @ V((.43,.90,.06))
    yaw=degrees(atan2(direction.y,direction.x))
    rot=RY(-degrees(angles[0])) @ RX(degrees(angles[1])) @ RZ(yaw)
    name='Lantern'
    orient(name,q.inverted() @ rot)
    bones[name].location=A[name].inverted() @ (q.inverted() @ (hand-p)-(BASE[name]-BASE['hand.L']))*.001

def bake(clip,seconds):
    count=round(seconds*30)
    frames=list(range(1,count+2))
    if args.stage!=4:
        path=[sample(clip,i/count) for i in range(count+1)]
        angles=pendulum(path,seconds)
    tracks=defaultdict(list)
    for i in range(count+1):
        t=i/count
        hand=sample(clip,t)
        if hand is not None:lamp(hand,angles[i])
        for b in bones:
            track=tracks[b.name,'rotation_quaternion']
            r=b.rotation_quaternion.copy()
            if track and track[-1].dot(r)<0:r.negate()
            track.append(r)
        for name in locations:tracks[name,'location'].append(bones[name].location.copy())
    action=bpy.data.actions.new(clip)
    action.use_fake_user=True
    arm.animation_data_create().action=action
    for (name,key),points in tracks.items():
        path=bones[name].path_from_id(key)
        for index,values in enumerate(zip(*points)):
            curve=action.fcurve_ensure_for_datablock(arm,path,index=index,group_name=name)
            curve.keyframe_points.add(len(values))
            curve.keyframe_points.foreach_set('co',np.column_stack((frames,values)).astype(np.float32).ravel())
            curve.keyframe_points.foreach_set('interpolation',np.full(len(values),1,dtype=np.int32))
            curve.update()
    action.use_frame_range=True
    action.frame_start=1
    action.frame_end=count+1
    print('Baked',clip,seconds,len(tracks))
    arm.animation_data.action=None
    return action

actions=[bake(name,duration) for name,duration in clips.items()]
arm.animation_data.action=actions[0]
scene.frame_start=1
scene.frame_end=int(actions[0].frame_end)
scene.frame_set(1)
bpy.context.view_layer.update()
