import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {roofDetail,paintRoofDetail,paintFacadeDetail,entrySign,approachFor,paintApproach} from '../district-detail.ts'
import {rect,outlinePath,shapeBounds} from '../worldgen/shape.ts'
import {SpatialIndex,grow,between} from '../worldgen/spatial.ts'
const require=createRequire(import.meta.url)
const {createCanvas}=require(process.env.CANVAS_PACKAGE||'/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/@napi-rs/canvas')
const spec=[['ЖИЛОЙ РЯД','terrace',9,12,'#835b47'],['ПРОДУКТЫ','convenience',14,12,'#69524c'],['СКЛАД','warehouse',30,18,'#596668'],['БОЛЬНИЦА','hospital',36,18,'#526362']]
function plan(kind,w,h,dx=0,dy=0){
 const shape=rect(dx,dy,w,h)
 return {kind,uses:[],shape,bounds:shapeBounds(shape),level:0,id:'p/'+kind,history:'normal',usable:true,
  approach:{x:dx,y:dy-h/2-1.5},entry:'door',walls:[{id:'door',a:{x:dx-.55,y:dy-h/2},b:{x:dx+.55,y:dy-h/2}}]}
}
function projection(cx,cy,k,angle=0){
 const a=Math.PI*angle/2,cs=Math.cos(a),sn=Math.sin(a)
 return {xy:(x,y,h=0)=>[cx+k*((cs+sn)*x+(cs-sn)*y),cy+k*((cs-sn)*x-(cs+sn)*y)/2-h*k],
 M:[k*(cs+sn),k*(cs-sn)/2,k*(cs-sn),-k*(cs+sn)/2,cx,cy]}
}
function poly(c,points,color,edge){
 c.beginPath();for(const [x,y] of points)c.lineTo(x,y)
 c.closePath();c.fillStyle=color;c.fill()
 if(edge){c.strokeStyle=edge;c.lineWidth=1.6;c.stroke()}
}
function base(c,p,xy,k,tone,detail=true){
 for(let i=0;i<p.shape[0].length;i++){
  const a=p.shape[0][i],b=p.shape[0][(i+1)%p.shape[0].length]
  poly(c,[xy(...a),xy(...b),xy(...b,3.1),xy(...a,3.1)],i%2?'#6a736b':'#acafa2','#303e3a')
  paintFacadeDetail(c,p,{x:a[0],y:a[1]},{x:b[0],y:b[1]},3.1,xy,k)
  const side=Math.hypot(b[0]-a[0],b[1]-a[1]),point=(t,h)=>xy(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,h)
  const pane=(u,v,lo,hi,col)=>poly(c,[point(u,lo),point(v,lo),point(v,hi),point(u,hi)],col,'#33433e')
  for(let n=1;n<Math.min(6,Math.floor(side/2.5));n++){
   const t=n/Math.min(6,Math.floor(side/2.5)),half=.49/side
   pane(t-half,t+half,.88,2.22,'#476564')
  }
  if(a[1]===p.bounds.bottom&&b[1]===p.bounds.bottom){
   pane(.5-.6/side,.5+.6/side,0,2.45,'#9b7955')
   const sign=entrySign(p);pane(.5-.52/side,.5+.52/side,2.51,2.88,sign.colour)
  }
 }
 outlinePath(c,p.shape,(x,y)=>xy(x,y,3.1));c.fillStyle=tone;c.fill('evenodd');c.strokeStyle='#273a3b';c.lineWidth=k*.22;c.stroke()
 if(detail)paintRoofDetail(c,p,xy,k)
 outlinePath(c,p.shape,(x,y)=>xy(x,y,3.1));c.strokeStyle='#b9bca962';c.lineWidth=k*.08;c.stroke()
}
const image=createCanvas(1600,970),c=image.getContext('2d')
c.fillStyle='#252f2c';c.fillRect(0,0,image.width,image.height)
c.fillStyle='#d9dfc9';c.font='bold 24px sans-serif';c.fillText('ROTLINE · ЭКСТЕРЬЕРЫ ПО НАЗНАЧЕНИЮ',28,32)
c.font='16px sans-serif';c.fillStyle='#b3bcb0';c.fillText('Нативные контуры размеров training · фактический Canvas-код крыши и подхода · не скриншот всей игры',28,57)
for(const [i,[name,kind,w,h,tone]] of spec.entries()){
 const x=18+(i%2)*790,y=77+Math.floor(i/2)*435,W=774,H=420
 const p=plan(kind,w,h),k=10,proj=projection(x+W/2,y+H/2+12,k,i%2)
 c.fillStyle='#4a584b';c.fillRect(x,y,W,H);c.save();c.beginPath();c.rect(x,y,W,H);c.clip()
 c.fillStyle='#34423a'
 for(let j=0;j<90;j++){const u=(j*137)%W,v=(j*97)%H;c.fillRect(x+u,y+v,1.3,1)}
 const rY=-h/2-6,a={x:-w/2-5,y:rY},b={x:w/2+5,y:rY}
 const r={id:'road',a,b,width:3,level:0,foot:true,bridge:false,tunnel:false,bounds:grow(between(a,b),1.5)}
 const scene={roads:new SpatialIndex([r])}
 c.save();c.transform(...proj.M)
 c.strokeStyle='#747769';c.lineWidth=4.4;c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke()
 c.strokeStyle='#3e4544';c.lineWidth=3;c.stroke()
 const way=approachFor(scene,p,()=>true)
 assert.ok(way);paintApproach(c,way);c.restore()
 base(c,p,proj.xy,k,tone)
 c.restore();c.strokeStyle='#657365';c.lineWidth=1;c.strokeRect(x,y,W,H)
 c.fillStyle='#202e2a';c.fillRect(x+1,y+1,330,34);c.fillStyle='#e2d5a9';c.font='bold 16px sans-serif';c.fillText(name+'  ·  '+w+' × '+h+' м',x+12,y+23)
}
const output=process.argv[2]||'/tmp/rotline-q26-sheet.png'
writeFileSync(output,image.toBuffer('image/png'))
// Actual polygon clipping pixel check and cache identity.
const hole=plan('warehouse',20,18)
hole.shape.push(rect(0,0,5,5)[0].reverse())
const surface=createCanvas(560,400),ctx=surface.getContext('2d'),proj=projection(280,200,12)
paintRoofDetail(ctx,hole,proj.xy,12)
const [hx,hy]=proj.xy(0,0,3.1)
assert.equal(ctx.getImageData(Math.round(hx),Math.round(hy),1,1).data[3],0,'courtyard cannot be filled')
assert.equal(roofDetail(hole),roofDetail(hole))
// Same native surface, same geometry and projection, prior generic stroke
// pattern vs the new cached composition. Local software raster, not game FPS.
const testCanvas=createCanvas(1280,720),tc=testCanvas.getContext('2d'),k=8,pr=projection(640,350,k)
const plans=Array.from({length:28},(_,i)=>plan(spec[i%4][1],9+i%9,8+i%6,-30+i%7*9,-20+Math.floor(i/7)*12))
function old(p){
 tc.save();outlinePath(tc,p.shape,(x,y)=>pr.xy(x,y,3.1));tc.clip('evenodd')
 const {left,right,bottom,top}=p.bounds
 const segment=(a,b,color,width)=>{tc.beginPath();tc.moveTo(...a);tc.lineTo(...b);tc.strokeStyle=color;tc.lineWidth=width;tc.stroke()}
 for(let x=Math.floor(left/1.2)*1.2;x<=right;x+=1.2){
  segment(pr.xy(x,bottom,3.1),pr.xy(x,top,3.1),'#14262765',2)
  segment(pr.xy(x+.08,bottom,3.1),pr.xy(x+.08,top,3.1),'#fafbc02c',1)
 }
 for(let y=Math.floor(bottom/1.2)*1.2;y<=top;y+=6)segment(pr.xy(left,y,3.1),pr.xy(right,y,3.1),'#2634355a',1)
 tc.restore()
}
const newRoof=p=>paintRoofDetail(tc,p,pr.xy,k)
for(let i=0;i<5;i++){for(const p of plans){old(p);newRoof(p)}}
const runs=[[],[]]
for(let j=0;j<40;j++)for(const type of j%2?[1,0]:[0,1]){
 tc.clearRect(0,0,1280,720);const t=performance.now()
 plans.forEach(type?newRoof:old);runs[type].push(performance.now()-t)
}
const stats=r=>{r.sort((a,b)=>a-b);return {median:r[Math.floor(r.length*.5)],p95:r[Math.floor(r.length*.95)]}}
console.log(JSON.stringify({proof:output,clipsHole:true,plans:plans.length,old:stats(runs[0]),new:stats(runs[1]),maximumMarks:Math.max(...plans.map(p=>roofDetail(p).marks))}))
