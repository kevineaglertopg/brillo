"""Renders the Naki apartment (messy base, and one layer per clean room). Usage: python apt.py OUT SCALE SAMPLES shot[,shot]
shot = '' (all messy) | 'all' | any of k,b,d,l for clean kitchen, bath, bedroom, living"""
import bpy, sys, math, random, json
from mathutils import Vector
OUT, SCALE, SAMPLES, SHOTS = sys.argv[1], float(sys.argv[2]), int(sys.argv[3]), sys.argv[4].split(',')
W, H = 1600, 1400
def hexc(h):
    h = h.lstrip('#'); f = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return tuple(f(int(h[i:i+2], 16) / 255) for i in (0, 2, 4)) + (1,)
DUST = hexc('#b9ab90')
_m = {}
def mat(col, rough=.55, grime=0.0, kind=None, emit=0, col2=None, scale=1.0, metal=0):
    key = (col, rough, grime, kind, emit, col2, scale, metal)
    if key in _m: return _m[key]
    m = bpy.data.materials.new(str(key)); 
    if hasattr(m,'use_nodes'): m.use_nodes = True
    nt = m.node_tree; N, L = nt.nodes, nt.links
    p = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal
    tc = N.new('ShaderNodeTexCoord'); geo = N.new('ShaderNodeNewGeometry')
    src = N.new('ShaderNodeRGB'); src.outputs[0].default_value = hexc(col); out = src.outputs[0]
    if kind in ('wood', 'tile', 'check'):
        if kind == 'check':
            t = N.new('ShaderNodeTexChecker'); t.inputs['Scale'].default_value = scale; t.inputs['Color1'].default_value = hexc(col); t.inputs['Color2'].default_value = hexc(col2); L.new(geo.outputs['Position'], t.inputs['Vector'])
        else:
            t = N.new('ShaderNodeTexBrick'); L.new(geo.outputs['Position'], t.inputs['Vector'])
            t.inputs['Color1'].default_value = hexc(col); t.inputs['Color2'].default_value = hexc(col2 or col); t.inputs['Scale'].default_value = 1
            t.inputs['Mortar'].default_value = tuple(c * .55 for c in hexc(col)[:3]) + (1,); t.inputs['Mortar Size'].default_value = .008
            t.inputs['Brick Width'].default_value = 1.5 if kind == 'wood' else scale; t.inputs['Row Height'].default_value = .2 if kind == 'wood' else scale
            if kind == 'tile': t.offset = 0; t.inputs['Mortar Size'].default_value = .012
        out = t.outputs['Color']
    if grime:
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1.7; n.inputs['Detail'].default_value = 7; n.inputs['Roughness'].default_value = .65; L.new(geo.outputs['Position'], n.inputs['Vector'])
        r = N.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .36; r.inputs['From Max'].default_value = .66; r.inputs['To Min'].default_value = grime * .35; r.inputs['To Max'].default_value = min(1, grime * 1.25); L.new(n.outputs[0], r.inputs['Value'])
        mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; L.new(r.outputs[0], mx.inputs['Factor']); 
        a, b_ = [i for i in mx.inputs if i.type == 'RGBA']; L.new(out, a); b_.default_value = DUST
        out = next(o for o in mx.outputs if o.type == 'RGBA'); p.inputs['Roughness'].default_value = .9
    L.new(out, p.inputs['Base Color'])
    if emit: p.inputs['Emission Color'].default_value = hexc(col); p.inputs['Emission Strength'].default_value = emit
    _m[key] = m; return m

def fin(o, m, bevel=0, seg=4, smooth=True):
    o.data.materials.append(m)
    if smooth:
        for f in o.data.polygons: f.use_smooth = True
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'
        wn = o.modifiers.new('w', 'WEIGHTED_NORMAL')
    return o
_n = [0]
def eps():
    """a hair of extra size, different for each piece: faces that share a plane render black otherwise"""
    _n[0] += 1; return (_n[0] * 7 % 23) * .00025
def box(x, y, z, w, d, h, m, r=.03, rot=0, tilt=(0, 0)):
    """x,y centre; z bottom"""
    e = eps(); w, d, h = w + e, d + e, h + e
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z + h / 2), rotation=(tilt[0], tilt[1], rot)); o = bpy.context.object
    o.scale = (w, d, h); bpy.ops.object.transform_apply(location=False, rotation=False); return fin(o, m, min(r, .49 * min(w, d, h)))
def cyl(x, y, z, r, h, m, r2=None, bev=.01, rot=(0, 0, 0), v=48):
    h += eps()
    bpy.ops.mesh.primitive_cone_add(vertices=v, radius1=r, radius2=r if r2 is None else r2, depth=h, location=(x, y, z + h / 2), rotation=rot); return fin(bpy.context.object, m, bev, 3)
