# Copa Cantera: piezas del futbolista en estilo anguloso (low poly, caras planas). Genera futbolista-crudo.glb;
# `node herramientas/modelos/construir-futbolista.mjs` lo compacta en public/modelos/ (ver README).
# El nombre de cada objeto es la pieza (Cuerpo, CuerpoSencillo, Cabeza, Ojos, Boca_*, Ceja_*, Pelo_*, Acc_*,
# Diseno_*, Portero_*) y el de cada material, la parte a la que el juego le pone color (personaje3d.js).
# Uso: /Applications/Blender.app/Contents/MacOS/Blender -b --python herramientas/modelos/futbolista.py
import bpy, bmesh, math, os
from mathutils import Vector
from mathutils.bvhtree import BVHTree

AQUI = os.path.dirname(os.path.abspath(__file__))
SALIDA = os.path.join(AQUI, 'futbolista-crudo.glb')
bpy.ops.wm.read_factory_settings(use_empty=True)
esc = bpy.context.scene
MATS = {}
def mat(n):
    if n not in MATS: MATS[n] = bpy.data.materials.new(n)
    return MATS[n]

def objeto(nombre, bm, material, abiertas=()):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if abiertas: bmesh.ops.delete(bm, geom=list(abiertas), context='FACES_ONLY')   # tapas que nadie ve
    me = bpy.data.meshes.new(nombre); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(nombre, me); esc.collection.objects.link(o)
    o.data.materials.append(mat(material)); return o

def arbol(o): return BVHTree.FromPolygons([v.co.copy() for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons])
def unir(nombre, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    objs[0].name = nombre; return objs[0]
def hueso_de(o, f):
    """f: nombre de hueso o función(co) → {hueso: peso}."""
    for v in o.data.vertices:
        for h, p in ({f: 1.0} if isinstance(f, str) else f(v.co)).items():
            (o.vertex_groups.get(h) or o.vertex_groups.new(name=h)).add([v.index], p, 'REPLACE')
    return o

# ------------------------------------------------------------------ Formas
def coser(bm, capas, tapas=(True, True)):
    n = max(len(c) for c in capas)
    for A, B in zip(capas, capas[1:]):
        for i in range(n):
            j = (i + 1) % n
            if len(A) == 1: bm.faces.new((A[0], B[j], B[i]))
            elif len(B) == 1: bm.faces.new((A[i], A[j], B[0]))
            else: bm.faces.new((A[i], A[j], B[j], B[i]))
    if tapas[0] and len(capas[0]) > 1: bm.faces.new(list(reversed(capas[0])))
    if tapas[1] and len(capas[-1]) > 1: bm.faces.new(capas[-1])
def sup(t, p):
    c, s = math.cos(t), math.sin(t)
    return math.copysign(abs(c) ** (2 / p), c), math.copysign(abs(s) ** (2 / p), s)
def torno(anillos, material, n=8, p=2.0, base=(0, 0), tapas=(True, True)):
    bm = bmesh.new(); capas = []
    for z, rx, ry, dx, dy in anillos:
        if rx < 1e-6: capas.append([bm.verts.new((base[0] + dx, base[1] + dy, z))]); continue
        capa = []
        for i in range(n):
            x, y = sup(2 * math.pi * (i + .5) / n, p)
            capa.append(bm.verts.new((base[0] + dx + rx * x, base[1] + dy + ry * y, z)))
        capas.append(capa)
    coser(bm, capas, tapas); return objeto('t', bm, material)
def mechon(pts, radios, material, n=4, plano=1.0, giro=0.6, normal=(0, 0, 1)):
    """Mechón curvo: anillos a lo largo de los puntos; radio 0 = punta. `plano` lo aplasta."""
    pts = [Vector(p) for p in pts]; bm = bmesh.new(); capas = []
    for i, (p, r) in enumerate(zip(pts, radios)):
        eje = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        ref = Vector(normal)
        if abs(eje.dot(ref)) > .95: ref = Vector((0, 1, 0)) if abs(eje.y) < .8 else Vector((1, 0, 0))
        u = eje.cross(ref).normalized(); v = u.cross(eje)
        if r < 1e-6: capas.append([bm.verts.new(p)]); continue
        capas.append([bm.verts.new(p + (u * math.cos(giro + 2 * math.pi * k / n) + v * plano * math.sin(giro + 2 * math.pi * k / n)) * r) for k in range(n)])
    coser(bm, capas); return objeto('m', bm, material)
def gema(c, r, material, e=(1, 1, 1)):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r)
    for v in bm.verts: v.co = Vector(v.co[i] * e[i] + c[i] for i in range(3))
    return objeto('g', bm, material)
