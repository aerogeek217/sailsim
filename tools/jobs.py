import json,sys
import os
S=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','shots','')
os.makedirs(S,exist_ok=True)
PRE="document.body.classList.add('clean');SIM.ui.done();SIM.S.hold=false;document.querySelector('#toast').style.display='none';const hold=(h,T,sh)=>{for(let i=0;i<60*T;i++){if(sh)SIM.b.sheetCmd=sh;SIM.b.tillerCmd=Math.max(-1,Math.min(1,-(((h-SIM.b.heading+540)%360-180)*.03+SIM.b.w[1]*1.1)));SIM.sim(1/60)}};const vis=n=>{for(let i=0;i<n;i++){SIM.sim(1/60);SIM.W.boat.update(1/60,SIM.b,'x');SIM.W.water.update(1/60,SIM.b,[SIM.b.p[0],SIM.b.p[2]]);SIM.aids.spray.update(1/60,SIM.b,1,500)}};"
POST=";SIM.cams.snap=true;SIM.tick(1/60,1/60);SIM.tick(1/60,1/60);[SIM.b.speed,SIM.b.heading,SIM.b.heel,SIM.b.state,SIM.b.alpha,SIM.W.boat.cloth.luf]"
def job(out,cam,setup,w=960,h=560,clean=True,**s):
    aids=s.pop('aids',{}); base=dict(angles=False,trim=False,laylines=False,wind=False,forces=False,flow=False,coach=True); base.update(aids)
    return dict(out=out,w=w,h=h,s=dict(cam=cam,aids=base,**s),run=(PRE if clean else PRE.replace("document.body.classList.add('clean');",''))+setup+POST)
def write(jobs,f): json.dump(jobs,open(S+f,'w'))

def multi(out,shots,w=960,h=560,clean=True,**s):
    """several shots from one page load: shots = [(file, camera, js, {aid: on}), ...]"""
    j=job(out,'orbit','',w,h,clean,**s); pre=j.pop('run').replace(POST,'').replace('const hold=','window.hold=').replace('const vis=','window.vis='); st=[dict(js=pre+';0')]
    for f,cam,js,aids in shots: st+= [dict(js="SIM.act.cam?SIM.act.cam('%s'):0;SIM.S.cam='%s';SIM.cams.set('%s');Object.assign(SIM.S.aids,%s);"%(cam,cam,cam,json.dumps({**dict(flow=False,forces=False,angles=False,laylines=False,wind=False),**aids}))+js+POST),dict(shot=f)]
    j['steps']=st; return j
FL="window.fr=(h,T,sh)=>{for(let i=0;i<T*30;i++){hold(h,1/30,sh);SIM.W.boat.update(1/30,SIM.b,'x');SIM.aids.flow.update(1/30,SIM.b)}};"