def ball(x, y, z, r, m, s=(1, 1, 1), rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=r, location=(x, y, z), rotation=rot); o = bpy.context.object; o.scale = s; return fin(o, m)
def cushion(x, y, z, w, d, h, m, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z), rotation=rot); o = bpy.context.object; o.scale = (w, d, h); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = 3; 
    for e in o.data.vertices: pass
    b = o.modifiers.new('b', 'BEVEL'); b.width = min(w, d, h) * .3; b.segments = 2; o.modifiers.move(1, 0); return fin(o, m)
def rumple(x, y, z, w, d, m, amp=.12, seed=1, rot=0, sc=2.6, sag=.0, thick=.03):
    """crumpled cloth"""
    from mathutils import noise
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=60, y_subdivisions=60, size=1, location=(x, y, z), rotation=(0, 0, rot)); o = bpy.context.object
    for v in o.data.vertices:
        px, py = v.co.x, v.co.y; n = noise.noise(Vector((px * sc * w + seed * 7.3, py * sc * d, seed))); n2 = noise.noise(Vector((px * sc * 2.3 * w, py * sc * 2.3 * d + seed, seed + 4)))
        e = max(abs(px), abs(py)) * 2; ang = math.atan2(py, px)
        k = 1 + .22 * noise.noise(Vector((math.cos(ang) * 1.4, math.sin(ang) * 1.4, seed * 3.1)))
        v.co.x = px * w * k; v.co.y = py * d * k
        v.co.z = (abs(n) * 1.7 + abs(n2) * .7) * amp * (1 - .55 * e ** 3) + .01 - sag * max(0, e - .7)
    s = o.modifiers.new('t', 'SOLIDIFY'); s.thickness = thick; s.offset = 1; return fin(o, m)
def torus(x, y, z, r, r2, m, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=r2, location=(x, y, z), rotation=rot, major_segments=48); return fin(bpy.context.object, m)
def light(x, y, z, e, r=.12, col=(1, .72, .4)):
    bpy.ops.object.light_add(type='POINT', location=(x, y, z)); o = bpy.context.object; o.data.energy = e; o.data.shadow_soft_size = r; o.data.color = col
def plant(x, y, z, s, g, pot, droop=0, seed=1):
    rnd = random.Random(seed); cyl(x, y, z, .13 * s, .26 * s, pot, .17 * s); cyl(x, y, z + .24 * s, .15 * s, .02 * s, mat('#4a3427'))
    for i in range(15):
        a = i * 2.4; t = .35 + .5 * rnd.random() + droop; L = (.45 + .4 * rnd.random()) * s
        c = Vector((math.cos(a) * math.sin(t), math.sin(a) * math.sin(t), math.cos(t))) * L * .62
        ball(x + c.x, y + c.y, z + .28 * s + c.z, L * .5, g, (.3, .06, 1), (0, t, a))

WALL, GREEN, GREEN2, COB, SKY, OAK, WHITE, AMB, INK = '#f7f3ea', '#0f4d37', '#1f7a57', '#1f45b0', '#b5def5', '#d9a878', '#ffffff', '#ffbd59', '#10245c'
T = .14; LOW = .72; HI = 2.35