def caja(c, m, material, ahusa=0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        f = 1 - ahusa * (v.co.z + .5); v.co = Vector((v.co.x * m[0] * f + c[0], v.co.y * m[1] * f + c[1], v.co.z * m[2] + c[2]))
    return objeto('c', bm, material)
def sobre(tree, x, z, fuera, atras=False):
    d = 1 if not atras else -1
    p = tree.ray_cast(Vector((x, -d, z)), Vector((0, d, 0)))[0]
    return Vector((x, (p.y if p else 0) - d * fuera, z))
def parche(tree, contorno, fuera, material, atras=False, fondo=.02):
    """Polígono (x, z) pegado a una superficie, con canto."""
    bm = bmesh.new(); n = len(contorno); d = -1 if atras else 1
    cx, cz = sum(p[0] for p in contorno) / n, sum(p[1] for p in contorno) / n
    c = bm.verts.new(sobre(tree, cx, cz, fuera, atras))
    A = [bm.verts.new(sobre(tree, x, z, fuera, atras)) for x, z in contorno]
    B = [bm.verts.new(v.co + Vector((0, d * fondo, 0))) for v in A]
    for i in range(n):
        j = (i + 1) % n; bm.faces.new((c, A[i], A[j])); bm.faces.new((A[i], B[i], B[j], A[j]))
    return objeto('p', bm, material, [bm.faces.new(B)])
def banda(tree, pts, fuera, material, atras=False, fondo=.02, partes=1):
    """Cinta (x, z, grosor) pegada a una superficie; grosor 0 en las puntas las afila."""
    if partes > 1:
        pts = [tuple(a[k] + (b[k] - a[k]) * t / partes for k in range(3)) for a, b in zip(pts, pts[1:]) for t in range(partes)] + [pts[-1]]
    bm = bmesh.new(); d = -1 if atras else 1
    filas = []
    for i, (x, z, g) in enumerate(pts):
        a, b = pts[max(i - 1, 0)], pts[min(i + 1, len(pts) - 1)]
        t = Vector((b[0] - a[0], b[1] - a[1])).normalized(); g = max(g, .0015)
        U = sobre(tree, x - t.y * g, z + t.x * g, fuera, atras); D = sobre(tree, x + t.y * g, z - t.x * g, fuera, atras)
        k = Vector((0, d * fondo, 0)); filas.append([bm.verts.new(q) for q in (U, D, D + k, U + k)])
    tapas = [bm.faces.new(filas[0]), bm.faces.new(filas[-1])]
    for A, B in zip(filas, filas[1:]):
        for i in range(4):
            f = bm.faces.new((A[i], A[(i + 1) % 4], B[(i + 1) % 4], B[i]))
            if i == 2: tapas.append(f)
    return objeto('b', bm, material, tapas[2:])

# ------------------------------------------------------------------ Cuerpo (compartido)
AX = .27
torno_ = torno
def tronco(c):
    k = max(0, min(1, (c.z - 1.06) / .16)); return {'columna': 1 - k, 'pecho': k} if 0 < k < 1 else {'pecho' if k else 'columna': 1}
def cuerpo(nombre, sencillo=False):
    """El detallado va en avatares y menús; el sencillo (menos lados, sin agujetas, tacos ni dedos), en los partidos."""
    C = []; menos = {12: 8, 10: 8, 8: 6, 6: 5}
    def pon(o, h): C.append(hueso_de(o, h)); return o
    def torno(anillos, material, n=8, *a, **k): return torno_(anillos, material, menos.get(n, n) if sencillo else n, *a, **k)
    torso = pon(torno([(.895, .19, .128, 0, 0), (.93, .182, .123, 0, 0), (1.06, .182, .123, 0, 0), (1.18, .208, .134, 0, 0), (1.31, .243, .146, 0, 0),
                       (1.39, .225, .132, 0, .003), (1.435, .15, .105, 0, .008), (1.455, .095, .085, 0, .01)], 'camisa', 12, 2.5), tronco)
    pon(torno([(.893, .193, .131, 0, 0), (.918, .19, .129, 0, 0)], 'franja', 12, 2.5, tapas=(False, False)), 'columna')
    pon(torno([(.77, .185, .125, 0, 0), (.95, .178, .118, 0, 0)], 'short', 10, 2.4), 'cadera')
    pon(torno([(1.435, .1, .092, 0, .006), (1.475, .084, .078, 0, .01)], 'franja', 10, tapas=(False, True)), 'pecho')
    pon(torno([(1.42, .068, .064, 0, .01), (1.54, .066, .062, 0, .012)], 'piel', 8), 'cuello')
    for s in (1, -1):
        L = 'L' if s > 0 else 'R'; X = s * .1
        # Pierna
        pon(torno([(.45, .05, .052, 0, 0), (.6, .074, .076, 0, 0), (.72, .084, .086, 0, 0)], 'piel', 8, base=(X, 0)), f'muslo.{L}')
        pon(gema((X, -.008, .475), .055, 'piel'), f'pierna.{L}')
        pon(torno([(.6, .118, .12, s * .006, 0), (.75, .11, .118, 0, 0), (.88, .092, .108, s * -.006, 0)], 'short', 8, 2.3, (X, 0)), f'muslo.{L}')
        pon(torno([(.588, .122, .124, s * .006, 0), (.615, .12, .122, s * .006, 0)], 'ribeteShort', 8, 2.3, (X, 0)), f'muslo.{L}')
        pon(torno([(.07, .048, .05, 0, .004), (.17, .053, .056, 0, .006), (.3, .072, .078, 0, .014), (.41, .064, .066, 0, .004)], 'medias', 8, base=(X, 0)), f'pierna.{L}')
        pon(torno([(.4, .07, .072, 0, .003), (.45, .07, .072, 0, 0)], 'franja', 8, base=(X, 0)), f'pierna.{L}')
        # Bota: secciones de talón a punta
        def bota(secs, material, n=8, p=2.6):
            if sencillo and n == 8: n, secs = 6, secs[::2] + ([secs[-1]] if len(secs) % 2 == 0 else [])
            bm = bmesh.new(); capas = []
            for y, w, a, b in secs:
                capas.append([bm.verts.new((X + s * .01 * max(0, -y) * 5 + w * sup(2 * math.pi * (i + .5) / n, p)[0] * 1.1, y * 1.06, (a + b) / 2 + (b - a) / 2 * sup(2 * math.pi * (i + .5) / n, p)[1])) for i in range(n)])
            coser(bm, capas); return objeto('bota', bm, material)
        pon(bota([(.085, .034, .035, .1), (.06, .053, .03, .135), (0, .06, .03, .142), (-.06, .063, .03, .112), (-.125, .064, .03, .086), (-.18, .05, .03, .07), (-.205, .026, .032, .055)], 'bota'), f'pie.{L}')
        pon(bota([(.09, .038, .012, .038), (.05, .058, .012, .038), (-.05, .062, .012, .038), (-.13, .069, .012, .038), (-.19, .052, .012, .04), (-.214, .026, .016, .04)], 'suela', 4, 9), f'pie.{L}')
        if not sencillo: # agujetas y tacos
         for y, dz in ((-.035, .125), (-.065, .113), (-.095, .101)):
             pon(caja((X + s * .01 * -y * 5, y, dz), (.05, .012, .012), 'suela'), f'pie.{L}')
        pon(caja((X + s * .058, -.03, .075), (.02, .035, .05), 'detalleBota'), f'pie.{L}')
        if not sencillo:
         for dx, y in ((-.03, .05), (.03, .05), (-.035, -.12), (.035, -.12)):
             pon(torno([(0, .009, .009, 0, 0), (.014, .013, .013, 0, 0)], 'detalleBota', 4, base=(X + dx, y), tapas=(True, False)), f'pie.{L}')
        # Brazo
        pon(torno([(1.19, .096, .096, s * (AX + .035), 0), (1.3, .098, .1, s * (AX + .015), 0), (1.38, .092, .098, s * (AX - .005), 0), (1.432, .058, .072, s * (AX - .04), .003)], 'camisa', 8, 2.2), f'brazo.{L}')
        pon(torno([(1.18, .1, .1, s * (AX + .036), 0), (1.208, .099, .099, s * (AX + .032), 0)], 'franja', 8, 2.2), f'brazo.{L}')
        pon(torno([(1.06, .047, .047, s * (AX + .05), 0), (1.13, .062, .06, s * (AX + .043), 0), (1.24, .068, .066, s * (AX + .03), 0)], 'piel', 8), f'brazo.{L}')
        pon(gema((s * (AX + .05), .003, 1.065), .05, 'piel'), f'antebrazo.{L}')
        pon(torno([(.905, .037, .035, s * (AX + .069), -.01), (.98, .055, .053, s * (AX + .064), -.008), (1.065, .048, .047, s * (AX + .05), 0)], 'piel', 8), f'antebrazo.{L}')
        # Mano: palma, cuatro dedos doblados y pulgar
        hx = s * (AX + .073)
        pon(torno([(.925, .033, .034, 0, 0), (.89, .036, .052, 0, 0), (.845, .034, .058, 0, 0), (.825, .028, .054, 0, 0)][::-1], 'mano', 6, 2.4, (hx, -.012)), f'mano.{L}')
        if sencillo:   # mano cerrada: un bloque para los dedos y el pulgar
            pon(torno([(.775, .02, .034, -s * .014, 0), (.8, .027, .05, -s * .006, 0), (.845, .032, .056, 0, 0)], 'mano', 5, base=(hx, -.012)), f'mano.{L}')
            pon(mechon([(hx - s * .012, -.05, .885), (hx - s * .026, -.082, .825)], [.02, .013], 'mano', 3, normal=(1, 0, 0)), f'mano.{L}'); continue
        for k in range(4):
            y = -.052 + k * .027; largo = (.0, .01, .008, -.006)[k]
            pon(mechon([(hx, y, .84), (hx + s * .006, y, .8 - largo), (hx - s * .022, y, .772 - largo)], [.0165, .0165, .012], 'mano', 4, giro=.785, normal=(0, 1, 0)), f'mano.{L}')
        pon(mechon([(hx - s * .012, -.05, .885), (hx - s * .022, -.082, .85), (hx - s * .028, -.08, .815)], [.02, .018, .012], 'mano', 4, giro=.785, normal=(1, 0, 0)), f'mano.{L}')
    sup_ = arbol(torso); unir(nombre, C); return sup_
T_TORSO = cuerpo('Cuerpo')
cuerpo('CuerpoSencillo', True)


# ------------------------------------------------------------------ Cabeza
ANILLOS = [(1.485, .075, .062, 0, -.05), (1.525, .128, .118, 0, -.03), (1.6, .172, .16, 0, -.014), (1.7, .197, .18, 0, -.004), (1.8, .205, .187, 0, 0),
           (1.9, .198, .184, 0, .005), (1.985, .162, .156, 0, .01), (2.04, .09, .09, 0, .012), (2.055, 0, 0, 0, .012)]
def perfil(z):
    if z <= ANILLOS[0][0]: return ANILLOS[0][1:]
    for A, B in zip(ANILLOS, ANILLOS[1:]):
        if z <= B[0]:
            t = (z - A[0]) / (B[0] - A[0]); return tuple(a + (b - a) * t for a, b in zip(A[1:], B[1:]))
    return ANILLOS[-1][1:]
cara = torno(ANILLOS, 'piel', 14, 2.25)
T = arbol(cara); N_CARA = len(cara.data.vertices)
def cabeza_obj(nombre, objs): return hueso_de(unir(nombre, objs), 'cabeza')
extra = [cara]
for s in (1, -1):
    extra += [gema((s * .208, .012, 1.765), .056, 'piel', (.42, .75, 1.05)), gema((s * .223, .0, 1.765), .032, 'pielOscura', (.35, .75, 1.1))]
bm = bmesh.new()   # nariz: puente, aletas, punta y base
v = [bm.verts.new(q) for q in ((0, sobre(T, 0, 1.795, 0).y + .01, 1.8), (.036, sobre(T, .036, 1.7, 0).y + .012, 1.7), (-.036, sobre(T, .036, 1.7, 0).y + .012, 1.7),
                              (.013, -.238, 1.722), (-.013, -.238, 1.722), (0, sobre(T, 0, 1.685, 0).y + .008, 1.686))]
for f in ((0, 1, 3), (0, 3, 4), (0, 4, 2), (3, 1, 5), (4, 5, 2), (3, 5, 4), (0, 2, 5, 1)): bm.faces.new([v[i] for i in f])
extra.append(objeto('n', bm, 'piel'))
cabeza_obj('Cabeza', extra)

# ------------------------------------------------------------------ Variaciones (morphs)
def entre(v, a, b): t = max(0, min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t)
def morphs(o, claves):
    """claves: {nombre: función(i, co) → co}"""
    if not o.data.shape_keys: o.shape_key_add(name='Basis', from_mix=False)
    vs = [v.co.copy() for v in o.data.vertices]
    for n, f in claves.items():
        k = o.shape_key_add(name=n, from_mix=False)
        for i, c in enumerate(vs): k.data[i].co = f(i, c.copy())
    return o
def cuerpo_morphs(o):
    """Delgado, robusto y hombros según el hueso de cada vértice: sirve igual para el cuerpo y para lo que lleva puesto."""
    nombres = {g.index: g.name for g in o.vertex_groups}
    hs = [nombres[max(v.groups, key=lambda g: g.weight).group] for v in o.data.vertices]
    def grueso(kt, kb, panza):
        def f(i, c):
            h, L = hs[i].split('.')[0], hs[i][-1]; s = 1 if L == 'L' else -1
            if h in ('cadera', 'columna', 'pecho'):
                r = Vector((c.x * kt, c.y * (kt + .02), c.z))
                if panza and h != 'cadera' and c.y < 0: r.y -= .04 * entre(1 - abs(c.z - 1.0) / .17, 0, 1)
                return r
            if h == 'brazo' or h == 'antebrazo':
                x = s * (AX + (.05 * (1.38 - c.z) / .31 if c.z > 1.07 else .05 + .018 * (1.07 - c.z) / .15)); return Vector((x + (c.x - x) * kb, c.y * kb, c.z))
            if h == 'muslo' or h == 'pierna': return Vector((s * .1 + (c.x - s * .1) * kb, c.y * kb, c.z))
            return c
        return f
    def hombros(i, c):
        h, L = hs[i].split('.')[0], hs[i][-1]
        if h in ('columna', 'pecho'): return Vector((c.x * (1 + .2 * entre(c.z, 1.18, 1.4)), c.y, c.z))
        return c + Vector(((1 if L == 'L' else -1) * .045, 0, 0)) if h in ('brazo', 'antebrazo', 'mano') else c
    return morphs(o, {'delgado': grueso(.85, .82, False), 'robusto': grueso(1.13, 1.14, True), 'hombros': hombros})
def _frente(c): return entre(.08 - c.y, 0, .1)      # la quijada solo cambia por delante: la nuca y el pelo no se mueven
CARA = {
    'mandibulaAncha': lambda i, c: Vector((c.x * (1 + .2 * entre(1.72 - c.z, 0, .14) * _frente(c)), c.y, c.z)),
    'mandibulaFina': lambda i, c: Vector((c.x * (1 - .25 * entre(1.7 - c.z, 0, .18) * _frente(c)), c.y, c.z)),
    'menton': lambda i, c: c + Vector((0, -.03, -.018)) * entre(1.6 - c.z, 0, .09) * _frente(c),
    'mejillas': lambda i, c: c + Vector((math.copysign(.022, c.x), -.009, 0)) * entre(1 - abs(c.z - 1.64) / .085, 0, 1) * entre(abs(c.x), .07, .16) * _frente(c),
    'caraLarga': lambda i, c: Vector((c.x * (1 - .05 * entre(1.73 - c.z, 0, .12) * _frente(c)), c.y, c.z - .035 * entre(1.73 - c.z, 0, .24) * _frente(c))),
}
FRENTE = {'frente': lambda i, c: c + Vector((0, -.012, .012)) * entre(c.z, 1.86, 1.95) * _frente(c)}
for n_ in ('Cuerpo', 'CuerpoSencillo'): cuerpo_morphs(bpy.data.objects[n_])

cab = bpy.data.objects['Cabeza']
def isla(cond): return {v.index for v in cab.data.vertices if cond(v.co)}
NARIZ = set(range(len(cab.data.vertices) - 6, len(cab.data.vertices)))
OREJA = isla(lambda c: abs(c.x) > .186 and abs(c.z - 1.765) < .062 and abs(c.y) < .056) - set(range(N_CARA))
bs = [v.co.copy() for v in cab.data.vertices]
raiz_n = sum((bs[i] for i in NARIZ), Vector()) / 6; raiz_n.y = -.185
punta = {i for i in NARIZ if bs[i].y < -.23}
assert len(punta) == 2 and len(OREJA) > 20, (len(punta), len(OREJA))
puente = max(NARIZ, key=lambda i: bs[i].z)
def oreja_centro(s): q = [bs[i] for i in OREJA if bs[i].x * s > 0]; return sum(q, Vector()) / len(q)
OC = {1: oreja_centro(1), -1: oreja_centro(-1)}
morphs(cab, {**CARA, **FRENTE,
    'narizGrande': lambda i, c: raiz_n + (c - raiz_n) * 1.4 if i in NARIZ else c,
    'narizRespingada': lambda i, c: c + Vector((0, .002, .024)) if i in punta else c,
    'narizAncha': lambda i, c: Vector((c.x * 1.65, c.y, c.z)) if i in NARIZ else c,
    'narizAguilena': lambda i, c: c + (Vector((0, -.012, -.022)) if i in punta else Vector((0, -.028, -.02)) if i == puente else Vector()) if i in NARIZ else c,
    'orejasGrandes': lambda i, c: (lambda m: m + (c - m) * 1.38)(OC[1 if c.x > 0 else -1]) if i in OREJA else c})

# ------------------------------------------------------------------ Ojos: una malla; tamaños y párpado son morphs (misma topología)
def ojos(alto=.056, ancho=.05, corte=lambda x: 9, k=1.0):
    r = []
    for s in (1, -1):
        cx, cz = s * .083, 1.8
        def poli(rx, rz, n, dx=0, dz=0, p=2.0):
            q = []
            for i in range(n):
                a, b = sup(2 * math.pi * i / n, p); x, z = dx + rx * a, dz + rz * b
                q.append((cx + x, cz + min(z, corte(s * x))))
            return q
        r.append(parche(T, poli(ancho, alto, 12, p=2.5), .007, 'ojo')); ix = -s * .006
        r.append(parche(T, poli(.034 * k, .04 * k, 10, ix, -.003), .0125, 'iris', fondo=.006))
        r.append(parche(T, poli(.018 * k, .023 * k, 8, ix, -.003), .0165, 'pupila', fondo=.005))
        hz = min(.017 * k, corte(0) - .013)
        r.append(parche(T, [(cx + ix + .012 * k + x * k, cz + hz + z * k) for x, z in ((.011, 0), (0, .012), (-.011, 0), (0, -.012))], .0205, 'brillo', fondo=.005))
        pts = []
        for j in range(6):
            a, b = sup(math.pi * (.02 + .96 * j / 5), 2.5); x, z = ancho * 1.04 * a, alto * 1.04 * b
            pts.append((cx + x, cz + min(z, corte(s * x)) + .003, (.004, .008, .009, .009, .008, .004)[j]))
        r.append(banda(T, pts, .0135, 'pestana', fondo=.012))
    return unir('Ojos', r)
OJ = ojos(); hueso_de(OJ, 'cabeza')
otros = {'ojosGrandes': ojos(.065, .057, k=1.16), 'ojosChicos': ojos(.044, .042, k=.82), 'ojosAlmendrados': ojos(.042, .055, lambda x: .03 + .16 * x, k=.94),
         'parpado': ojos(.052, .053, lambda x: .022 + .38 * x)}
assert all(len(o.data.vertices) == len(OJ.data.vertices) for o in otros.values())
co = {n: [v.co.copy() for v in o.data.vertices] for n, o in otros.items()}
for o in otros.values(): bpy.data.objects.remove(o)
morphs(OJ, {n: (lambda i, c, q=q: q[i]) for n, q in co.items()})

# ------------------------------------------------------------------ Cejas y bocas
def cejas(nombre, pts, fuera=.018):
    morphs(cabeza_obj('Ceja_' + nombre, [banda(T, [(s * x, z, g) for x, z, g in pts][::s], fuera, 'ceja') for s in (1, -1)]), FRENTE)
cejas('gruesa', [(.03, 1.878, .012), (.07, 1.892, .016), (.115, 1.892, .013), (.146, 1.873, .003)])
cejas('arqueada', [(.036, 1.88, .008), (.075, 1.903, .012), (.115, 1.896, .009), (.14, 1.874, .002)])
cejas('fina', [(.036, 1.882, .005), (.075, 1.896, .007), (.115, 1.893, .006), (.14, 1.88, .002)])
cejas('enojada', [(.026, 1.846, .013), (.07, 1.876, .015), (.118, 1.896, .012), (.146, 1.884, .002)])
def boca(nombre, objs): morphs(cabeza_obj('Boca_' + nombre, objs), CARA)
def boca_abierta(w, z, arriba, abajo, lengua=False):
    n = 6; u = lambda k: 2 * k / n - 1
    top = [(w * u(k), z + arriba * u(k) ** 2) for k in range(n + 1)]
    low = [(-w * .94 * u(k), z + arriba * u(k) ** 2 - abajo * (1 - u(k) ** 2)) for k in range(1, n)]
    dt = [(x * .86, y - .003) for x, y in top]; dl = [(x * .86, max(y - .004 - min(abajo * .36, .02), y - .004 - abajo * (1 - (x / w) ** 2) * .8)) for x, y in reversed(top)]
    r = [parche(T, top + low, .005, 'boca'), parche(T, dt + dl[1:-1], .0095, 'dientes', fondo=.006)]
    if lengua: r.append(parche(T, [(x, z - abajo * .72 + y) for x, y in ((-.028, 0), (-.014, .012), (.014, .012), (.028, 0), (.014, -.009), (-.014, -.009))], .009, 'lengua', fondo=.005))
    return r
boca('sonrisa', boca_abierta(.066, 1.625, .016, .042))
boca('picara', [banda(T, [(-.045, 1.622, .002), (-.02, 1.616, .006), (.02, 1.62, .007), (.055, 1.64, .006), (.07, 1.655, .002)], .007, 'boca')])
boca('campeon', boca_abierta(.06, 1.628, .013, .034))
boca('seria', [banda(T, [(-.05, 1.622, .002), (-.025, 1.627, .006), (.025, 1.627, .006), (.05, 1.622, .002)], .007, 'boca')])
boca('grito', boca_abierta(.058, 1.645, .004, .075, True))

# ------------------------------------------------------------------ Peinados
import random
def casco(linea, grosor, cima=0.0, n=16, material='pelo', niveles=(0, .35, .7, 1), bulto=0, abre=0):
    """Pelo pegado a la cabeza: `linea(a)` da la altura de la orilla en el ángulo a (0 = frente, π = nuca)."""
    rnd = random.Random(7); bm = bmesh.new(); capas = []
    def punto(i, z, g, sube=0):
        t = 2 * math.pi * (i + .5) / n; rx, ry, dx, dy = perfil(z); a, b = sup(t, 2.25); g += rnd.uniform(-bulto, bulto)
        return bm.verts.new((dx + (rx + g) * a, dy + (ry + g) * b, z + sube + rnd.uniform(-bulto, bulto) * .6))
    ang = [abs(((2 * math.pi * (i + .5) / n + math.pi / 2 + math.pi) % (2 * math.pi)) - math.pi) for i in range(n)]
    orilla = [linea(a) for a in ang]
    capas.append([punto(i, orilla[i] - .003, -.012) for i in range(n)])
    for t in niveles: capas.append([punto(i, orilla[i] + (1.985 - orilla[i]) * t, (grosor(t) if callable(grosor) else grosor) + abre * (1 - t) ** 3, cima * t * t) for i in range(n)])
    capas.append([punto(i, 2.035, .012, cima * 1.08) for i in range(n)]); capas.append([bm.verts.new((0, .012, 2.065 + cima * 1.12))])
    coser(bm, capas, (False, False)); return objeto('casco', bm, material)
def linea(frente, sien, patilla, nuca):
    L = [(0, frente), (35, frente - .005), (60, sien), (80, patilla), (100, patilla + .03), (125, nuca + .06), (180, nuca)]
    def f(a):
        g = math.degrees(a)
        for (a0, z0), (a1, z1) in zip(L, L[1:]):
            if g <= a1: return z0 + (z1 - z0) * (g - a0) / (a1 - a0)
        return nuca
    return f
def piel_en(az, el, fuera=0):
    """Punto sobre la cabeza: azimut (0 = frente, + = izquierda del jugador) y elevación, en grados."""
    a, e = math.radians(az), math.radians(el); d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    p = T.ray_cast(Vector((0, .008, 1.82)) + d, -d)[0]; return p + d * fuera
def dentro(p, g=.004):
    if p.z > 2.05 or p.z < 1.485: return False
    rx, ry, dx, dy = perfil(p.z); return (abs(p.x - dx) / (rx + g)) ** 2.25 + (abs(p.y - dy) / (ry + g)) ** 2.25 < 1
def pelo(nombre, objs):
    o = cabeza_obj('Pelo_' + nombre, objs); bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index >= 0 and all(dentro(v.co) for v in f.verts)], context='FACES'); bm.to_mesh(o.data); bm.free()
