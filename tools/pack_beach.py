# Packs what tools/fetch_kalmus.py downloaded into data/kalmus.json. python3 tools/pack_beach.py <folder> data/kalmus.json [preview.png]
# Heights are metres above mean sea level, so the shoreline is worked out in the page for whatever the tide is doing.
import sys, os, math, json, glob, re, base64, zlib, numpy as np, tifffile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); R, OUT = sys.argv[1] + '/', sys.argv[2]; PRE = sys.argv[3] if len(sys.argv) > 3 else None
import fetch_kalmus as F
import xml.etree.ElementTree as ET
from PIL import Image, ImageDraw
from scipy import ndimage as nd
ST = 6; NX = (F.X1 - F.X0) // ST + 1; NZ = (F.Z1 - F.Z0) // ST + 1; MSL = -.08     # mean sea level is about 8 cm below the zero of the height data
xy = lambda lon, lat: ((lon - F.LON0) * F.MLON, (F.LAT0 - lat) * F.MLAT)
gx, gz = np.meshgrid(F.X0 + np.arange(NX) * ST, F.Z0 + np.arange(NZ) * ST)
# ---------- map features ----------
nodes, ways, rels = {}, {}, {}
for f in sorted(glob.glob(R + 'osm_*.xml')):
    for e in ET.parse(f).getroot():
        t = {k.get('k'): k.get('v') for k in e.findall('tag')}
        if e.tag == 'node': nodes[e.get('id')] = (*xy(float(e.get('lon')), float(e.get('lat'))), t)
        elif e.tag == 'way': ways[e.get('id')] = ([n.get('ref') for n in e.findall('nd')], t)
        elif e.tag == 'relation': rels[e.get('id')] = ([(m.get('type'), m.get('ref'), m.get('role')) for m in e.findall('member')], t)
pts = lambda w: [nodes[n][:2] for n in w[0] if n in nodes]; ln = lambda p: sum(math.dist(a, b) for a, b in zip(p, p[1:]))
def paint(shapes, st=2.0):   # polygons and wide lines drawn at st metres to the dot
    im = Image.new('L', (int((F.X1 - F.X0) / st), int((F.Z1 - F.Z0) / st))); d = ImageDraw.Draw(im); q = lambda p: [((x - F.X0) / st, (z - F.Z0) / st) for x, z in p]
    for p, w in shapes:
        if len(p) < 2: continue
        if w: d.line(q(p), fill=255, width=max(1, round(w / st)), joint='curve')
        elif len(p) > 2: d.polygon(q(p), fill=255)
    return np.asarray(im, np.float32) / 255
def onto(a, st, s=1.0):      # any fine picture, averaged onto the 6 m grid
    a = nd.gaussian_filter(a.astype(np.float32), ST / st * .42 * s); return nd.map_coordinates(a, [(gz - F.Z0) / st - .5, (gx - F.X0) / st - .5], order=1, mode='nearest')
area = lambda f: [(pts(w), 0) for w in ways.values() if f(w[1]) and len(w[0]) > 3 and w[0][0] == w[0][-1]]
def rel_area(f):
    o = []
    for m, t in rels.values():
        if f(t): o += [(pts(ways[r]), 0) for ty, r, ro in m if ty == 'way' and ro != 'inner' and r in ways]
    return o
both = lambda f: paint(area(f) + rel_area(f))
WIDE = dict(primary=11, secondary=10, tertiary=9, residential=7, unclassified=7, service=5, secondary_link=8)
road = paint([(pts(w), WIDE[w[1]['highway']]) for w in ways.values() if w[1].get('highway') in WIDE]); park = both(lambda t: t.get('amenity') == 'parking')
wet = both(lambda t: t.get('natural') == 'wetland'); beach = both(lambda t: t.get('natural') in ('beach', 'dune', 'shoal')); rock = [(pts(w), 1 if w[1]['man_made'] == 'breakwater' else 0) for w in ways.values() if w[1].get('man_made') in ('breakwater', 'groyne')]
# ---------- heights ----------
def geo(name, x, z, blur=0, f=None):   # read a height file at local metres, from the position stored in the file
    with tifffile.TiffFile(R + name) as t: g = t.pages[0]; tag = {k.name: k.value for k in g.tags if k.name.startswith('Model')}; a = g.asarray().astype(np.float32)
    sx, sy = tag['ModelPixelScaleTag'][:2]; lo, la = tag['ModelTiepointTag'][3:5]; a = f(a) if f else a; a = nd.gaussian_filter(a, blur) if blur else a
    return nd.map_coordinates(a, [(la - (F.LAT0 - z / F.MLAT)) / sy - .5, (F.LON0 + x / F.MLON - lo) / sx - .5], order=1, mode='nearest')