def shell():
    slab = mat('#ffffff', .6); box(4, 3.5, -.34, 8.5, 7.5, .32, slab, .06)
    w = mat(WALL, .8); cap = w
    # tall back walls, with real window openings
    def wall(x0, y0, x1, y1, h, m, z=0): box((x0 + x1) / 2, (y0 + y1) / 2, z, abs(x1 - x0) or T, abs(y1 - y0) or T, h, m, .015)
    def tall_y(y, spans, wins, x0=-T, x1=8 + T/2):   # wall along x at y
        cuts = sorted(wins); cx = x0
        for a, b, zb, zt in cuts:
            wall(cx, y, a, y, HI, w); wall(a, y, b, y, zb, w); wall(a, y, b, y, HI - zt, w, zt); cx = b
        wall(cx, y, x1, y, HI, w)
    tall_y(7 + T/2, None, [(.75, 2.35, 1.12, 1.98), (3.75, 4.5, 1.35, 1.95), (5.75, 7.25, 1.05, 2.0)])
    cy = -T/2
    for a, b, zb, zt in [(1.0, 2.9, .85, 2.0)]:
        wall(-T/2, cy, -T/2, a, HI, w); wall(-T/2, a, -T/2, b, zb, w); wall(-T/2, a, -T/2, b, HI - zt, w, zt); cy = b
    wall(-T/2, cy, -T/2, 7, HI, w)
    fr, gl = mat(WHITE, .4), mat('#a9d8f3', .1, emit=.35)
    def win_y(a, b, zb, zt):
        y = 7 + T/2; box((a+b)/2, y + .05, zb, b-a, .02, zt-zb, gl, .001)
        for xx in (a + .03, (a+b)/2, b - .03): box(xx, y, zb, .05, .07, zt-zb, fr, .008)
        for zz in (zb, zt - .05): box((a+b)/2, y, zz, b-a, .07, .05, fr, .008)
        box((a+b)/2, y - .1, zb - .05, b-a + .12, .16, .045, fr, .01)
    win_y(.75, 2.35, 1.12, 1.98); win_y(3.75, 4.5, 1.35, 1.95); win_y(5.75, 7.25, 1.05, 2.0)
    box(-T/2 - .05, 1.95, .85, .02, 1.9, 1.15, gl, .001)
    for yy in (1.03, 1.95, 2.87): box(-T/2, yy, .85, .07, .05, 1.15, fr, .008)
    for zz in (.85, 1.95): box(-T/2, 1.95, zz, .07, 1.9, .05, fr, .008)
    # low inner and front walls, doors left open
    for a in [(0, 4, 1.7, 4), (2.55, 4, 3.75, 4), (4.55, 4, 5, 4), (3.2, 4, 3.2, 7), (5, 3.95, 5, 7), (5, 2.9, 5, 3.05), (5, 2.9, 8, 2.9)]: wall(*a, LOW, cap)
    wall(8 + T/2, -T, 8 + T/2, 7, .26, cap); wall(-T, -T/2, 2.6, -T/2, .26, cap); wall(3.6, -T/2, 8, -T/2, .26, cap)
    # doors
    d = mat(COB, .45)
    for x, y, a, h in [(1.74, 3.96, -105, LOW), (3.79, 3.96, -78, LOW), (2.62, .02, 62, .95)]:
        a = math.radians(a); L = .78; box(x + math.cos(a) * L/2, y + math.sin(a) * L/2, .015, L, .045, h - .015, d, .01, a)
        ball(x + math.cos(a) * (L - .08) + math.sin(a) * .04, y + math.sin(a) * (L - .08) - math.cos(a) * .04, h * .72, .03, mat(AMB, .3))
    # painted inner faces, cut around the windows
    def paint_y(x0, x1, col, win):
        p = mat(col, .85); a, b, zb, zt = win; y = 6.994
        for l, r_, z0, z1 in [(x0, a, 0, HI), (b, x1, 0, HI), (a, b, 0, zb), (a, b, zt, HI)]: box((l + r_) / 2, y, z0, r_ - l, .012, z1 - z0 - .004, p, .001)
    paint_y(0, 3.13, '#dbe9dd', (.75, 2.35, 1.12, 1.98)); paint_y(3.27, 4.93, '#cfe7f5', (3.75, 4.5, 1.35, 1.95)); paint_y(5.07, 8, '#bfd3f3', (5.75, 7.25, 1.05, 2.0))
    p = mat('#f3dfbd', .85); q = mat('#dbe9dd', .85)
    for l, r_, z0, z1 in [(0, 1.0, 0, HI), (2.9, 4, 0, HI), (1.0, 2.9, 0, .85), (1.0, 2.9, 2.0, HI)]: box(.006, (l + r_) / 2, z0, .012, r_ - l, z1 - z0 - .004, p, .001)
    box(.006, 5.5, 0, .012, 3, HI - .004, q, .001)