RAPADO = linea(1.95, 1.9, 1.8, 1.66)
pelo('rapado', [casco(RAPADO, .012)])
pelo('corto', [casco(linea(1.95, 1.905, 1.79, 1.65), lambda t: .01 + .022 * t, .022)]
     + [mechon([(x, -.13, 1.985), (x * 1.03, -.187, 2.0), (x * 1.08 + .012, -.165, 2.062)], [.036, .036, 0], 'pelo', 5, .7) for x in (-.115, -.07, -.024, .024, .07, .115)])
o_ = [casco(RAPADO, .012)]
for x in (-.105, -.036, .036, .105):
    o_ += [mechon([(x * .9, -.1, 2.0), (x, -.19, 2.06), (x * 1.05, -.165, 2.15), (x + .02, -.03, 2.15)], [.042, .054, .05, 0], 'pelo', 5, .75),
           mechon([(x * .9, -.02, 2.02), (x, -.05, 2.1), (x + .01, .04, 2.12), (x * .9, .16, 2.0)], [.05, .055, .05, 0], 'pelo', 5, .7)]
pelo('copete', o_)
o_ = [casco(linea(1.95, 1.9, 1.8, 1.65), lambda t: .012 + .012 * t, .01)]
for az, el, l in ((-28, 52, .15), (28, 52, .15), (0, 62, .17), (-75, 45, .14), (75, 45, .14), (-55, 72, .17), (55, 72, .17), (-115, 38, .13), (115, 38, .13), (180, 78, .17), (-150, 52, .14), (150, 52, .14), (180, 28, .11)):
    p, q = piel_en(az, el), piel_en(az, el, l); m = p.lerp(q, .5) + Vector((0, 0, -.012)); o_.append(mechon([p, m, q + Vector((0, 0, .03))], [.058, .04, 0], 'pelo', 5, .8))
