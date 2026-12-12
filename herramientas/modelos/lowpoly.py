# Prototipo del estilo D (anguloso, low poly): tres futbolistas y un render.
# Uso: Blender -b --python herramientas/modelos/lowpoly.py -- salida.png
import bpy, bmesh, math, sys
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
esc = bpy.context.scene

def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1]

MATS = {}
def mat(color, rug=0.75):
    if color in MATS: return MATS[color]
    m = bpy.data.materials.new(color); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    b = nt.nodes.new('ShaderNodeBsdfPrincipled'); sal = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(b.outputs[0], sal.inputs[0])
    b.inputs['Base Color'].default_value = lin(color); b.inputs['Roughness'].default_value = rug
    MATS[color] = m; return m

def objeto(nombre, bm, color):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(nombre); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(nombre, me); esc.collection.objects.link(o)
    o.data.materials.append(mat(color)); CREADOS.append(o); return o
CREADOS = []

def torno(nombre, anillos, color, n=8, base=(0, 0, 0)):
    """Sólido facetado por anillos (z, rx, ry, dx, dy[, inclina]). n lados, cara plana al frente."""
    bm = bmesh.new(); capas = []
    for a in anillos:
        z, rx, ry, dx, dy = a[:5]; k = a[5] if len(a) > 5 else 0
        if rx < 1e-6:
            capas.append([bm.verts.new((base[0] + dx, base[1] + dy, z))]); continue
        capa = []
        for i in range(n):
            t = 2 * math.pi * (i + 0.5) / n
            x, y = rx * math.cos(t), ry * math.sin(t)
            capa.append(bm.verts.new((base[0] + dx + x, base[1] + dy + y, z - k * y)))
        capas.append(capa)
    for A, B in zip(capas, capas[1:]):
        if len(A) == 1: [bm.faces.new((A[0], B[(i + 1) % n], B[i])) for i in range(n)]
        elif len(B) == 1: [bm.faces.new((A[i], A[(i + 1) % n], B[0])) for i in range(n)]
        else: [bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i])) for i in range(n)]
    if len(capas[0]) > 1: bm.faces.new(list(reversed(capas[0])))
    if len(capas[-1]) > 1: bm.faces.new(capas[-1])
    return objeto(nombre, bm, color)

def cono(nombre, base, punta, r, color, n=4, giro=0.0):
    base, punta = Vector(base), Vector(punta)
    eje = (punta - base).normalized()
    u = eje.cross(Vector((0, 0, 1)) if abs(eje.z) < 0.9 else Vector((1, 0, 0))).normalized(); v = eje.cross(u)
    bm = bmesh.new()
    anillo = [bm.verts.new(base + (u * math.cos(giro + 2 * math.pi * i / n) + v * math.sin(giro + 2 * math.pi * i / n)) * r) for i in range(n)]
    p = bm.verts.new(punta)
    for i in range(n): bm.faces.new((anillo[i], anillo[(i + 1) % n], p))
    bm.faces.new(list(reversed(anillo)))
    return objeto(nombre, bm, color)

def caja(nombre, centro, medida, color, inclina_y=0.0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * medida[0], v.co.y * medida[1], v.co.z * medida[2]))
        v.co.z += inclina_y * v.co.x
        v.co += Vector(centro)
    return objeto(nombre, bm, color)

def gema(nombre, centro, r, color, esc_=(1, 1, 1)):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r)
    for v in bm.verts: v.co = Vector((v.co.x * esc_[0], v.co.y * esc_[1], v.co.z * esc_[2])) + Vector(centro)
    return objeto(nombre, bm, color)

def futbolista(x0, *a, **k):
    CREADOS.clear()
    _futbolista(x0, *a, **k)
    # Cabeza de caricatura: todo lo de la cabeza crece 1.3 desde el cuello
    piv = Vector((x0, 0, 1.5))
    for o in CREADOS:
        if o.type == 'MESH' and o.name.split('.')[0] in CABEZA:
            for v in o.data.vertices: v.co = piv + (v.co - piv) * 1.3
CABEZA = {'Cabeza', 'Pelo', 'Ojo', 'Pupila', 'Ceja', 'Oreja', 'Nariz', 'Boca', 'Labio', 'Punta', 'Copete'}