H = geo('dem.tif', gx, gz, .9) - MSL; dem = geo('dem.tif', *np.meshgrid(np.arange(F.X0 + 1.5, F.X1, 3), np.arange(F.Z0 + 1.5, F.Z1, 3))) - MSL
print('breakwater in the height data:', [round(float(np.interp(0, [0], [dem[int((z - F.Z0) / 3), int((x - F.X0) / 3)]])), 1) for x, z in [(-1700, 90), (-1500, 300), (-1350, 480), (-1200, 560), (600, -300), (560, -200)]])
rocks = []
for p, big in rock:
    if ln(p) < 25: continue
    top, hw = (1.9, 4.5) if ln(p) > 250 else (1.5, 3.2) if big else (1.0, 2.2); rocks.append([[round(v, 1) for v in q] for q in p] + [[top, hw]]); d = np.full(H.shape, 1e9)
    for (x0, z0), (x1, z1) in zip(p, p[1:]):
        l2 = (x1 - x0) ** 2 + (z1 - z0) ** 2 or 1; t = np.clip(((gx - x0) * (x1 - x0) + (gz - z0) * (z1 - z0)) / l2, 0, 1); d = np.minimum(d, np.hypot(gx - x0 - t * (x1 - x0), gz - z0 - t * (z1 - z0)))
    H = np.maximum(H, top - np.maximum(0, d - hw * .8) * .62)