pelo('puntas', o_)
rnd = random.Random(3); o_ = [casco(linea(1.95, 1.9, 1.79, 1.66), lambda t: .018 + .01 * t, .015)]
for az, el in [(a, 42) for a in (-32, 0, 32)] + [(a, 30) for a in (-75, 75, -115, 115)] + [(a, 14) for a in (-150, -178, 150)] + [(a, 62) for a in (0, 60, 120, 180, 240, 300)] + [(0, 88)] + [(a, 40) for a in (-140, 180, 140)]:
    c_ = piel_en(az + rnd.uniform(-6, 6), el, .03); e = rnd.uniform(.9, 1.12); o_.append(gema(c_, .06 * e, 'pelo'))
pelo('rizado', o_)
pelo('afro', [casco(linea(1.95, 1.9, 1.8, 1.65), lambda t: .045 + .085 * math.sin(math.pi * min(1, .12 + t * .8)), .13, 16, niveles=(0, .2, .45, .7, 1), bulto=.009)])
# Largo lacio con raya en medio
o_ = [casco(linea(1.965, 1.93, 1.8, 1.62), lambda t: .016 + .012 * t, .012)]
for s in (1, -1):
    o_.append(mechon([(s * .02, -.12, 2.03), (s * .09, -.2, 1.975), (s * .175, -.15, 1.86), (s * .2, -.115, 1.68), (s * .185, -.115, 1.55)], [.03, .042, .036, .03, 0], 'pelo', 5, .6))
    for y, tz in ((-.03, 1.46), (.04, 1.4), (.105, 1.38)):
        o_.append(mechon([(s * .14, y, 1.98), (s * .222, y, 1.86), (s * .232, y + .02, 1.66), (s * .2, y + .035, tz)], [.04, .05, .05, .012], 'pelo', 5, .55, normal=(1, 0, 0)))
