# Copa Cantera: modelo base del futbolista en estilo anguloso (low poly, caras planas).
# Genera herramientas/modelos/futbolista-crudo.glb con:
#   - Cuerpo: una malla con piezas rígidas pegadas a sus huesos y morphs (delgado, robusto, hombros).
#   - Cabeza: cara, orejas, nariz, boca y ojos en una malla, con morphs de quijada, mentón, mejillas,
#     cara larga, frente, nariz (grande, respingada, ancha, aguileña), orejas y ojos.
#   - Variantes: Pelo_* (7 peinados), Ceja_* (4 cejas) y Acc_* (muñequera, gafete de capitán, cinta).
# Uso: /Applications/Blender.app/Contents/MacOS/Blender -b --python herramientas/modelos/futbolista.py
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

AQUI = os.path.dirname(os.path.abspath(__file__))
SALIDA = os.path.join(AQUI, 'futbolista-crudo.glb')

bpy.ops.wm.read_factory_settings(use_empty=True)
esc = bpy.context.scene

def smooth(t): t = max(0.0, min(1.0, t)); return t * t * (3 - 2 * t)
def entre(v, a, b): return smooth((v - a) / (b - a))

# ------------------------------------------------------------------ Materiales (el nombre es la "parte"; el juego pone el color)
MATS = {}
COLOR = {'piel': '#e8b48c', 'camisa': '#d22a2d', 'franja': '#ffffff', 'short': '#1e3a5f', 'medias': '#d22a2d', 'bota': '#1f2937',
         'suela': '#f1f5f9', 'ojo': '#ffffff', 'iris': '#2a1a10', 'boca': '#7a1d1d', 'dientes': '#ffffff', 'pelo': '#3b2414',
         'accesorio': '#ffffff', 'capitan': '#facc15'}
def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1]
def mat(nombre):
    if nombre in MATS: return MATS[nombre]
    m = bpy.data.materials.new(nombre); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    b = nt.nodes.new('ShaderNodeBsdfPrincipled'); nt.links.new(b.outputs[0], nt.nodes.new('ShaderNodeOutputMaterial').inputs[0])
    b.inputs['Base Color'].default_value = lin(COLOR[nombre]); b.inputs['Roughness'].default_value = 0.75
    MATS[nombre] = m; return m

def objeto(nombre, bm, material):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(nombre); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(nombre, me); esc.collection.objects.link(o)
    o.data.materials.append(mat(material))
    return o

# ------------------------------------------------------------------ Piezas facetadas
def torno(nombre, anillos, material, n=8, base=(0, 0, 0)):
    """Sólido por anillos (z, rx, ry, dx, dy[, inclina]); n lados con una cara plana al frente."""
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
    return objeto(nombre, bm, material)

def cono(nombre, base, punta, r, material, n=4, giro=0.0):
    base, punta = Vector(base), Vector(punta)
    eje = (punta - base).normalized()
    u = eje.cross(Vector((0, 0, 1)) if abs(eje.z) < 0.9 else Vector((1, 0, 0))).normalized(); v = eje.cross(u)
    bm = bmesh.new()
    anillo = [bm.verts.new(base + (u * math.cos(giro + 2 * math.pi * i / n) + v * math.sin(giro + 2 * math.pi * i / n)) * r) for i in range(n)]
    p = bm.verts.new(punta)
    for i in range(n): bm.faces.new((anillo[i], anillo[(i + 1) % n], p))
    bm.faces.new(list(reversed(anillo)))
    return objeto(nombre, bm, material)

