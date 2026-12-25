# Downloads the public map data for Kalmus Beach, Hyannis into a folder: heights and depths (NOAA NCEI), aerial photo (USDA NAIP, from the USGS National Map),
# buildings (USA Structures), map features (OpenStreetMap) and tide levels (NOAA). python3 tools/fetch_kalmus.py <folder>
# Local metres: x east, z south, from 41.6300 N 70.2800 W.
import sys, os, json, math, urllib.request, urllib.parse, concurrent.futures as cf
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
LAT0, LON0 = 41.6300, -70.2800; MLAT = 111071.0; MLON = 111320 * math.cos(math.radians(LAT0)) * 1.0011
X0, X1, Z0, Z1 = -2304, 2304, -2304, 2496
ll = lambda x, z: (LON0 + x / MLON, LAT0 - z / MLAT)
def get(name, url, data=None, tries=3):
    p = os.path.join(out, name)
    if os.path.exists(p) and os.path.getsize(p) > 200: return name + ' kept'
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data=data, headers={'User-Agent': 'map-data-fetch/1.0'}), timeout=100) as r: b = r.read()
            open(p, 'wb').write(b); return f'{name} {len(b)}'
        except Exception as e: err = str(e)
    return f'{name} FAILED {err}'
# The server only draws dots that are square in degrees and quietly widens the area otherwise, so ask for those; pack_beach.py reads each file's true position from its tags
def img(svc, x0, z0, x1, z1, st, extra):
    a, b = ll(x0, z1), ll(x1, z0); q = dict(bbox=f'{a[0]},{a[1]},{b[0]},{b[1]}', bboxSR=4326, imageSR=4326, size=f'{round((b[0] - a[0]) * MLAT / st)},{round((z1 - z0) / st)}', format='tiff', f='image', interpolation='RSP_BilinearInterpolation', **extra); return svc + '/exportImage?' + urllib.parse.urlencode(q)
DEM = 'https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_all/ImageServer'
jobs = [('dem.tif', img(DEM, X0, Z0, X1, Z1, 3, dict(pixelType='F32'))), ('far.tif', img(DEM, -12000, -12000, 12000, 12000, 40, dict(pixelType='F32'))), ('sound.tif', img(DEM, -60000, -30000, 70000, 60000, 200, dict(pixelType='F32')))]
# the photo comes as ready-made map tiles, 1.8 m to the dot
TZ = 16; tile = lambda lat, lon: ((lon + 180) / 360 * 2 ** TZ, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2 ** TZ)
_c, _d = ll(X0, Z0), ll(X1, Z1); (TX0, TY0), (TX1, TY1) = [tuple(int(v) for v in tile(q[1], q[0])) for q in (_c, _d)]
for ty in range(TY0, TY1 + 1):
    for tx in range(TX0, TX1 + 1): jobs.append((f'photo_{ty}_{tx}.jpg', f'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{TZ}/{ty}/{tx}'))
a, b = ll(X0, Z1), ll(X1, Z0)
for k in range(3): jobs.append((f'bld_{k}.json', 'https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/USA_Structures_View/FeatureServer/0/query?' + urllib.parse.urlencode(dict(where='1=1', geometry=f'{a[0]},{a[1]},{b[0]},{b[1]}', geometryType='esriGeometryEnvelope', inSR=4326, outSR=4326, spatialRel='esriSpatialRelIntersects', outFields='HEIGHT,OCC_CLS', returnGeometry='true', resultOffset=2000 * k, resultRecordCount=2000, orderByFields='OBJECTID', f='geojson'))))
for i in range(2):
    for j in range(3): c, d = ll(X0 + (X1 - X0) * i / 2, Z0 + (Z1 - Z0) * (j + 1) / 3), ll(X0 + (X1 - X0) * (i + 1) / 2, Z0 + (Z1 - Z0) * j / 3); jobs.append((f'osm_{i}{j}.xml', f'https://api.openstreetmap.org/api/0.6/map?bbox={c[0]:.5f},{c[1]:.5f},{d[0]:.5f},{d[1]:.5f}'))
if __name__ == '__main__':
    with cf.ThreadPoolExecutor(6) as ex:
        for r in ex.map(lambda j: get(*j), jobs): print(r, flush=True)