for x in (-.13, -.045, .045, .13): o_.append(mechon([(x, .12, 1.96), (x * 1.1, .205, 1.82), (x * 1.1, .21, 1.6), (x, .19, 1.36)], [.05, .06, .058, .012], 'pelo', 5, .55))
pelo('largo', o_)
o_ = [casco(linea(1.95, 1.9, 1.78, 1.63), lambda t: .014 + .014 * t, .02)]; rnd = random.Random(11)
for az, el in [(a, 40) for a in (-50, -25, 2, 28, 52)] + [(a, 62) for a in (-20, 40, 100, 160, 220, 290)] + [(a, 32) for a in (-95, 95, -140, 140, 180)]:
    p = piel_en(az, el); g = rnd.uniform(-38, 38); q = piel_en(az + g, el + rnd.uniform(-20, 4), rnd.uniform(.07, .11)); m = piel_en(az + g * .45, el, .062); o_.append(mechon([p, m, q], [.055, .046, 0], 'pelo', 5, .65))
pelo('despeinado', o_)
# Corto con fleco de lado
fleco = [casco(linea(1.945, 1.9, 1.79, 1.64), lambda t: .012 + .016 * t, .022)]
for x, tx, tz, r in ((-.125, -.165, 1.9, .042), (-.075, -.125, 1.915, .05), (-.015, -.07, 1.925, .054), (.05, -.005, 1.93, .054), (.105, .07, 1.92, .048)):
    fleco.append(mechon([(x + .05, -.03, 2.055), (x + .025, -.135, 2.045), (x - .005, -.196, 1.99), (tx, -.2 + abs(tx) * .28, tz)], [r * .7, r, r * .85, 0], 'pelo', 5, .6))