def caja(nombre, centro, medida, material, inclina=0.0, ahusa=0.0):
    """Caja; `inclina` sube el lado +x; `ahusa` angosta la parte de arriba."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        x, y, z = v.co
        f = 1 - ahusa * (z + 0.5)
        v.co = Vector((x * medida[0] * f, y * medida[1] * f, z * medida[2]))
        v.co.z += inclina * v.co.x
        v.co += Vector(centro)
    return objeto(nombre, bm, material)

def gema(nombre, centro, r, material, e=(1, 1, 1)):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r)
    for v in bm.verts: v.co = Vector((v.co.x * e[0], v.co.y * e[1], v.co.z * e[2])) + Vector(centro)
    return objeto(nombre, bm, material)

def unir(nombre, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.active_object; o.name = nombre; o.data.name = nombre
    return o

def grupo(o, nombre):
    vg = o.vertex_groups.get(nombre) or o.vertex_groups.new(name=nombre)
    vg.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
    return o

# ------------------------------------------------------------------ Cuerpo: piezas rígidas con morphs por pieza
PIEZAS = []
def pieza(o, hueso, tipo, s=0):
    """tipo: torso, panza, brazo, pierna, fijo. s: lado (+1 izquierda/+x, -1 derecha)."""
    grupo(o, hueso)
    o.shape_key_add(name='Basis', from_mix=False)
    vs = [v.co.copy() for v in o.data.vertices]
    cx = sum(v.x for v in vs) / len(vs); cy = sum(v.y for v in vs) / len(vs)
    def clave(nombre, f):
        k = o.shape_key_add(name=nombre, from_mix=False)
        for i, c in enumerate(vs): k.data[i].co = f(c.copy())
    def escala(c, ex, ey):
        return Vector((cx + (c.x - cx) * ex, cy + (c.y - cy) * ey, c.z))
    if tipo in ('torso', 'panza'):
        clave('delgado', lambda c: escala(c, 0.84, 0.86))
        def rob(c):
            r = escala(c, 1.14, 1.16)
            if tipo == 'panza' and c.y < 0: r.y -= 0.035 * smooth(1 - abs(c.z - 0.98) / 0.16)
            return r
        clave('robusto', rob)
        clave('hombros', lambda c: Vector((c.x * (1 + 0.2 * entre(c.z, 1.18, 1.4)), c.y, c.z)))
    elif tipo in ('brazo', 'pierna'):
        clave('delgado', lambda c: escala(c, 0.82, 0.82))
        clave('robusto', lambda c: escala(c, 1.14, 1.14))
        clave('hombros', lambda c: c + Vector((s * 0.045, 0, 0)) if tipo == 'brazo' else c)
    else:
        clave('delgado', lambda c: c); clave('robusto', lambda c: c)
        clave('hombros', lambda c: c + Vector((s * 0.045, 0, 0)) if s and c.z > 0.7 else c)
    PIEZAS.append(o)
    return o

AX = 0.27
for s in (1, -1):
    X = s * 0.1
    pieza(caja('Bota', (X, -0.035, 0.065), (0.12, 0.26, 0.07), 'bota', ahusa=0.15), f'pie.{"L" if s > 0 else "R"}', 'fijo')
    pieza(caja('Suela', (X, -0.035, 0.018), (0.13, 0.28, 0.035), 'suela'), f'pie.{"L" if s > 0 else "R"}', 'fijo')
    L = 'L' if s > 0 else 'R'
    pieza(torno('Espinilla', [(0.09, .045, .045, 0, 0), (0.3, .062, .062, 0, .008), (0.47, .05, .05, 0, 0)], 'piel', 6, (X, 0, 0)), f'pierna.{L}', 'pierna', s)
    pieza(torno('Media', [(0.08, .052, .052, 0, 0), (0.3, .068, .068, 0, .008), (0.43, .058, .058, 0, 0)], 'medias', 6, (X, 0, 0)), f'pierna.{L}', 'pierna', s)
    pieza(torno('FranjaMedia', [(0.37, .062, .062, 0, .004), (0.405, .061, .061, 0, .002)], 'franja', 6, (X, 0, 0)), f'pierna.{L}', 'pierna', s)
    pieza(gema('Rodilla', (X, -0.005, 0.47), 0.052, 'piel'), f'pierna.{L}', 'pierna', s)
    pieza(torno('Muslo', [(0.46, .05, .05, 0, 0), (0.72, .078, .078, 0, 0), (0.86, .085, .085, 0, 0)], 'piel', 6, (X, 0, 0)), f'muslo.{L}', 'pierna', s)
    pieza(torno('ShortPierna', [(0.6, .1, .1, 0, 0), (0.88, .1, .1, s * -0.01, 0)], 'short', 6, (X, 0, 0)), f'muslo.{L}', 'pierna', s)
    pieza(caja('FranjaShort', (s * 0.197, 0, 0.74), (0.012, 0.05, 0.27), 'franja'), f'muslo.{L}', 'pierna', s)
    pieza(torno('Hombro', [(1.25, .075, .08, s * (AX + .01), 0), (1.36, .1, .095, s * AX, 0), (1.45, .06, .07, s * (AX - .04), 0)], 'camisa', 6), f'brazo.{L}', 'brazo', s)
    pieza(torno('Manga', [(1.2, .088, .085, s * (AX + .025), 0), (1.42, .09, .09, s * AX, 0)], 'camisa', 6), f'brazo.{L}', 'brazo', s)
    pieza(torno('RibeteManga', [(1.195, .09, .087, s * (AX + .025), 0), (1.225, .09, .087, s * (AX + .024), 0)], 'franja', 6), f'brazo.{L}', 'brazo', s)
    pieza(torno('BrazoArriba', [(1.06, .048, .046, s * (AX + .05), 0), (1.2, .072, .068, s * (AX + .03), 0), (1.3, .07, .07, s * (AX + .02), 0)], 'piel', 6), f'brazo.{L}', 'brazo', s)
    pieza(gema('Codo', (s * (AX + .05), 0, 1.07), 0.047, 'piel'), f'antebrazo.{L}', 'brazo', s)
    pieza(torno('Antebrazo', [(0.88, .038, .034, s * (AX + .07), -.01), (0.97, .055, .05, s * (AX + .065), -.01), (1.07, .048, .046, s * (AX + .05), 0)], 'piel', 6), f'antebrazo.{L}', 'brazo', s)
    pieza(gema('Mano', (s * (AX + .072), -0.012, 0.84), 0.052, 'piel', (0.8, 0.9, 1.1)), f'mano.{L}', 'fijo', s)
pieza(torno('Cintura', [(0.8, .19, .12, 0, 0), (0.95, .19, .12, 0, 0)], 'short', 8), 'cadera', 'panza')
pieza(torno('TorsoBajo', [(0.9, .17, .11, 0, 0), (1.08, .19, .12, 0, 0), (1.16, .215, .13, 0, 0)], 'camisa', 8), 'columna', 'panza')
pieza(torno('TorsoAlto', [(1.15, .214, .13, 0, 0), (1.3, .26, .145, 0, 0), (1.42, .2, .12, 0, .005)], 'camisa', 8), 'pecho', 'torso')
pieza(torno('Collar', [(1.4, .085, .075, 0, .008), (1.44, .075, .068, 0, .01)], 'franja', 6), 'pecho', 'torso')
pieza(torno('Cuello', [(1.38, .065, .06, 0, .01), (1.53, .06, .055, 0, .015)], 'piel', 6), 'cuello', 'fijo')
cuerpo = unir('Cuerpo', PIEZAS)

# ------------------------------------------------------------------ Cabeza (sin agrandar; al final crece K_CABEZA desde el cuello)
HC = Vector((0, 0, 1.68))
K_CABEZA = 1.3
PIV = Vector((0, 0, 1.5))
partes = [torno('Cabeza', [(1.5, .075, .065, 0, -.02), (1.57, .125, .11, 0, -.01), (1.68, .138, .128, 0, 0), (1.8, .132, .125, 0, .005), (1.87, .095, .095, 0, .01), (1.885, 0, 0, 0, .01)], 'piel', 8)]
for s in (1, -1):
    partes.append(grupo(caja('Oreja', (s * 0.14, 0.0, 1.69), (0.03, 0.05, 0.065), 'piel', ahusa=0.2), 'oreja'))
    partes.append(grupo(caja('Ojo', (s * 0.052, -0.124, 1.705), (0.04, 0.012, 0.034), 'ojo'), 'ojo'))
    partes.append(grupo(caja('Pupila', (s * 0.047, -0.131, 1.703), (0.018, 0.008, 0.024), 'iris'), 'ojo'))
nariz = cono('Nariz', (0, -0.118, 1.665), (0, -0.175, 1.64), 0.026, 'piel', 3, giro=math.pi / 2)
partes.append(grupo(nariz, 'nariz'))
partes.append(caja('Dientes', (0.005, -0.124, 1.595), (0.065, 0.012, 0.022), 'dientes', inclina=0.15))
partes.append(caja('Labio', (0.005, -0.123, 1.582), (0.07, 0.012, 0.008), 'boca', inclina=0.15))
cabeza = unir('Cabeza', partes)

def en(o, nombre):
    g = o.vertex_groups[nombre].index
    return {v.index for v in o.data.vertices if any(x.group == g for x in v.groups)}
NARIZ, OREJA, OJO = en(cabeza, 'nariz'), en(cabeza, 'oreja'), en(cabeza, 'ojo')
base = [v.co.copy() for v in cabeza.data.vertices]
punta = min(NARIZ, key=lambda i: base[i].y)
c_nariz = sum((base[i] for i in NARIZ), Vector()) / len(NARIZ)

def centro_lado(conj, i):
    lado = [j for j in conj if (base[j].x > 0) == (base[i].x > 0)]
    return sum((base[j] for j in lado), Vector()) / len(lado)

cabeza.shape_key_add(name='Basis', from_mix=False)
def morph(nombre, f):
    k = cabeza.shape_key_add(name=nombre, from_mix=False)
    for i, c in enumerate(base): k.data[i].co = f(i, c.copy())

def lejos(i): return i in NARIZ or i in OJO   # piezas de la cara que se mueven con la cara pero no se deforman
morph('mandibulaAncha', lambda i, c: Vector((c.x * (1 + 0.22 * entre(HC.z - c.z, 0.0, 0.11)), c.y, c.z)))
morph('mandibulaFina', lambda i, c: Vector((c.x * (1 - 0.26 * entre(HC.z - c.z, 0.02, 0.13)), c.y, c.z + 0.012 * entre(HC.z - c.z, 0.12, 0.18))))
morph('menton', lambda i, c: c + Vector((0, -0.025, -0.016)) * entre(HC.z - c.z, 0.13, 0.18) if c.y < 0.03 else c)
morph('mejillas', lambda i, c: c + Vector((math.copysign(0.018, c.x), -0.006, 0)) * smooth(1 - abs(c.z - 1.6) / 0.07) * entre(abs(c.x), 0.06, 0.12))
morph('caraLarga', lambda i, c: Vector((c.x * 0.95, c.y, HC.z + (c.z - HC.z) * 1.16)) if c.z < HC.z else c)
morph('frente', lambda i, c: c + Vector((0, -0.01, 0.012)) * entre(c.z, 1.74, 1.84) if c.y < 0 else c)
morph('narizGrande', lambda i, c: c_nariz + (c - c_nariz) * 1.55 if i in NARIZ else c)
morph('narizRespingada', lambda i, c: c + Vector((0, 0.012, 0.022)) if i == punta else c)
morph('narizAncha', lambda i, c: Vector((c_nariz.x + (c.x - c_nariz.x) * 1.8, c.y, c.z)) if i in NARIZ else c)
morph('narizAguilena', lambda i, c: c + Vector((0, -0.016, -0.02)) if i == punta else c)
morph('orejasGrandes', lambda i, c: (lambda m: m + (c - m) * 1.45)(centro_lado(OREJA, i)) if i in OREJA else c)
morph('ojosGrandes', lambda i, c: (lambda m: m + (c - m) * Vector((1.3, 1, 1.35)))(centro_lado(OJO, i)) if i in OJO else c)
morph('ojosChicos', lambda i, c: (lambda m: m + (c - m) * Vector((0.78, 1, 0.72)))(centro_lado(OJO, i)) if i in OJO else c)
morph('ojosAlmendrados', lambda i, c: (lambda m: m + (c - m) * Vector((1.2, 1, 0.62)))(centro_lado(OJO, i)) if i in OJO else c)
for g in list(cabeza.vertex_groups): cabeza.vertex_groups.remove(g)

# ------------------------------------------------------------------ Cejas, peinados y accesorios
def par(nombre, fn):
    return unir(nombre, [fn(1), fn(-1)])
par('Ceja_gruesa', lambda s: caja('c', (s * 0.054, -0.13, 1.745), (0.058, 0.02, 0.026), 'pelo', inclina=s * 0.12))
par('Ceja_fina', lambda s: caja('c', (s * 0.054, -0.128, 1.748), (0.056, 0.014, 0.011), 'pelo', inclina=s * 0.05))
par('Ceja_enojada', lambda s: caja('c', (s * 0.052, -0.131, 1.742), (0.058, 0.02, 0.022), 'pelo', inclina=s * 0.5))
unir('Ceja_arqueada', [caja('c', (s * x, -0.129, z), (0.032, 0.016, 0.016), 'pelo', inclina=s * t)
                        for s in (1, -1) for (x, z, t) in ((0.04, 1.744, 0.35), (0.07, 1.749, -0.45))])

def gorro(nombre, grosor=1.0, bajo=0.6):
    return torno(nombre, [(1.74, .142 + .004 * grosor, .133 + .004 * grosor, 0, .006, bajo), (1.86, .136 + .004 * grosor, .13 + .004 * grosor, 0, .01),
                          (1.93, .08 + .02 * grosor, .08 + .02 * grosor, 0, .015), (1.94, 0, 0, 0, .015)], 'pelo', 8)
unir('Pelo_corto', [gorro('g')])
unir('Pelo_rapado', [gorro('g', 0.0, 0.5)])
unir('Pelo_puntas', [gorro('g')] + [cono('p', (bx, by, bz), (px, py, pz), r, 'pelo', 4, giro=0.6) for (bx, by, bz, px, py, pz, r) in [
    (0, -.06, 1.9, 0, -.12, 2.05, .07), (-.07, -.03, 1.9, -.13, -.06, 2.02, .06), (.07, -.03, 1.9, .14, -.05, 2.03, .06),
    (0, .04, 1.92, 0, .06, 2.07, .07), (-.08, .05, 1.88, -.16, .09, 1.98, .06), (.08, .05, 1.88, .16, .1, 1.98, .06), (0, .1, 1.85, 0, .19, 1.92, .06)]])
unir('Pelo_copete', [gorro('g'), torno('c', [(1.86, .13, .125, 0, .01), (1.99, .12, .11, 0, -.02), (2.0, .09, .08, 0, -.025)], 'pelo', 8)])
unir('Pelo_rizado', [gorro('g', 2.0)] + [gema('r', (x, y, z), .05, 'pelo') for (x, y, z) in [
    (0, -.06, 1.9), (.08, -.04, 1.88), (-.08, -.04, 1.88), (.12, .03, 1.85), (-.12, .03, 1.85), (0, .02, 1.95),
    (.06, .09, 1.9), (-.06, .09, 1.9), (0, .12, 1.82), (.1, .1, 1.78), (-.1, .1, 1.78)]])
unir('Pelo_largo', [gorro('g', 1.5), caja('a', (0, 0.085, 1.66), (0.28, 0.1, 0.26), 'pelo', ahusa=-0.1),
                    caja('l', (0.135, 0.02, 1.71), (0.035, 0.16, 0.16), 'pelo'), caja('l', (-0.135, 0.02, 1.71), (0.035, 0.16, 0.16), 'pelo')])
unir('Pelo_despeinado', [gorro('g', 1.5)] + [cono('d', (bx, by, bz), (px, py, pz), .055, 'pelo', 4, giro=g) for (bx, by, bz, px, py, pz, g) in [
    (.02, -.08, 1.86, .09, -.16, 1.9, .3), (-.05, -.07, 1.87, -.12, -.13, 1.93, .9), (.08, -.02, 1.9, .17, .0, 1.98, .2),
    (-.08, .0, 1.91, -.15, .04, 2.0, 1.1), (0, .05, 1.93, .04, .1, 2.03, .5), (.04, .11, 1.86, .1, .2, 1.88, .7)]])
cinta = torno('Acc_cinta', [(1.765, .15, .141, 0, .006, .2), (1.795, .149, .14, 0, .007, .2)], 'accesorio', 8)
mun = torno('Acc_munequera', [(0.925, .059, .054, AX + .068, -.01), (0.98, .059, .054, AX + .065, -.01)], 'accesorio', 6)
cap = torno('Acc_capitan', [(1.11, .056, .053, AX + .045, 0), (1.16, .062, .059, AX + .04, 0)], 'capitan', 6)

# La cabeza y todo lo que lleva crece desde el cuello (estilo caricatura)
M = Matrix.Translation(PIV) @ Matrix.Scale(K_CABEZA, 4) @ Matrix.Translation(-PIV)
for o in bpy.data.objects:
    if o.type == 'MESH' and (o.name == 'Cabeza' or o.name.startswith(('Pelo_', 'Ceja_', 'Acc_cinta'))):
        o.data.transform(M, shape_keys=True)

# ------------------------------------------------------------------ Esqueleto (rígido: cada pieza sigue a un hueso)
bpy.ops.object.armature_add(location=(0, 0, 0))
arm = bpy.context.active_object; arm.name = 'Esqueleto'; arm.data.name = 'Esqueleto'
bpy.ops.object.mode_set(mode='EDIT')
eb = arm.data.edit_bones
eb.remove(eb[0])
def hueso(nombre, a, b, padre=None, conectar=False):
    h = eb.new(nombre); h.head = Vector(a); h.tail = Vector(b)
    if padre: h.parent = eb[padre]; h.use_connect = conectar
hueso('cadera', (0, 0, 0.86), (0, 0, 1.0))
hueso('columna', (0, 0, 1.0), (0, 0, 1.15), 'cadera', True)
hueso('pecho', (0, 0, 1.15), (0, 0, 1.4), 'columna', True)
hueso('cuello', (0, 0.01, 1.4), (0, 0.015, 1.52), 'pecho')
hueso('cabeza', (0, 0.015, 1.52), (0, 0.015, 1.95), 'cuello', True)
for L, s in (('L', 1), ('R', -1)):
    hueso(f'clavicula.{L}', (s * 0.06, 0, 1.38), (s * AX, 0, 1.38), 'pecho')
    hueso(f'brazo.{L}', (s * AX, 0, 1.38), (s * (AX + .05), 0, 1.07), f'clavicula.{L}', True)
    hueso(f'antebrazo.{L}', (s * (AX + .05), 0, 1.07), (s * (AX + .068), -0.01, 0.92), f'brazo.{L}', True)
    hueso(f'mano.{L}', (s * (AX + .068), -0.01, 0.92), (s * (AX + .074), -0.012, 0.79), f'antebrazo.{L}', True)
    hueso(f'muslo.{L}', (s * 0.1, 0, 0.86), (s * 0.1, 0, 0.47), 'cadera')
    hueso(f'pierna.{L}', (s * 0.1, 0, 0.47), (s * 0.1, 0, 0.1), f'muslo.{L}', True)
    hueso(f'pie.{L}', (s * 0.1, 0, 0.1), (s * 0.1, -0.13, 0.03), f'pierna.{L}', True)
bpy.ops.object.mode_set(mode='OBJECT')

def a_hueso(o, nombre=None):
    o.parent = arm
    m = o.modifiers.new('Esqueleto', 'ARMATURE'); m.object = arm
    if nombre: grupo(o, nombre)
a_hueso(cuerpo)
for o in list(bpy.data.objects):
    if o.type != 'MESH' or o is cuerpo: continue
    a_hueso(o, 'antebrazo.L' if o.name == 'Acc_munequera' else 'brazo.L' if o.name == 'Acc_capitan' else 'cabeza')
for o in bpy.data.objects:
    if o.type == 'MESH': o.data.name = o.name

bpy.ops.export_scene.gltf(filepath=SALIDA, export_format='GLB', export_skins=True, export_morph=True, export_morph_normal=False, export_try_sparse_sk=True,
                          export_animations=False, export_yup=True, export_apply=False, export_texcoords=False, export_materials='EXPORT')
print('LISTO', SALIDA)
