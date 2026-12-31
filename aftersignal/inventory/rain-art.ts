import type {GroundItem} from './model.ts'
/** A small actual open enamel bucket in projected world metres. Contents
 * are rendered coarsely, never as a spatial interaction highlight. */
export function paintRainBucket(c:CanvasRenderingContext2D,v:GroundItem,xy:(x:number,y:number,h?:number)=>number[]){
 const ring=(r:number,z:number)=>Array.from({length:12},(_,i)=>{const t=i/12*Math.PI*2;return xy(v.x+Math.cos(t)*r,v.y+Math.sin(t)*r,z)})
 const poly=(pts:number[][],fill:string,stroke='#303e3c')=>{c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=fill;c.fill();c.strokeStyle=stroke;c.lineWidth=.9;c.stroke()}
 const lower=ring(.115,0),upper=ring(.15,.255),rim=ring(.13,.252)
 c.save();poly(ring(.18,-.01),'#16282466','#16282444')
 const faces=lower.map((p,i)=>{const j=(i+1)%lower.length;return {i,y:(p[1]+lower[j][1])*.5,points:[p,lower[j],upper[j],upper[i]]}}).sort((a,b)=>a.y-b.y)
 for(const f of faces.slice(-7))poly(f.points,f.i%2?'#6b8984':'#839c92')
 poly(upper,'#a9b5a1');poly(rim,'#334b4d')
 const full=Math.max(0,Math.min(1,(v.rain??0)/10))
 if(full>0)poly(ring(.115+.012*full,.22),'#527c8b','#9cbabb')
 const [x,y]=xy(v.x-.15,v.y,.22),[u,z]=xy(v.x+.15,v.y,.22),[m,n]=xy(v.x,v.y,.08)
 c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(m,n,u,z);c.strokeStyle='#3d514d';c.lineWidth=1.6;c.stroke();c.restore()
}