for x, y, tx, ty in ((-.06, .03, -.13, .08), (.03, .05, -.04, .13), (.1, .02, .05, .09)):
    fleco.append(mechon([(x, y - .05, 2.06), (x - .02, y, 2.095), (tx, ty, 2.065)], [.045, .042, 0], 'pelo', 5, .6))
pelo('fleco', fleco)
# Cresta: lados rapados y mechones altos hacia atrás con puntas de color
cresta = [casco(RAPADO, .012)]
for i, (y, alto, atras, r) in enumerate(((-.12, .16, .02, .06), (-.06, .21, .06, .068), (.01, .215, .1, .07), (.075, .17, .13, .066), (.125, .09, .15, .055))):
    for s in ((0,) if i % 2 == 0 else (1, -1)):
        x = s * .05; z = 2.02 - max(0, y - .05) * .7
        a, b, c, d = Vector((x, y, z - .02)), Vector((x * 1.35, y - .02 + atras * .1, z + alto * .5)), Vector((x * 1.6, y + atras * .45, z + alto * .85)), Vector((x * 1.9, y + atras * 1.5, z + alto * 1.3))
        cresta += [mechon([a, b, c], [r, r * .85, r * .5], 'pelo', 5, 1, normal=(1, 0, 0)), mechon([b.lerp(c, .8), c.lerp(d, .1), d], [r * .62, r * .5, 0], 'mecha', 5, 1, normal=(1, 0, 0))]
for s in (1, -1):
    cresta.append(mechon([(s * .045, -.13, 2.03), (s * .06, -.2, 2.045), (s * .085, -.225, 1.975)], [.045, .04, 0], 'pelo', 5, .8))
pelo('cresta', cresta)
# Melena peinada hacia atrás
melena = [casco(linea(1.955, 1.915, 1.8, 1.62), lambda t: .016 + .014 * t, .018)]
for s in (1, -1):
    for y, z0, tx, ty, tz, r in ((-.09, 2.0, .2, .1, 1.83, .05), (.0, 1.98, .225, .13, 1.7, .056), (.07, 1.93, .215, .175, 1.6, .06), (.12, 1.87, .15, .22, 1.52, .062)):
        melena.append(mechon([(s * .1, y - .03, z0 + .03), (s * .19, y + .02, z0 - .05), (s * tx, ty - .02, (z0 + tz) / 2 - .02), (s * (tx + .03), ty + .03, tz)], [r * .8, r, r * .9, 0], 'pelo', 5, .55, normal=(1, 0, 0)))
    melena.append(mechon([(s * .055, -.145, 1.975), (s * .07, -.175, 2.01), (s * .13, -.09, 2.02), (s * .17, .05, 1.97)], [.03, .05, .046, 0], 'pelo', 5, .6))
for x, tz in ((-.06, 1.5), (.06, 1.5), (0, 1.46)):
    melena.append(mechon([(x, .12, 1.95), (x, .2, 1.8), (x * 1.2, .205, 1.63), (x * 1.3, .24, tz)], [.05, .065, .06, 0], 'pelo', 5, .6))
pelo('melena', melena)

def surco(az_lado, n=9):   # línea de la frente a la nuca, a un lado del centro
    r = []
    for k in range(n):
        th = 40 + 128 * k / (n - 1); t = math.radians(th); y = -math.cos(t); z = math.sin(t); x = az_lado
        d = Vector((x, y, z)).normalized(); r.append(T.ray_cast(Vector((0, .008, 1.82)) + d, -d)[0] + d * .012)
    return r
o_ = [casco(RAPADO, .012)]
for x in (-.75, -.45, -.15, .15, .45, .75):
    p = surco(x); fin = p[-1]; cola = [fin + Vector((0, .02, -.05)), fin + Vector((x * .01, .03, -.12)), fin + Vector((x * .015, .02, -.19)), fin + Vector((x * .015, .02, -.22))]
    pts = p + cola; o_.append(mechon(pts, [.012] + [(.026 if k % 2 else .018) for k in range(len(pts) - 2)] + [.008], 'pelo', 4, .85, giro=0))
    o_.append(gema(cola[2], .021, 'accesorio'))
pelo('trenzas', o_)
o_ = [casco(linea(1.955, 1.91, 1.8, 1.65), lambda t: .012 + .014 * t, .015)]; rnd = random.Random(5)
for az, el, tz in [(a, 48, 1.62) for a in (62, 85, 108, 132, 156, 180, -156, -132, -108, -85, -62)] + [(a, 72, 1.72) for a in (100, 140, 180, -140, -100)]:
    p = piel_en(az, el); m = piel_en(az, 22, .045); f = piel_en(az, -8, .05); f.z = tz + rnd.uniform(-.05, .03); a1 = piel_en(az, el - 12, .04)
    o_.append(mechon([p, a1, m, f], [.02, .027, .027, .02], 'pelo', 5))
for az in (-30, -8, 14, 36): p = piel_en(az, 66); o_.append(mechon([p, piel_en(az + 6, 50, .045), piel_en(az + 16, 34, .035)], [.022, .028, .02], 'pelo', 5))
pelo('rastas', o_)
o_ = [casco(linea(1.95, 1.9, 1.8, 1.66), lambda t: .012 + .012 * t, .014)]
for az in (-40, -14, 14, 40): o_.append(mechon([piel_en(az, 40, .0), piel_en(az * 1.1, 58, .02), piel_en(az, 80, .035), (0, .06, 2.1)], [.028, .04, .036, .01], 'pelo', 5, .5))
o_ += [gema((0, .075, 2.145), .078, 'pelo', (1, 1, .9)), mechon([(-.06, .1, 2.12), (-.02, .02, 2.2), (.06, .05, 2.17)], [.03, .034, 0], 'pelo', 5, .7), torno([(2.075, .058, .058, 0, .068), (2.1, .058, .058, 0, .07)], 'accesorio', 8)]
pelo('chongo', o_)
o_ = [casco(linea(1.955, 1.915, 1.8, 1.64), lambda t: .012 + .012 * t, .01)]
for az in (-45, -15, 15, 45): o_.append(mechon([piel_en(az, 38), piel_en(az * 1.1, 58, .018), piel_en(az, 82, .025), (0, .17, 2.0)], [.028, .042, .04, .01], 'pelo', 5, .5))
o_ += [gema((0, .2, 1.965), .046, 'accesorio', (1, .7, 1)), mechon([(0, .19, 1.965), (0, .29, 1.95), (.01, .325, 1.79), (.02, .28, 1.6), (.035, .3, 1.47)], [.034, .066, .074, .05, 0], 'pelo', 6)]
pelo('coleta', o_)
pelo('hongo', [casco(linea(1.915, 1.9, 1.83, 1.72), lambda t: .036 + .008 * math.sin(math.pi * t), .025, abre=.012)])

