# draws the boats' tracks from the last "test_race.mjs ... -v" run into shots/track.png
import json; from PIL import Image, ImageDraw
j=json.load(open('shots/track.json')); P=[p for t in j['trk'] for p in t]+[[j[k]['x'],j[k]['z']] for k in 'WLab']; x0=min(p[0] for p in P)-12; x1=max(p[0] for p in P)+12; z0=min(p[1] for p in P)-12; z1=max(p[1] for p in P)+12; k=min(1500/(x1-x0),1000/(z1-z0)); I=Image.new('RGB',(int((x1-x0)*k),int((z1-z0)*k)),(18,52,70)); d=ImageDraw.Draw(I); q=lambda p:((p[0]-x0)*k,(p[1]-z0)*k)
d.line([q((j['a']['x'],j['a']['z'])),q((j['b']['x'],j['b']['z']))],fill=(255,255,255))
for t,c in zip(j['trk'],j['col']):
    d.line([q(p) for p in t],fill=c,width=2)
    for i in range(0,len(t),10): a=q(t[i]); d.ellipse([a[0]-2,a[1]-2,a[0]+2,a[1]+2],fill=c); (i%60==0) and d.text((a[0]+3,a[1]-5),str(i-60),fill=c)
for n,c in (('W',(255,122,31)),('L',(242,200,27))): a=q((j[n]['x'],j[n]['z'])); d.ellipse([a[0]-6,a[1]-6,a[0]+6,a[1]+6],fill=c)
for i,n in enumerate(j['names']): d.text((8,8+12*i),n,fill=j['col'][i])
I.save('shots/track.png')
