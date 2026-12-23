# Packs USGS lidar/imagery, USA Structures and OpenStreetMap derived layers into one compressed blob.
import numpy as np, json, base64, zlib, tifffile, math, sys
from PIL import Image
from scipy import ndimage as nd
geo=sys.argv[1]; out=sys.argv[2]
D=tifffile.imread(geo+'/dem_in.tif').astype(np.float32); O=tifffile.imread(geo+'/dem_out.tif').astype(np.float32)
c=np.load(geo+'/cls.npz'); sdf=c['sdf']; LV=420.134
rgb=np.asarray(Image.open(geo+'/naip_rgb.png')).astype(np.float32); F=json.load(open(geo+'/feat.json'))
def grid(A,x0,x1,z0,z1,st,off=1000,sc=1.0,order=1):
    xs=np.arange(x0,x1+.01,st);zs=np.arange(z0,z1+.01,st);X,Z=np.meshgrid(xs,zs)
    return nd.map_coordinates(A,[(Z+off)/sc-.5,(X+off)/sc-.5],order=order,mode='nearest')
Ds=nd.gaussian_filter(D,2.0)-LV; Os=nd.gaussian_filter(O,1.5)-LV
layers={}
layers['hIn']=np.clip(grid(Ds,-1000,1000,-1000,1000,5)*100,-32000,32000).astype(np.int16)
layers['hOut']=np.clip(grid(Os,-4000,4000,-4000,4000,80,4000,10.0)*100,-32000,32000).astype(np.int16)
layers['sdf']=np.clip(grid(nd.gaussian_filter(sdf,1.0),-340,420,-420,580,2.5)*2,-127,127).astype(np.int8)
layers['open']=np.clip(grid(nd.gaussian_filter(c['open'].astype(np.float32),2.0),-1000,1000,-1000,1000,5)*255,0,255).astype(np.uint8)
layers['road']=np.clip(grid(nd.gaussian_filter(c['road'].astype(np.float32),1.0),-1000,1000,-1000,1000,4)*255,0,255).astype(np.uint8)
b=[q for q in F['blds'] if q[5]>-2 and not(abs(q[0]-80)<12 and abs(q[1]+282)<14) and not(abs(q[0]-110)<8 and abs(q[1]-508)<8)]
extra=[[122,64,15,9.5,2],[175,165,14,10,-15],[187,183,14.5,10.5,-14],[213,262,17,9.5,-24],[265,367,12,9,-4],[175,520,10,9,15],[185,6,10,7,35],[152,-14,7,6,30],[176,-23,5,4,80]]
b+=[e+[round(float(sdf[int(e[1]+1000),int(e[0]+1000)]),1)] for e in extra]
bl=[]
for q in b:
    x,z,w,d,a=q[:5]; t=math.radians(a); pts=[]
    for u in np.linspace(-.32,.32,9):
        for v in np.linspace(-.32,.32,7):
            pts.append(rgb[int(np.clip(z+1000+u*w*math.sin(t)+v*d*math.cos(t),0,1999)),int(np.clip(x+1000+u*w*math.cos(t)-v*d*math.sin(t),0,1999))])
    col=np.median(np.array(pts),0); bl.append([round(x,1),round(z,1),round(w,1),round(d,1),round(a%180,1),round(q[5],1)]+[int(v) for v in col])
con=c['con'].astype(np.int32); s=c['s']; val=s[con[:,1],con[:,0]]
keep=np.ones(len(con),bool)
for q in bl: keep&=np.hypot(con[:,0]-1000-q[0],con[:,1]-1000-q[1])>max(q[2],q[3])*.5+1.5
con=con[keep];val=val[keep]; o=np.lexsort((con[:,0],con[:,1]//8)); con=con[o];val=val[o]
layers['conX']=np.diff(con[:,0]-1000,prepend=0).astype(np.int16); layers['conZ']=np.diff(con[:,1]-1000,prepend=0).astype(np.int16)
layers['conS']=np.clip(val*255*1.6,0,255).astype(np.uint8)
docks=[[d[0],d[1],round(d[3],1)] for d in F['docks'] if d[0]>-150]
blob=b'';idx={}
for k,v in layers.items():
    if k in('hIn','hOut'): v=np.diff(v,axis=1,prepend=np.zeros((v.shape[0],1),np.int16)).astype(np.int16)
    if len(blob)%2: blob+=b'\0'
    idx[k]=[len(blob),list(v.shape),v.dtype.name]; blob+=v.tobytes()
z=zlib.compress(blob,9)[2:-4]  # raw deflate
json.dump({'idx':idx,'bld':bl,'dock':docks,'blob':base64.b64encode(z).decode()},open(out,'w'),separators=(',',':'))
print({k:v[1] for k,v in idx.items()},'raw',len(blob),'packed',len(z),'houses',len(bl),'docks',len(docks),'conifers',len(con))
print(bl[:4],sorted(q[5] for q in bl)[:50])
