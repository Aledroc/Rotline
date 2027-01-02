import {heldCratePoint,vertical} from '../characters/rig.ts'
/** Native metre/isometric projection, original human rig's eight facings.
 * Two thin wheels, actual triangle frame, saddle, bars and 30L rear basket.
 * No motor/car mask, no external art; the rider's hand/pedal anchors use
 * exactly this same projection. */
export function paintBicycle(c:CanvasRenderingContext2D,x:number,y:number,height:number,turn:number,phase=0){
 const size=height/vertical,pt=(a:number,b:number,z=0)=>heldCratePoint(turn,a,b,z) as [number,number]
 c.save();c.translate(x,y);c.scale(size,size);c.lineJoin=c.lineCap='round'
 function stroke(points:[number,number][],color:string,width:number,closed=false){c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);if(closed)c.closePath();c.strokeStyle=color;c.lineWidth=width;c.stroke()}
 function fill(points:[number,number][],color:string){c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);c.closePath();c.fillStyle=color;c.fill()}
 const wheel=(a:number)=>{
  const poly=Array.from({length:25},(_,i)=>{const theta=i*Math.PI/12;return pt(a+.30*Math.cos(theta),0,.32+.30*Math.sin(theta))})
  stroke(poly,'#202a2d',5,true);stroke(poly,'#9b9e8e',1.25,true)
  for(let i=0;i<6;i++){const t=i*Math.PI/3;stroke([pt(a,0,.32),pt(a+.27*Math.cos(t),0,.32+.27*Math.sin(t))],'#6b7774',.65)}
 }
 const reverse=Math.cos(turn*Math.PI/4)<0;wheel(reverse?.60:-.60);wheel(reverse?-.60:.60)
 const crank=pt(.04,0,.34),saddle=pt(-.12,0,.91),head=pt(.43,0,.80),back=pt(-.60,0,.32),front=pt(.60,0,.32),bar=pt(.52,0,1.06)
 for(const a of [[back,crank,saddle,back],[crank,head,saddle],[head,front],[head,bar]] as [number,number][][]){stroke(a,'#293332',4.1);stroke(a,'#83907b',2.2)}
 stroke([pt(-.25,0,.93),pt(.02,0,.93)],'#282c29',6)
 stroke([pt(.52,-.28,1.06),bar,pt(.52,.28,1.06)],'#262f30',3.3)
 stroke([pt(.52,-.28,1.06),pt(.52,-.18,1.06)],'#b9aba0',3);stroke([pt(.52,.18,1.06),pt(.52,.28,1.06)],'#b9aba0',3)
 for(const j of [1,-1]){const angle=phase*2*Math.PI,ax=.04+j*Math.cos(angle)*.17,z=.34+j*Math.sin(angle)*.14;stroke([crank,pt(ax,j*.16,z)],'#394644',2);stroke([pt(ax-.075,j*.16,z),pt(ax+.075,j*.16,z)],'#252d2d',3)}
 const a=-.82,b=-.39,side=.20,z=.75,top=.93,base=[pt(a,-side,z),pt(b,-side,z),pt(b,side,z),pt(a,side,z)],upper=[pt(a,-side,top),pt(b,-side,top),pt(b,side,top),pt(a,side,top)]
 fill(base,'#454e45');for(let i=0;i<4;i++){const j=(i+1)%4;fill([base[i],base[j],upper[j],upper[i]],i%2?'#59645a':'#6f7666');stroke([base[i],upper[i]],'#303b36',.9)}stroke(upper,'#28332d',2,true);stroke([pt(a,0,.94),pt(b,0,.94)],'#9b927a',1)
 c.restore()
}