# ------------------------------------------------------------------ Extras de la cabeza
def acc(nombre, objs): return cabeza_obj('Acc_' + nombre, objs)
def bigote(ancho=1): return [banda(T, [(s * .004, 1.671, .011), (s * .035 * ancho, 1.672, .013), (s * .068 * ancho, 1.655, .01), (s * .088 * ancho, 1.628, .003)][::s], .017, 'barba') for s in (1, -1)]
def barba(grados, tope_lado, g0=.02, n=17):
    bm = bmesh.new(); filas = [[], [], [], [], []]
    for i in range(n):
        f = -1 + 2 * i / (n - 1); a = -math.pi / 2 + f * math.radians(grados); k_ = grados / 96
        tope = 1.565 + .02 * min(1, abs(f) * 3) + (0 if abs(f) < .26 else tope_lado * ((abs(f) - .26) / .74) ** .8); base = 1.468 + .12 * abs(f * k_) ** 1.6; g = g0 * (1 - .75 * abs(f))
        for k, (t, gg) in enumerate(((1, -.012), (.97, g * .8), (.5, g + .004), (0, g), (-.02, -.03))):
            z = base + (tope - base) * t; rx, ry, dx, dy = perfil(z); c, s_ = sup(a, 2.25); filas[k].append(bm.verts.new((dx + (rx + gg) * c, dy + (ry + gg) * s_, z)))
    for A, B in zip(filas, filas[1:]):
        for i in range(n - 1): bm.faces.new((A[i], A[i + 1], B[i + 1], B[i]))
    return objeto('barba', bm, 'barba')
morphs(acc('barba', [barba(96, .235)] + bigote()), CARA)
morphs(acc('bigote', bigote(1.08)), CARA)
morphs(acc('candado', [barba(34, .0, .018, 7)] + bigote(.86) + [banda(T, [(s * .074, 1.645, .008), (s * .084, 1.6, .012), (s * .072, 1.555, .014)][::s], .013, 'barba', partes=2) for s in (1, -1)]), CARA)
def aro_cabeza(z0, z1, g, material, sube=0):
    bm = bmesh.new(); capas = []
    for z, gg in ((z0, 0), (z0 + .002, g), (z1 - .002, g), (z1, 0)):
        rx, ry, dx, dy = perfil(z); q = [sup(2 * math.pi * (i + .5) / 14, 2.25) for i in range(14)]; capas.append([bm.verts.new((dx + (rx + gg) * a, dy + (ry + gg) * b, z + sube * b)) for a, b in q])
    coser(bm, capas, (False, False)); return objeto('aro', bm, material)
acc('cinta', [aro_cabeza(1.905, 1.947, .024, 'accesorio')])
acc('diadema', [mechon([piel_en(s * 90, e, .05) for s, e in ((-1, 5), (-1, 35), (-1, 65), (1, 88), (1, 65), (1, 35), (1, 5))], [.014] * 7, 'accesorio', 4, .6, giro=.785, normal=(0, 1, 0))])
def marco(s):
    pts = [];
    for k in range(13): a, b = sup(2 * math.pi * k / 12, 2.8); pts.append((s * .086 + .066 * a, 1.8 + .056 * b, .007))
    return [banda(T, pts, .038, 'marco', fondo=.012), parche(T, [(p[0], p[1]) for p in pts[:-1]], .034, 'cristal', fondo=.003)]
acc('lentes', marco(1) + marco(-1) + [banda(T, [(-.024, 1.805, .007), (0, 1.81, .007), (.024, 1.805, .007)], .034, 'marco', fondo=.012)]
    + [mechon([(s * .15, sobre(T, s * .15, 1.81, .034).y + .004, 1.81), (s * .216, -.09, 1.812), (s * .222, .03, 1.81)], [.009, .009, .009], 'marco', 4, giro=.785) for s in (1, -1)])
acc('aretes', [gema((s * .226, -.012, 1.712), .017, 'oro') for s in (1, -1)])
vis = bmesh.new(); f1, f2 = [], []
for i in range(9):
    a = math.radians(-62 + 124 * i / 8); fl = 1.17 * math.cos(a) ** .5 if abs(i - 4) < 4 else .55; rx, ry, dx, dy = perfil(1.94)
    b1 = Vector(((rx + .025) * math.sin(a), dy - (ry + .02) * math.cos(a), 1.945)); b2 = b1 + Vector((math.sin(a) * .02, -.17 * max(0, math.cos(a) * 1.5 - .5) ** .7, -.035))
    f1.append([vis.verts.new(b1 + Vector((0, 0, .008))), vis.verts.new(b2 + Vector((0, 0, .008)))]); f2.append([vis.verts.new(b1 - Vector((0, 0, .008))), vis.verts.new(b2 - Vector((0, 0, .008)))])
for i in range(8):
    vis.faces.new((f1[i][0], f1[i][1], f1[i + 1][1], f1[i + 1][0])); vis.faces.new((f2[i][0], f2[i + 1][0], f2[i + 1][1], f2[i][1])); vis.faces.new((f1[i][1], f2[i][1], f2[i + 1][1], f1[i + 1][1]))
acc('gorra', [casco(linea(1.94, 1.93, 1.92, 1.9), lambda t: .026 + .012 * math.sin(math.pi * t), .03, material='accesorio'), objeto('visera', vis, 'visera'), gema((0, .012, 2.1), .02, 'accesorio', (1, 1, .6))])
def corona():
    bm = bmesh.new(); n = 16; R, Y, Z = .162, .008, 2.035
    def anillo(r, f): return [bm.verts.new((r * math.cos(2 * math.pi * i / n), Y + r * math.sin(2 * math.pi * i / n), f(i))) for i in range(n)]
    pico = lambda i: Z + (.145 if i % 4 == 0 else .1 if i % 2 == 0 else .062)
    capas = [anillo(R, lambda i: Z), anillo(R + .012, pico), anillo(R - .004, pico), anillo(R - .016, lambda i: Z)]
    coser(bm, capas + [capas[0]], (False, False)); r = [objeto('corona', bm, 'oro')]
    r += [torno([(Z - .008, R + .01, R + .01, 0, Y), (Z + .022, R + .014, R + .014, 0, Y)], 'oroOscuro', 16, tapas=(False, False)), torno([(Z + .022, R + .014, R + .014, 0, Y), (Z + .022, R - .01, R - .01, 0, Y)], 'oroOscuro', 16, tapas=(False, False))]
    for i in range(0, n, 2):
        a = 2 * math.pi * i / n; g = i % 4 == 0; r.append(gema(((R + .008) * math.cos(a), Y + (R + .008) * math.sin(a), Z + (.158 if g else .108)), .02 if g else .013, 'gemaRoja' if g else 'oro'))
    return r