def kitchen(clean):
    g = 0 if clean else .8; gs = g * .55
    box(1.6, 5.5, -.02, 3.2, 3, .03, mat('#ffffff', .3, g, 'check', col2='#bcdcf0', scale=2.0), .001)
    cab, top, st = mat(GREEN, .45, gs), mat('#fbf6ec', .25, g * .8), mat('#cfd6dc', .25, gs, metal=.7)
    # tiles
    box(1.62, 6.985, .9, 3.1, .02, .3, mat('#ffffff', .2, gs), .001)
    # run along back wall
    box(1.95, 6.68, .08, 2.4, .6, .8, cab, .015); box(1.95, 6.66, .88, 2.45, .66, .05, top, .012)
    for i in range(4): box(1.05 + i * .6, 6.37, .14, .56, .02, .7, mat(GREEN2, .45, gs), .008); box(1.05 + i * .6, 6.35, .74, .2, .02, .02, mat('#e8c98d', .3, metal=.8), .005)
    # run along left wall
    box(.31, 5.2, .08, .6, 1.15, .8, cab, .015); box(.33, 5.2, .88, .66, 1.2, .05, top, .012)
    for i in range(2): box(.62, 4.92 + i * .57, .14, .02, .53, .7, mat(GREEN2, .45, gs), .008); box(.64, 4.92 + i * .57, .74, .02, .2, .02, mat('#e8c98d', .3, metal=.8), .005)
    # fridge
    fr = mat(SKY, .3, gs); box(.42, 6.52, .04, .74, .8, 1.95, fr, .07); box(.795, 6.52, 1.3, .015, .74, .015, mat('#6f9db8'), .001); box(.82, 6.22, .75, .03, .03, .42, st, .01); box(.82, 6.22, 1.42, .03, .03, .3, st, .01)
    # hob, sink, tap
    box(1.25, 6.66, .93, .56, .48, .012, mat('#1b2230', .15, gs), .01)
    for a in (-.13, .13):
        for b in (-.11, .11): cyl(1.25 + a, 6.66 + b, .94, .08, .008, mat('#39465c', .4), bev=.002)
    box(2.35, 6.62, .925, .56, .4, .012, st, .03); box(2.35, 6.62, .93, .48, .32, .012, mat('#8fa0ac', .3, gs, metal=.5), .03)
    cyl(2.35, 6.86, .93, .018, .26, st); cyl(2.35, 6.78, 1.17, .015, .18, st, rot=(math.pi/2, 0, 0))
    # shelf with bowls
    box(-.0 + .15, 5.2, 1.55, .26, 1.1, .04, mat(OAK, .5), .01)
    for i, c in enumerate([COB, WHITE, AMB]): cyl(.15, 4.85 + i * .32, 1.59, .06, .1, mat(c, .3, gs), .1)
    if clean:
        plant(2.95, 6.72, .93, .55, mat(GREEN2, .5), mat(WHITE, .4), seed=3)
        ball(.3, 5.0, 1.0, .06, mat('#f2a03c', .4)); ball(.4, 5.08, 1.0, .06, mat('#d94f3a', .4)); ball(.28, 5.13, 1.0, .06, mat('#8fbf4a', .4)); cyl(.33, 5.06, .93, .1, .05, mat(OAK), .16)
        cyl(1.25 + .13, 6.66 + .11, .95, .1, .12, mat(COB, .25)); cyl(1.38, 6.77, 1.07, .1, .015, mat(COB, .25)); ball(1.38, 6.77, 1.1, .02, st)
        box(.3, 5.55, .93, .06, .3, .24, mat(OAK), .02, tilt=(0, .15))
        cyl(2.85, 4.4, 0, .15, .42, mat(WHITE, .4)); cyl(2.85, 4.4, .42, .155, .04, mat(COB, .4))
    else:
        rnd = random.Random(4); pl = [mat(WHITE, .35, .3), mat(SKY, .35, .35), mat('#e9ddc6', .4, .3)]
        z = .94
        for i in range(7): cyl(2.32 + rnd.uniform(-.03, .03), 6.6 + rnd.uniform(-.03, .03), z, .1, .022, pl[i % 3], .15, .004); z += .03
        cyl(2.62, 6.55, .93, .05, .11, pl[1]); cyl(2.72, 6.72, .93, .045, .1, mat(AMB, .3, .3)); cyl(1.9, 6.65, .93, .14, .16, mat('#5b6470', .35, .3)); cyl(1.86, 6.62, 1.02, .015, .34, mat(OAK), rot=(.5, .5, 0))
        for i in range(3): cyl(.34, 4.85 + i * .27, .93, .09, .02, pl[i], .13, .004)
        cyl(.5, 5.5, .97, .035, .2, mat('#3d7a4f', .15), rot=(0, 1.57, .4)); box(.3, 5.55, .93, .3, .24, .05, mat('#c99a5f', .8), .01, .3)
        cyl(1.38, 6.77, .95, .11, .1, mat('#5b6470', .35, .4))
        # bin overflowing and a bag
        cyl(2.85, 4.4, 0, .15, .42, mat(WHITE, .4, .5)); 
        for i in range(6): ball(2.85 + rnd.uniform(-.09, .09), 4.4 + rnd.uniform(-.09, .09), .46 + rnd.uniform(0, .09), .07, mat(['#e8dcc4', '#c99a5f', '#9db3bf'][i % 3], .8), (1, .8, .7))
        ball(2.45, 4.5, .2, .24, mat('#2f3a4c', .35), (1, .9, .85)); cyl(2.45, 4.5, .36, .05, .12, mat('#2f3a4c', .35), .09)
        for i in range(5): ball(2.0 + rnd.uniform(-.5, .5), 4.9 + rnd.uniform(-.4, .4), .03, .045, mat(['#e8dcc4', '#c99a5f'][i % 2], .8), (1, .8, .6))
        for x, y, r in [(1.5, 5.6, .24), (1.72, 5.45, .13), (2.2, 5.9, .11)]: cyl(x, y, .011, r, .003, mat('#a8895c', .25), bev=.001)

