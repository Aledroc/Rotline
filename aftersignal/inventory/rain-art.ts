import type {GroundItem} from './model.ts'
export const largeRainArtBounds={halfLength:2/(4*.7),halfWidth:.7,height:1.75} as const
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

/** Native world-size sloping 2m² canvas, four wood legs, gutter and
 * an actual 80 L tank. Only coarse physical fill/clog state is public. */
export function paintLargeRain(c:CanvasRenderingContext2D,v:GroundItem,xy:(x:number,y:number,h?:number)=>number[]){
 const yaw=v.rainYaw??0,cs=Math.cos(yaw),sn=Math.sin(yaw),point=(x:number,y:number,z=0)=>xy(v.x+x*cs-y*sn,v.y+x*sn+y*cs,z)
 const poly=(ps:number[][],fill:string,stroke='#263934',sw=.9)=>{c.beginPath();ps.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=fill;c.fill();c.strokeStyle=stroke;c.lineWidth=sw;c.stroke()}
 const line=(a:number[],b:number[],col:string,width:number)=>{c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.strokeStyle=col;c.lineWidth=width;c.stroke()}
 const {halfLength:L,halfWidth:B,height}=largeRainArtBounds,h=(y:number)=>y>0?1.38:height,ring=(r:number,z:number)=>Array.from({length:16},(_,i)=>{const a=i/16*Math.PI*2;return point(Math.cos(a)*r,.12+Math.sin(a)*r,z)})
 c.save();poly([point(-L,-B,-.01),point(L,-B,-.01),point(L,B,-.01),point(-L,B,-.01)],'#17272444','#17272422')
 const posts=[[-L,-B],[L,-B],[L,B],[-L,B]].map(([x,y])=>({a:point(x,y,0),b:point(x,y,h(y)),x,y})).sort((a,b)=>a.a[1]-b.a[1]);for(const p of posts.slice(0,2)){line(p.a,p.b,'#483b2d',3.3);line(p.a,p.b,'#a08765',1.8)}
 const bottom=ring(.24,.02),top=ring(.245,.73),faces=bottom.map((p,i)=>{const j=(i+1)%bottom.length;return {i,y:(p[1]+bottom[j][1])/2,points:[p,bottom[j],top[j],top[i]]}}).sort((a,b)=>a.y-b.y)
 for(const f of faces.slice(-9))poly(f.points,f.i%2?'#607a77':'#718f85')
 for(const z of [.20,.56]){const r=ring(.249,z);for(let i=0;i<r.length;i++){const j=(i+1)%r.length;if((r[i][1]+r[j][1])/2>point(0,.12,z)[1])line(r[i],r[j],'#344b49',1.6)}}
 poly(top,'#a3b4a1');poly(ring(.19,.729),'#344e4b');const full=Math.max(0,Math.min(1,(v.rain??0)/10))
 if(full>0){const z=.06+.62*full;line(point(-.13,.345,.06),point(-.13,.345,z),'#273e43',3);line(point(-.13,.35,.06),point(-.13,.35,z),'#8fbdc3',1.4)}
 line(point(.19,.27,.15),point(.32,.33,.15),'#394d4b',2.4);line(point(.32,.33,.15),point(.32,.33,.11),'#879e91',1.4)
 for(const p of posts.slice(2)){line(p.a,p.b,'#483b2d',3.3);line(p.a,p.b,'#a08765',1.8)}
 // The actual solid sheet catches rain and drains to the central tank by a
 // visible gutter; seam and mesh distinguish it from a sleeping tent.
 const c0=point(-L,-B,h(-B)),c1=point(L,-B,h(-B)),c2=point(L,B,h(B)),c3=point(-L,B,h(B)),mid0=point(0,-B,h(-B)-.035),mid1=point(0,B,h(B)-.035)
 poly([c0,mid0,mid1,c3],'#617f78','#323f35');poly([mid0,c1,c2,mid1],'#78938a','#323f35');line(mid0,mid1,'#a4b8a4',.85);line(c3,c2,'#303e3a',3)
 line(point(0,B,h(B)-.02),point(0,B,.91),'#354b4a',2.8);line(point(0,B,.91),point(0,.17,.76),'#536b62',2.8)
 // Screen debris follows measured clog band, not random graphics each frame.
 for(let i=0;i<Math.min(8,v.rainClog??0);i++){const x=((i*43)%109)/109*1.12-.56,y=.54+(i%2)*.07,z=h(B)+(B-y)*(h(-B)-h(B))/(2*B)+.017;poly([point(x-.04,y,z),point(x+.025,y-.03,z),point(x+.06,y+.015,z),point(x,y+.045,z)],i%2?'#65724b':'#9a8159','#536047',.45)}
 c.restore()
}