morphs(acc('corona', corona()), {'alta': lambda i, c: Vector((c.x * 1.08, c.y * 1.08, c.z + .1))})

# ------------------------------------------------------------------ Extras del cuerpo
LADOS = ((1, 'L'), (-1, 'R'))
def acc_cuerpo(nombre, objs): return cuerpo_morphs(unir(nombre, objs))
def puno(s, L, m='accesorio'): return hueso_de(torno([(.905, .046, .048, s * (AX + .071), -.01), (.965, .062, .06, s * (AX + .066), -.009)], m, 8), f'antebrazo.{L}')
acc_cuerpo('Acc_munequera', [puno(1, 'L')]); acc_cuerpo('Acc_punos', [puno(s, L) for s, L in LADOS])
acc_cuerpo('Acc_capitan', [hueso_de(torno([(1.09, .064, .062, AX + .047, 0), (1.15, .07, .068, AX + .042, 0)], 'capitan', 8), 'brazo.L')])
V_ = [(-.19, 1.365, .017), (0, 1.262, .017), (.19, 1.365, .017)]
acc_cuerpo('Diseno_v', [hueso_de(banda(T_TORSO, V_, .009, 'franja', a, .02, 5), tronco) for a in (False, True)] + [hueso_de(banda(T_TORSO, [(x, z - .045, .007) for x, z, _ in V_], .009, 'mecha', a, .02, 5), tronco) for a in (False, True)])
acc_cuerpo('Diseno_lineas', [hueso_de(banda(T_TORSO, [(s * .15, 1.41, .011), (s * .165, 1.25, .013), (s * .145, 1.08, .012), (s * .145, .925, .011)], .009, 'detalle', a, .02, 2), tronco) for s in (1, -1) for a in (False, True)])
acc_cuerpo('Diseno_banda', [hueso_de(banda(T_TORSO, [(-.17, 1.38, .03), (.165, .96, .03)], .009, 'franja', False, .02, 7), tronco)])
acc_cuerpo('Acc_hombreras', [hueso_de(torno([(1.372, .112, .116, s * (AX + .002), 0), (1.4, .106, .11, s * (AX - .006), 0), (1.452, .06, .07, s * (AX - .035), 0), (1.46, 0, 0, s * (AX - .04), 0)], 'oro', 8, 2.2), f'brazo.{L}') for s, L in LADOS])
def capa_de(z0, z1, material, fuera=0):
    bm = bmesh.new(); cols, fil = 13, 6; G = []
    for lado in (0, 1):
        for j in range(fil + 1):
            t = z0 + (z1 - z0) * j / fil; fila = []
            for i in range(cols):
                f = -1 + 2 * i / (cols - 1); w = .2 + .17 * t ** .8
                y = .165 + .15 * t ** 1.3 - .05 * f * f * (.4 + t) + (.022 * t) * (1 if i % 2 else -1)
                fila.append(bm.verts.new((f * w, y + (.012 + fuera if lado else -fuera), 1.445 - .03 * f * f - 1.09 * t)))
            G.append(fila)
    m = fil + 1
    for lado in (0, 1):
        for j in range(fil):
            for i in range(cols - 1):
                A, B = G[lado * m + j], G[lado * m + j + 1]; bm.faces.new((A[i], A[i + 1], B[i + 1], B[i]))
    for j in range(fil):
        for i in (0, cols - 1): bm.faces.new((G[j][i], G[j + 1][i], G[m + j + 1][i], G[m + j][i]))
    for j in (0, fil):
        for i in range(cols - 1): bm.faces.new((G[j][i], G[j][i + 1], G[m + j][i + 1], G[m + j][i]))
    return objeto('capa', bm, material)
acc_cuerpo('Acc_capa', [hueso_de(capa_de(0, .93, 'capa'), 'pecho'), hueso_de(capa_de(.93, 1, 'oro', .002), 'pecho')])

# Portero: mangas largas con coderas y guantes grandes
P_ = []
for s, L in LADOS:
    P_.append(hueso_de(torno([(1.05, .064, .064, s * (AX + .051), 0), (1.13, .074, .073, s * (AX + .043), 0), (1.22, .08, .08, s * (AX + .032), 0)], 'camisa', 8), f'brazo.{L}'))
    P_.append(hueso_de(gema((s * (AX + .05), .004, 1.065), .067, 'camisa'), f'antebrazo.{L}'))
    P_.append(hueso_de(torno([(.945, .052, .051, s * (AX + .066), -.01), (.99, .066, .064, s * (AX + .063), -.008), (1.07, .064, .063, s * (AX + .05), 0)], 'camisa', 8), f'antebrazo.{L}'))
    P_.append(hueso_de(gema((s * (AX + .052), .048, 1.065), .04, 'franja', (1, .7, 1.3)), f'antebrazo.{L}'))
acc_cuerpo('Portero_mangas', P_); P_ = []
for s, L in LADOS:
    hx = s * (AX + .074)
    P_.append(hueso_de(torno([(.9, .054, .056, s * (AX + .071), -.01), (.96, .066, .066, s * (AX + .067), -.01)], 'guanteDetalle', 8), f'antebrazo.{L}'))
    P_.append(hueso_de(torno([(.8, .036, .075, 0, 0), (.845, .046, .082, 0, 0), (.89, .046, .074, 0, 0), (.93, .044, .05, 0, 0)], 'guante', 8, 2.6, (hx, -.012)), f'mano.{L}'))
    P_.append(hueso_de(caja((hx + s * .045, -.012, .855), (.012, .085, .05), 'guanteDetalle'), f'mano.{L}'))
    for k in range(4):
        y = -.07 + k * .038; l = (0, .014, .012, -.008)[k]; P_.append(hueso_de(mechon([(hx, y, .815), (hx + s * .004, y, .762 - l), (hx - s * .02, y, .718 - l)], [.025, .025, .018], 'guante', 5, giro=.3, normal=(0, 1, 0)), f'mano.{L}'))
    P_.append(hueso_de(mechon([(hx - s * .01, -.07, .89), (hx - s * .02, -.118, .845), (hx - s * .026, -.118, .795)], [.03, .028, .018], 'guante', 5, normal=(1, 0, 0)), f'mano.{L}'))
acc_cuerpo('Portero_guantes', P_)

# ------------------------------------------------------------------ Esqueleto: copia exacta del actual
bpy.ops.object.armature_add(location=(0, 0, 0))
arm = bpy.context.active_object; arm.name = 'Esqueleto'
bpy.ops.object.mode_set(mode='EDIT'); eb = arm.data.edit_bones; eb.remove(eb[0])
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
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    o.parent = arm; o.modifiers.new('Esqueleto', 'ARMATURE').object = arm; o.data.name = o.name
# Sin normales: el material de caras planas las calcula; así los vértices se comparten
bpy.ops.export_scene.gltf(filepath=SALIDA, export_format='GLB', export_skins=True, export_normals=False, export_morph=True, export_morph_normal=False, export_try_sparse_sk=False, export_animations=False, export_yup=True, export_texcoords=False, export_materials='EXPORT')
print('LISTO')