def bath(clean):
    g = 0 if clean else .78; gs = g * .5; cer = mat(WHITE, .15, gs)
    box(4.1, 5.5, -.02, 1.8, 3, .03, mat('#d5ebf7', .3, g, 'tile', col2='#c3e1f2', scale=.3), .001)
    box(4.1, 6.985, 0, 1.66, .02, 1.25, mat('#8ec5e6', .2, gs), .001)
    # tub along the back
    box(4.1, 6.55, 0, 1.6, .78, .56, cer, .12); box(4.1, 6.55, .5, 1.36, .56, .075, mat('#9fd3ee' if clean else '#b3a98e', .05), .1)
    cyl(3.42, 6.8, .56, .02, .2, mat('#cfd6dc', .2, metal=.8)); cyl(3.42, 6.72, .74, .017, .16, mat('#cfd6dc', .2, metal=.8), rot=(math.pi/2, 0, 0))
    # toilet by the right wall, basin on the left
    box(4.8, 5.45, .3, .2, .44, .5, cer, .05); cyl(4.45, 5.45, 0, .13, .36, cer, .2, .03); ball(4.45, 5.45, .36, .24, cer, (1.1, .85, .28))
    if clean: cyl(4.45, 5.45, .4, .23, .035, cer, .22, .015)
    else: box(4.67, 5.45, .42, .04, .4, .42, cer, .02, tilt=(0, .12)); cyl(4.45, 5.45, .425, .15, .01, mat('#7d8f99'))
    box(3.5, 5.3, .0, .42, .75, .6, mat(COB, .45, gs), .03); box(3.5, 5.3, .6, .46, .8, .06, cer, .03); cyl(3.52, 5.3, .655, .16, .012, mat('#b9cfdb', .2, gs)); cyl(3.34, 5.3, .66, .015, .16, mat('#cfd6dc', .2, metal=.8))
    if clean:
        box(4.1, 5.0, .012, .8, .5, .03, mat(COB, .95), .015); 
        for i, c in enumerate([WHITE, SKY, WHITE]): box(3.5, 5.58, .66 + i * .05, .24, .18, .048, mat(c, .95), .02)
        cyl(4.8, 5.45, .8, .05, .1, mat(WHITE, .9)); plant(4.78, 6.55, .56, .4, mat(GREEN2, .5), mat(AMB, .4), seed=8)
        box(4.1, 6.18, .2, .6, .03, .38, mat(WHITE, .95), .015)
    else:
        rumple(4.0, 4.95, .015, .85, .6, mat(WHITE, .95, .35), .2, 3, .4); rumple(4.55, 4.6, .015, .55, .45, mat(COB, .95, .3), .16, 5, 1.1)
        rumple(4.3, 6.2, .58, .5, .35, mat(SKY, .95, .4), .1, 9, .3, sag=.6)
        cyl(3.5, 4.55, .06, .055, .1, mat(WHITE, .9), rot=(1.57, 0, .5)); box(3.75, 4.66, .012, .5, .1, .006, mat(WHITE, .9), .002, .45)
        for i, c in enumerate([AMB, COB, GREEN2]): cyl(3.42 + i * .1, 5.55 + (i % 2) * .07, .66, .03, .14, mat(c, .3, .2), .025)
        cyl(3.95, 5.55, .04, .035, .16, mat(AMB, .3, .2), rot=(1.57, 0, .9))
        for x, y, r in [(4.1, 5.75, .2), (4.3, 5.85, .1), (3.85, 5.3, .08)]: cyl(x, y, .011, r, .003, mat('#7f9aa8', .05), bev=.001)