def _futbolista(x0, piel, pelo, peinado, numero, hombros=1.0, camisa='#d22a2d', short='#1e3a5f', bota='#1f2937', ceja=0.0, quijada=1.0):
    oscura = '#2a1a10'
    B = (x0, 0, 0)
    for s in (1, -1):
        X = x0 + s * 0.1
        caja('Bota', (X, -0.035, 0.065), (0.12, 0.26, 0.07), bota)
        caja('Suela', (X, -0.035, 0.018), (0.13, 0.28, 0.035), '#f1f5f9')
        torno('Pierna', [(0.09, .045, .045, 0, 0), (0.3, .062, .062, 0, .008), (0.47, .05, .05, 0, 0), (0.72, .078, .078, 0, 0)], piel, 6, (X, 0, 0))
        torno('Media', [(0.08, .052, .052, 0, 0), (0.3, .068, .068, 0, .008), (0.42, .058, .058, 0, 0)], camisa, 6, (X, 0, 0))
        torno('Franja', [(0.37, .061, .061, 0, .004), (0.405, .06, .06, 0, .002)], '#ffffff', 6, (X, 0, 0))
        torno('ShortPierna', [(0.6, .1, .1, 0, 0), (0.86, .1, .1, s * -0.01, 0)], short, 6, (X, 0, 0))
        # Brazo: manga, brazo musculoso, codo, antebrazo y mano
        ax = 0.27 * hombros
        torno('Hombro', [(1.25, .075 * hombros, .08, s * (ax + .01), 0), (1.36, .1 * hombros, .095, s * ax, 0), (1.45, .06, .07, s * (ax - .04), 0)], camisa, 6, B)
        torno('Manga', [(1.22, .088, .085, s * (ax + .02), 0), (1.42, .09, .09, s * ax, 0)], camisa, 6, B)
        torno('Brazo', [(0.88, .038, .034, s * (ax + .07), -.01), (0.97, .055, .05, s * (ax + .065), -.01), (1.07, .048, .046, s * (ax + .05), 0), (1.2, .072, .068, s * (ax + .03), 0), (1.3, .07, .07, s * (ax + .02), 0)], piel, 6, B)
        torno('Muneca', [(0.93, .058, .053, s * (ax + .068), -.01), (0.98, .058, .053, s * (ax + .065), -.01)], '#ffffff', 6, B)
        gema('Mano', (x0 + s * (ax + .072), -0.012, 0.84), 0.052, piel, (0.8, 0.9, 1.1))
        # Cara: ojos, cejas, oreja
        caja('Ojo', (x0 + s * 0.052, -0.128, 1.705), (0.04, 0.01, 0.034), '#ffffff')
        caja('Pupila', (x0 + s * 0.047, -0.134, 1.703), (0.018, 0.01, 0.024), oscura)
        caja('Ceja', (x0 + s * 0.054, -0.132, 1.745), (0.055, 0.02, 0.018 + 0.008 * ceja), pelo, inclina_y=s * (0.25 + 0.2 * ceja))
        caja('Oreja', (x0 + s * 0.14, 0.0, 1.69), (0.03, 0.05, 0.065), piel)
    torno('Cintura', [(0.8, .19, .12, 0, 0), (0.95, .19, .12, 0, 0)], short, 8, B)
    w = hombros
    torno('Torso', [(0.9, .17, .11, 0, 0), (1.08, .19, .12, 0, 0), (1.3, .26 * w, .145, 0, 0), (1.42, .2 * w, .12, 0, .005)], camisa, 8, B)
    torno('Cuello', [(1.38, .065, .06, 0, .01), (1.53, .06, .055, 0, .015)], piel, 6, B)
    torno('Collar', [(1.4, .085, .075, 0, .008), (1.44, .075, .068, 0, .01)], '#ffffff', 6, B)
    q = quijada
    torno('Cabeza', [(1.5, .075 * q, .065, 0, -.02), (1.57, .125 * q, .11, 0, -.01), (1.68, .138, .128, 0, 0), (1.8, .132, .125, 0, .005), (1.87, .095, .095, 0, .01)], piel, 8, B)
    cono('Nariz', (x0, -0.12, 1.665), (x0, -0.175, 1.64), 0.026, '#c07a50', 3, giro=math.pi / 2)
    caja('Boca', (x0 + 0.005, -0.127, 1.595), (0.065, 0.012, 0.022), '#ffffff', inclina_y=0.15)
    caja('Labio', (x0 + 0.005, -0.126, 1.582), (0.07, 0.012, 0.008), '#7a1d1d', inclina_y=0.15)
    # Pelo
    if peinado == 'rapado':
        torno('Pelo', [(1.74, .142, .133, 0, .006, .5), (1.84, .136, .13, 0, .008), (1.9, .09, .09, 0, .012)], pelo, 8, B)
    else:
        torno('Pelo', [(1.74, .146, .137, 0, .006, .6), (1.86, .14, .134, 0, .01), (1.93, .1, .1, 0, .015)], pelo, 8, B)
    if peinado == 'puntas':
        for (bx, by, bz, px, py, pz, r) in [(0, -.06, 1.9, 0, -.12, 2.05, .07), (-.07, -.03, 1.9, -.13, -.06, 2.02, .06), (.07, -.03, 1.9, .14, -.05, 2.03, .06),
                                             (0, .04, 1.92, 0, .06, 2.07, .07), (-.08, .05, 1.88, -.16, .09, 1.98, .06), (.08, .05, 1.88, .16, .1, 1.98, .06), (0, .1, 1.85, 0, .19, 1.92, .06)]:
            cono('Punta', (x0 + bx, by, bz), (x0 + px, py, pz), r, pelo, 4, giro=0.6)
    elif peinado == 'plano':
        torno('Copete', [(1.86, .13, .125, 0, .01), (2.0, .125, .12, 0, .0), (2.01, .1, .1, 0, 0)], pelo, 8, B)
    caja('Numero', (x0, -0.15, 1.17), (0.001, 0.001, 0.001), camisa)
    bpy.ops.object.text_add(location=(x0, -0.157, 1.11))
    t = bpy.context.active_object; t.data.body = str(numero); t.data.align_x = 'CENTER'; t.data.size = 0.15; t.data.extrude = 0.004
    t.rotation_euler = (math.radians(90), 0, 0); t.data.materials.append(mat('#ffffff'))