# ponds and low ground that the sea doesn't reach are not part of the bay
low = H < .5; lab, n = nd.label(low); sea = lab == lab[NZ - 1, NX // 3]; H = np.where(low & ~sea, .62, H); deep = H < 0; lab, n = nd.label(deep); sz = nd.sum(deep, lab, range(1, n + 1)); keep = np.isin(lab, [i + 1 for i in range(n) if sz[i] > 40]); H = np.where(deep & ~keep, .05, H)
S = nd.distance_transform_edt(H > 0) * ST - nd.distance_transform_edt(H <= 0) * ST   # + on land
smooth = nd.gaussian_filter(H, 2.2); k = np.clip((-S - 25) / 60, 0, 1) * np.clip((-H - 2) / 2, 0, 1); H = H * (1 - k) + smooth * k; k = np.clip((S - 160) / 120, 0, 1); H = H * (1 - k) + smooth * k
q = np.round(np.clip(H, -12, 30) * 25).astype(np.int32); far = S > 260; q[far] = (np.round(q[far] / 10) * 10).astype(np.int32)
# ---------- what covers the ground ----------
ph = np.load(R + 'photo.npy').astype(np.float32) if os.path.exists(R + 'photo.npy') else None
def photo():
    W, Hh = (F.TX1 - F.TX0 + 1) * 256, (F.TY1 - F.TY0 + 1) * 256; M = np.zeros((Hh, W, 3), np.uint8)
    for f in glob.glob(R + 'photo_*.jpg'): ty, tx = map(int, re.findall(r'photo_(\d+)_(\d+)', f)[0]); M[(ty - F.TY0) * 256:(ty - F.TY0 + 1) * 256, (tx - F.TX0) * 256:(tx - F.TX0 + 1) * 256] = np.asarray(Image.open(f).convert('RGB'))
    lon = F.LON0 + np.arange(F.X0 + .75, F.X1, 1.5) / F.MLON; lat = F.LAT0 - np.arange(F.Z0 + .75, F.Z1, 1.5) / F.MLAT; u = ((lon + 180) / 360 * 2 ** F.TZ - F.TX0) * 256 - .5; v = ((1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * 2 ** F.TZ - F.TY0) * 256 - .5; V, U = np.meshgrid(v, u, indexing='ij')
    P = np.stack([nd.map_coordinates(M[..., k].astype(np.float32), [V, U], order=1) for k in range(3)], -1); np.save(R + 'photo.npy', P.astype(np.uint8)); return P
if ph is None: ph = photo()
r, g, b = [ph[..., k] for k in range(3)]; lum = (r + g + b) / 3; grn = 2 * g - r - b; tex = np.sqrt(np.maximum(0, nd.uniform_filter(lum ** 2, 7) - nd.uniform_filter(lum, 7) ** 2)); Lm, Gn, Tx, Rb = onto(lum, 1.5), onto(grn, 1.5), onto(tex, 1.5), onto(r - b, 1.5)
tree = onto(((lum < 112) & (grn > 6) & (tex > 7)).astype(np.float32), 1.5, 1.4); lawn = (Gn > 13) & (Lm > 92) & (Tx < 24); pave = np.maximum(onto(road, 2), onto(park, 2)); bch = onto(beach, 2); wt = onto(wet, 2)
C = np.zeros(H.shape, np.uint8); C[lawn] = 3; C[(Lm > 118) & (Gn < 14)] = 2; C[tree > .42] = 6; C[wt > .5] = 5; C[(wt > .5) & (tree > .62)] = 6; near = (S < 130) & (H < 7)
sand = near & (Lm > 148) & (Rb > 2) | (S < 9); C[near & (bch > .5) & (tree < .5)] = 2; C[(sand & (pave < .4) & (wt < .5))] = 1; C[(bch > .5) & (Lm > 150)] = 1; C[pave > .5] = 4; C[(S < 9) & (wt > .5)] = 5; C[S < 0] = 0
C = np.where(np.isin(C, (1, 4)), C, nd.median_filter(C, 3)); C[S > 520] = 6; C[S < 0] = 0
# dark weed beds on the pale bottom, where it is shallow enough to see: how much darker than the surroundings
bgw = nd.gaussian_filter(np.where(S < -6, Lm, 0), 14) / np.maximum(1e-3, nd.gaussian_filter((S < -6).astype(np.float32), 14)); weed = np.clip((bgw - Lm - 5) / 16, 0, 1) * (S < -10) * (H > -4.2); weed = nd.gaussian_filter(weed, .8)[::2, ::2]; weed = np.round(np.clip(weed * 1.25, 0, 1) * 6).astype(np.uint8)
# ---------- houses ----------
B = []
for f in sorted(glob.glob(R + 'bld_*.json')): B += json.load(open(f)).get('features', [])
at = lambda A, x, z: float(A[int(np.clip(round((z - F.Z0) / ST), 0, NZ - 1)), int(np.clip(round((x - F.X0) / ST), 0, NX - 1))])
def rect(p):   # the smallest rectangle that holds the outline
    p = np.array(p); best = None
    for (x0, z0), (x1, z1) in zip(p, np.roll(p, -1, 0)):
        if math.hypot(x1 - x0, z1 - z0) < .5: continue
        a = math.atan2(z1 - z0, x1 - x0); c, s = math.cos(a), math.sin(a); u = p[:, 0] * c + p[:, 1] * s; v = -p[:, 0] * s + p[:, 1] * c; w, d = np.ptp(u), np.ptp(v)
        if best is None or w * d < best[0]: m, n = (u.max() + u.min()) / 2, (v.max() + v.min()) / 2; best = (w * d, m * c - n * s, m * s + n * c, w, d, math.degrees(a))
    return best
bl = []
for f in B:
    ge = f['geometry']; ring = ge['coordinates'][0] if ge['type'] == 'Polygon' else ge['coordinates'][0][0]; z = rect([xy(*c[:2]) for c in ring])
    if not z or z[0] < 18: continue
    _, x, zz, w, d, a = z; s = at(S, x, zz)
    if s > 330 or s < -4 or not (F.X0 < x < F.X1 and F.Z0 < zz < F.Z1): continue
    if d > w: w, d, a = d, w, a + 90
    i, j = int((zz - F.Z0) / 1.5), int((x - F.X0) / 1.5); c = np.median(ph[max(0, i - 2):i + 3, max(0, j - 2):j + 3].reshape(-1, 3), 0); bl.append([round(x), round(zz), round(w, 1), round(d, 1), round(a % 180), round(s)] + [int(v) for v in c])
# ---------- piers, buoys, moored boats ----------
piers = [[[round(v, 1) for v in q] for q in p] for p in (pts(w) for w in ways.values() if w[1].get('man_made') == 'pier' and w[0][0] != w[0][-1]) if ln(p) > 9 and min(at(S, *q) for q in p) < -3 and max(at(S, *q) for q in p) < 30]
buoys = []
for x, z, t in nodes.values():
    c = t.get('seamark:buoy_lateral:colour')
    if c and at(H, x, z) < -.8: m = re.sub('[A-Z]', '', t.get('name', '')); buoys.append([round(x), round(z), 1 if c == 'red' else 0, m, 1 if 'seamark:light:colour' in t else 0])
def moored():
    st = 1.5; Hh, W = lum.shape; z = nd.zoom(H, (Hh / NZ, W / NX), order=1); water = nd.binary_erosion(z < -.6, iterations=5); bg = nd.zoom(nd.median_filter(lum[::4, ::4], 9), 4, order=1)[:Hh, :W]; lab, n = nd.label(np.where(water, lum - bg, 0) > 34); out = []
    piermap = nd.zoom(paint([(p, 30) for p in (pts(w) for w in ways.values() if w[1].get('man_made') == 'pier')], 1.5), 1)[:Hh, :W] > 0
    for i, s in enumerate(nd.find_objects(lab)):
        m = lab[s] == i + 1; a = m.sum() * st * st
        if a < 7 or a > 90: continue
        yy, xx = np.nonzero(m); x, zz = F.X0 + (s[1].start + xx.mean() + .5) * st, F.Z0 + (s[0].start + yy.mean() + .5) * st; e = np.linalg.eigvalsh(np.cov(np.stack([xx, yy]) * st)); L, Bm = 4 * math.sqrt(max(e[1], .1)), 4 * math.sqrt(max(e[0], .05))
        if not (3.2 < L < 16 and Bm < 7) or piermap[int((zz - F.Z0) / st), int((x - F.X0) / st)]: continue
        if (-1680 < x < -1150 and -300 < zz < 380) or (246 < x < 790 and -1380 < zz < -560): out.append((x, zz, L))
    out.sort(key=lambda q: -q[2]); keep = []
    for q in out:
        if all(math.hypot(q[0] - o[0], q[1] - o[1]) > 14 for o in keep): keep.append(q)
    return [[round(x), round(z), round(min(12, max(4, L * .92)), 1)] for x, z, L in keep]
boats = moored()
# ---------- everything farther away ----------
fx, fz = np.meshgrid(np.arange(-12000, 12001, 120), np.arange(-12000, 12001, 120)); farH = geo('far.tif', fx, fz, 1.0) - MSL; farH = np.where(farH > .4, np.clip(np.round(farH / 2) + 1, 1, 60), 0).astype(np.uint8)
so = (geo('sound.tif', *np.meshgrid(-60000 + 400 * np.arange(328), -30000 + 400 * np.arange(228)), 0, lambda a: nd.uniform_filter((a > .3).astype(np.float32), 3)) > .4).astype(np.uint8)   # land or water every 400 m, for how far the wind blows over open water
layers = {}; e = q.copy(); e[:, 1:] -= q[:, :-1]; e[1:] -= q[:-1]; e[1:, 1:] += q[:-1, :-1]; e = ((e + 32768) % 65536).astype(np.int32) - 32768; u = np.where(e >= 0, 2 * e, -2 * e - 1).astype(np.uint16); layers['hLo'] = (u & 255).astype(np.uint8); layers['hHi'] = (u >> 8).astype(np.uint8); layers['cov'] = C; layers['weed'] = weed; layers['far'] = farH; layers['sound'] = np.packbits(so, axis=1)
blob, idx = b'', {}
for k, v in layers.items(): idx[k] = [len(blob), list(v.shape), v.dtype.name]; blob += v.tobytes(); print(k, v.shape, 'packed alone', len(zlib.compress(v.tobytes(), 9)))
z = zlib.compress(blob, 9)[2:-4]; json.dump(dict(grid=[F.X0, F.Z0, ST, NX, NZ], sound=[-60000, -30000, 400, so.shape[1], so.shape[0]], far=[-12000, -12000, 120, farH.shape[1], farH.shape[0]], idx=idx, bld=bl, piers=piers, rocks=rocks, buoys=buoys, boats=boats, blob=base64.b64encode(z).decode()), open(OUT, 'w'), separators=(',', ':'))
print('file', os.path.getsize(OUT), 'houses', len(bl), 'near the shore', sum(v[5] < 110 for v in bl), 'piers', len(piers), 'rocks', len(rocks), 'buoys', len(buoys), 'boats', len(boats))
if PRE:
    pal = np.array([[60, 80, 50], [236, 222, 180], [176, 178, 120], [120, 170, 80], [150, 150, 150], [130, 120, 80], [40, 90, 45]], np.uint8); im = pal[C]; w = H < 0; dd = np.clip(-H / 6, 0, 1)[..., None]; im = np.where(w[..., None], (np.array([150, 215, 200]) * (1 - dd) + np.array([20, 60, 120]) * dd), im); wd = np.kron(weed, np.ones((2, 2)))[:NZ, :NX] / 6; im = im * (1 - .5 * np.where(w, wd, 0)[..., None]); im = Image.fromarray(im.astype(np.uint8)).resize((NX * 2, NZ * 2), Image.NEAREST); d = ImageDraw.Draw(im); T = lambda x, z: ((x - F.X0) / 3, (z - F.Z0) / 3)
    for v in bl: x, y = T(v[0], v[1]); d.rectangle([x - 2, y - 2, x + 2, y + 2], fill=(200, 60, 40) if v[5] < 110 else (120, 70, 60))
    for p in piers: d.line([T(*a) for a in p], fill=(120, 60, 20), width=3)
    for p in rocks: d.line([T(*a) for a in p[:-1]], fill=(0, 0, 0), width=4)
    for v in buoys: x, y = T(v[0], v[1]); d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=(230, 20, 20) if v[2] else (10, 150, 40))
    for v in boats: x, y = T(v[0], v[1]); d.ellipse([x - 3, y - 3, x + 3, y + 3], fill=(255, 255, 255))
    im.save(PRE)