def bedroom(clean):
    g = 0 if clean else .78; gs = g * .5
    box(6.5, 4.95, -.02, 3, 4.1, .03, mat('#dcae80', .45, g, 'wood', col2='#cf9c6c'), .001)
    pass
    # rug
    box(6.55, 4.75, .012, 2.4, 1.5, .03, mat('#f4ead7', .95, g), .015, 0 if clean else .13)
    # bed, head to the back wall
    wd = mat(OAK, .5, gs); box(6.5, 6.9, .1, 1.95, .1, 1.05, mat(GREEN, .8, gs), .06); box(6.5, 5.85, .1, 1.8, 2.1, .2, wd, .03); box(6.5, 5.86, .3, 1.74, 2.0, .24, mat(WHITE, .9, gs), .08)
    if clean:
        for x in (6.08, 6.92): cushion(x, 6.55, .66, .72, .42, .24, mat(WHITE, .9), (.35, 0, 0))
        cushion(6.5, 6.3, .66, .52, .3, .2, mat(AMB, .9), (.5, 0, 0))
        box(6.5, 5.42, .36, 1.86, 1.24, .25, mat(COB, .85), .09); box(6.5, 6.0, .4, 1.88, .3, .235, mat(SKY, .85), .08)
    else:
        cushion(6.0, 6.45, .66, .72, .42, .24, mat(WHITE, .9, .35), (.3, .2, .5)); cushion(5.55, 4.75, .15, .7, .42, .24, mat(WHITE, .9, .4), (0, .1, .9))
        rumple(6.72, 5.5, .54, 1.75, 1.7, mat(COB, .85, .28), .42, 11, .35, 1.9, .5, .05); rumple(6.1, 5.0, .52, .9, .9, mat(SKY, .85, .35), .2, 14, .8, 2.2, .4)
    # side tables and lamps
    for x in (5.3, 7.7):
        box(x, 6.72, .1, .4, .42, .42, wd, .03); cyl(x, 6.74, .52, .07, .03, mat(COB, .3)); cyl(x, 6.74, .52, .02, .22, mat(COB, .3))
        cyl(x, 6.74, .72, .15, .22, mat('#ffe2a8' if clean else '#cdbf9f', .8, emit=.9 if clean else 0), .1, .005)
        if clean: light(x, 6.45, .95, 5)
    # curtains
    for a, b in [(5.42, 5.78), (7.22, 7.58)]:
        for i in range(5): cyl(a + (b - a) * (i + .5) / 5, 6.93, .75 if clean else .75 + .07 * (i % 2), .045, 1.42, mat(WHITE, .9, gs), v=16)
    cyl(6.5, 6.93, 2.17, .018, 2.4, mat('#e8c98d', .3, metal=.8), rot=(0, math.pi/2, 0)).location.z = 2.17
    # dresser by the low front wall
    box(7.2, 3.22, .06, 1.2, .42, .62, wd, .03)
    for i in range(3): box(6.82 + i * .38, 3.44, .14, .34, .02, .46, mat('#e6bd90', .5, gs), .01)
    if clean:
        plant(6.8, 3.22, .68, .6, mat(GREEN2, .5), mat(WHITE, .4), seed=5); box(7.5, 3.22, .68, .34, .24, .05, mat(COB), .01); box(7.52, 3.22, .73, .3, .2, .04, mat(AMB), .01, .2)
    else:
        rumple(7.2, 3.25, .7, .8, .5, mat(AMB, .95, .3), .16, 21, .2, sag=.4); rumple(7.3, 4.2, .02, .8, .6, mat('#d94f3a', .95, .3), .22, 23, .7); rumple(6.4, 3.7, .02, .7, .55, mat(GREEN2, .95, .3), .2, 27, 2.1)
        rumple(5.6, 3.75, .02, .45, .35, mat(WHITE, .95, .3), .14, 31, .4)
        for x, y, r in [(6.9, 3.95, .3), (7.05, 4.0, 1.2)]: box(x, y, .02, .11, .28, .08, mat(INK, .5, .3), .035, r)