futbolista(-0.95, '#e8b48c', '#3b2414', 'puntas', 10, 1.0)
futbolista(0.0, '#a96e45', '#111111', 'plano', 7, 1.12, ceja=1.0, quijada=1.12)
futbolista(0.95, '#f3d2b3', '#c99a55', 'rapado', 4, 0.92, bota='#1d4ed8', quijada=0.92)

# Piso, mundo y luces
fondo_m = bpy.data.materials.new('fondo'); fondo_m.use_nodes = True; nt = fondo_m.node_tree; nt.nodes.clear()
em = nt.nodes.new('ShaderNodeEmission'); em.inputs[0].default_value = lin('#2c4560'); nt.links.new(em.outputs[0], nt.nodes.new('ShaderNodeOutputMaterial').inputs[0])
bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 6, 0), rotation=(math.radians(90), 0, 0)); bpy.context.active_object.data.materials.append(fondo_m)
bpy.ops.mesh.primitive_plane_add(size=12); p = bpy.context.active_object; p.data.materials.append(mat('#2c4560', 0.95))
esc.world = bpy.data.worlds.new('M'); esc.world.use_nodes = True
fondo = esc.world.node_tree.nodes.get('Background') or esc.world.node_tree.nodes.new('ShaderNodeBackground')
if not fondo.outputs[0].links:
    sw = esc.world.node_tree.nodes.get('World Output') or esc.world.node_tree.nodes.new('ShaderNodeOutputWorld'); esc.world.node_tree.links.new(fondo.outputs[0], sw.inputs[0])
fondo.inputs[0].default_value = lin('#2c4560'); fondo.inputs[1].default_value = 0.6
def sol(rot, e, color):
    l = bpy.data.lights.new('L', 'SUN'); l.energy = e; l.color = lin(color)[:3]; l.angle = 0.1
    o = bpy.data.objects.new('L', l); esc.collection.objects.link(o); o.rotation_euler = [math.radians(a) for a in rot]
sol((50, 0, 30), 3.2, '#fff1dc')
sol((70, 0, -60), 0.9, '#bcd2ff')
sol((60, 0, 170), 2.2, '#ffffff')
cam = bpy.data.objects.new('C', bpy.data.cameras.new('C')); esc.collection.objects.link(cam); esc.camera = cam
cam.location = (1.2, -5.6, 1.45); cam.data.lens = 52
d = Vector((0, 0, 0.98)) - cam.location; cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
esc.render.engine = 'BLENDER_EEVEE_NEXT'
esc.eevee.taa_render_samples = 32
esc.view_settings.view_transform = 'Standard'
esc.render.resolution_x, esc.render.resolution_y = 1400, 1000
esc.render.filepath = sys.argv[sys.argv.index('--') + 1]
bpy.ops.render.render(write_still=True)
print('LISTO')