def living(clean):
    g = 0 if clean else .78; gs = g * .5; wd = mat(OAK, .5, gs)
    box(2.5, 2, -.02, 5, 4, .03, mat('#dcae80', .45, g, 'wood', col2='#cf9c6c'), .001); box(6.5, 1.45, -.02, 3, 2.9, .03, mat('#dcae80', .45, g, 'wood', col2='#cf9c6c'), .001)
    cyl(2.15, 1.95, .012, 1.35, .03, mat('#f4ead7', .95, g), bev=.01, v=96)
    if clean: torus(2.15, 1.95, .04, 1.2, .02, mat(COB, .95))
    # sofa against the left wall
    so = mat(GREEN2, .9, gs); box(.55, 1.95, .1, .86, 2.2, .3, so, .1); box(.22, 1.95, .2, .3, 2.2, .62, so, .12)
    for y in (.92, 2.98): box(.55, y, .1, .9, .24, .5, so, .1)
    for y in (1.48, 2.42): 
        if clean or y > 2: box(.62, y, .38, .7, .9, .18, mat('#2a8a64', .9, gs), .08)
        else: box(1.2, 1.1, .1, .7, .9, .18, mat('#2a8a64', .9, gs), .08, .5, (.0, -.35))
    # coffee table
    tx, ty = 2.0, 1.95; cyl(tx, ty, .34, .48, .05, wd, bev=.015, v=80)
    for i in range(3): cyl(tx + .3 * math.cos(i * 2.09), ty + .3 * math.sin(i * 2.09), .02, .025, .33, wd)
    # floor lamp
    cyl(.35, 3.55, 0, .15, .03, mat(COB, .3)); cyl(.35, 3.55, 0, .016, 1.45, mat(COB, .3)); cyl(.35, 3.55, 1.4, .24, .3, mat('#ffe2a8' if clean else '#cdbf9f', .8, emit=.9 if clean else 0), .16, .005)
    if clean: light(.62, 3.35, 1.3, 10, .15)
    # picture on the left wall
    if clean: box(.02, 3.45, 1.35, .03, .0 + .62, .62, mat(WHITE), .01) ; box(.045, 3.45, 1.42, .02, .48, .48, mat(COB), .005); ball(.055, 3.45, 1.68, .13, mat(AMB, .6), (.1, 1, 1)); 
    # console and tv on the low bedroom wall side
    box(6.6, 2.62, .06, 1.7, .36, .36, wd, .03); box(6.6, 2.7, .46, 1.25, .05, .68, mat('#182030', .15, gs), .02)
    # table and chairs
    cx, cy = 6.2, 1.15; cyl(cx, cy, .62, .62, .05, mat(WHITE, .35, gs), bev=.015, v=80); cyl(cx, cy, 0, .06, .62, mat(WHITE, .4, gs)); cyl(cx, cy, 0, .32, .03, mat(WHITE, .4, gs))
    def chair(a, tip=False):
        dx, dy = math.cos(a), math.sin(a); R = .82; before = set(bpy.data.objects); x, y = cx + dx * R, cy + dy * R; m = mat(COB, .5, gs)
        box(x, y, .38, .42, .42, .06, m, .025, a); box(x + dx * .2, y + dy * .2, .44, .05, .4, .42, m, .02, a)
        for u in (-.16, .16):
            for v in (-.16, .16): cyl(x + u * dx - v * dy, y + u * dy + v * dx, 0, .02, .4, wd)
        if tip:
            e = bpy.data.objects.new('e', None); bpy.context.collection.objects.link(e); bpy.context.view_layer.update()
            for o in set(bpy.data.objects) - before - {e}: 
                mw = o.matrix_world.copy(); o.parent = e; o.matrix_parent_inverse.identity(); o.matrix_basis = mw
            from mathutils import Matrix
            e.matrix_world = Matrix.Translation((4.15, 1.2, .23)) @ Matrix.Rotation(1.57, 4, 'X') @ Matrix.Rotation(.4, 4, 'Z') @ Matrix.Translation((-x, -y, 0))
    chair(.15); chair(1.75); chair(3.3); chair(4.7 if clean else 4.2, not clean)
    pot = mat(AMB, .4, gs)
    plant(4.45, 3.5, 0, 1.25, mat(GREEN2 if clean else '#8a8f4a', .5, gs), pot, 0 if clean else .5, 2)
    if clean:
        cushion(.5, 1.25, .7, .16, .46, .42, mat(AMB, .9), (0, -.3, .2)); cushion(.5, 2.65, .7, .16, .46, .42, mat(SKY, .9), (0, -.3, -.2)); cushion(.55, 2.35, .68, .14, .38, .34, mat(COB, .9), (0, -.3, -.1))
        box(tx - .1, ty + .1, .39, .3, .22, .04, mat(COB), .008, .3); box(tx - .1, ty + .1, .43, .26, .19, .035, mat(WHITE), .008, .5); cyl(tx + .2, ty - .15, .39, .05, .13, mat(WHITE, .3), .035)
        for i in range(5): ball(tx + .2 + .05 * math.cos(i * 1.3), ty - .15 + .05 * math.sin(i * 1.3), .6 + .02 * (i % 3), .045, mat(['#ffffff', AMB, '#f7a8b8'][i % 3], .7)); 
        cyl(tx + .2, ty - .15, .5, .008, .12, mat(GREEN2))
        cyl(cx, cy, .67, .12, .05, mat(COB, .3), .2); [ball(cx + .07 * math.cos(i * 2.1), cy + .07 * math.sin(i * 2.1), .76, .065, mat(['#f2a03c', '#8fbf4a', '#d94f3a'][i], .4)) for i in range(3)]
    else:
        rnd = random.Random(9)
        cushion(2.9, 1.05, .12, .46, .42, .17, mat(AMB, .9, .3), (.1, .1, .5)); cushion(1.35, 3.0, .12, .46, .42, .17, mat(SKY, .9, .35), (0, .15, 1.1))
        rumple(.75, 2.5, .57, .9, 1.0, mat('#e9ddc6', .95, .3), .22, 41, .3, sag=.5)
        # pizza box, cups, bottles
        pb = mat('#c99a5f', .8); box(tx - .08, ty + .05, .39, .4, .4, .04, pb, .008, .3); box(tx - .2, ty + .22, .42, .4, .02, .38, pb, .005, .3, (-.35, 0)); cyl(tx - .08, ty + .05, .43, .16, .015, mat('#eeb04c', .6)); 
        for i in range(4): cyl(tx - .08 + rnd.uniform(-.1, .1), ty + .05 + rnd.uniform(-.1, .1), .44, .025, .012, mat('#d94f3a'))
        cyl(tx + .3, ty - .12, .39, .04, .1, mat(WHITE, .5), .05); cyl(tx + .22, ty - .28, .43, .04, .1, mat('#d94f3a', .5), .05, rot=(1.57, 0, .6))
        for x, y, r, c in [(3.2, 2.3, .6, '#3d7a4f'), (2.7, 2.85, 2.0, '#8a5a30'), (3.75, 1.4, 1.1, '#3d7a4f')]: cyl(x, y, -.02, .05, .24, mat(c, .15), bev=.02, rot=(1.57, 0, r)); cyl(x + .17 * math.sin(r), y - .17 * math.cos(r), -.0, .018, .12, mat(c, .15), rot=(1.57, 0, r))
        for i in range(7): box(rnd.uniform(3, 4.7), rnd.uniform(.4, 2.6), .013 + i * .007, .2, .28, .006, mat(WHITE, .8, .2), .001, rnd.uniform(0, 3))
        for i in range(9): ball(rnd.uniform(1, 5), rnd.uniform(.3, 3.2), .04, .05, mat(['#e8dcc4', '#9db3bf', '#ffffff'][i % 3], .9, .2), (1, .85, .75))
        for i in range(3): cyl(cx - .25 + i * .22, cy + .15 * (i - 1), .67, .1, .02, mat([WHITE, SKY, WHITE][i], .35, .35), .15, .004)
        cyl(cx + .25, cy + .25, .67, .04, .1, mat(AMB, .4, .2), .05)
        for x, y, r in [(5.1, .8, .2), (5.3, .65, .11), (3.4, .6, .15)]: cyl(x, y, .011, r, .003, mat('#a37a4b', .2), bev=.001)
        box(7.45, .5, .0, .5, .4, .34, mat('#c99a5f', .85), .01, .4)

ROOMS = dict(k=kitchen, b=bath, d=bedroom, l=living)
FLOOR = dict(k=[(0, 4), (3.2, 4), (3.2, 7), (0, 7)], b=[(3.2, 4), (5, 4), (5, 7), (3.2, 7)], d=[(5, 2.9), (8, 2.9), (8, 7), (5, 7)], l=[(0, 0), (8, 0), (8, 2.9), (5, 2.9), (5, 4), (0, 4)])

def scene(clean):
    _n[0] = 0; bpy.ops.wm.read_factory_settings(use_empty=True); _m.clear(); sc = bpy.context.scene
    shell()
    for k, f in ROOMS.items(): f(k in clean)
    bpy.ops.mesh.primitive_plane_add(size=60, location=(4, 3.5, -.36)); bpy.context.object.is_shadow_catcher = True
    w = bpy.data.worlds.new('w'); sc.world = w
    if hasattr(w,'use_nodes'): w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.80, .90, 1, 1); bg.inputs[1].default_value = .62
    bpy.ops.object.light_add(type='SUN', rotation=(math.radians(38), math.radians(20), math.radians(28))); s = bpy.context.object.data; s.energy = 3.0; s.angle = math.radians(5); s.color = (1, .94, .84)
    cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    cam.type = 'PERSP'; cam.lens = 85; tgt = Vector((3.95, 3.35, .35)); az, el = math.radians(-52), math.radians(43); dist = 28.5
    co.location = tgt + Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el))) * dist; co.rotation_euler = (tgt - co.location).to_track_quat('-Z', 'Y').to_euler()
    r = sc.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y = W, H; r.resolution_percentage = int(100 * SCALE); r.film_transparent = True
    c = sc.cycles; c.device = 'CPU'; c.samples = SAMPLES; c.use_denoising = True; c.use_adaptive_sampling = True; c.adaptive_threshold = .03; c.max_bounces = 5; c.seed = 1; c.sample_clamp_indirect = 4
    sc.view_settings.view_transform = 'AgX' if False else 'Standard'; sc.view_settings.look = 'None'; sc.view_settings.exposure = -.3
    r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'
    bpy.context.view_layer.update(); return sc, co

for sh in SHOTS:
    clean = set('kbdl') if sh == 'all' else set(sh)
    sc, co = scene(clean); sc.render.filepath = f'{OUT}/{sh or "messy"}.png'; bpy.ops.render.render(write_still=True)
from bpy_extras.object_utils import world_to_camera_view as wv
json.dump({k: [[round(p.x, 4), round(1 - p.y, 4)] for p in (wv(sc, co, Vector((x, y, 0))) for x, y in pts)] for k, pts in FLOOR.items()}, open(f'{OUT}/rooms.json', 'w'))
