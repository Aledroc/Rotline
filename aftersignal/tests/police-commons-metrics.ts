import {inBox,width,depth} from '../interiors/geometry.ts'
import type {Interior} from '../interiors/model.ts'
import {inShape,distance2} from '../worldgen/shape.ts'
import type {Bounds,XY} from '../worldgen/spatial.ts'
const step=.25
const distRect=(p:XY,b:Bounds)=>Math.hypot(Math.max(b.left-p.x,p.x-b.right,0),Math.max(b.bottom-p.y,p.y-b.top,0))
const shared=(a:Bounds,b:Bounds)=>(Math.abs(a.left-b.right)<.02||Math.abs(a.right-b.left)<.02?Math.max(0,Math.min(a.top,b.top)-Math.max(a.bottom,b.bottom)):0)+(Math.abs(a.bottom-b.top)<.02||Math.abs(a.top-b.bottom)<.02?Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left)):0)
/** Test-only architecture measurements. Wide core is the centre area of
 * unassigned hall at least 1.2m from any physical room/facade boundary;
 * moat is the narrow gap between facade and room (<1.5m total width).
 * Neither metric falsely calls structural strips or actual rooms walkable. */
export function commonsMetrics(f:Interior){
 const closed=f.zones.slice(1).filter(z=>!z.open),roles=f.zones.slice(1),b=f.outline.bounds,nx=Math.ceil(width(b)/step),ny=Math.ceil(depth(b)/step),cells=new Uint8Array(nx*ny)
 const edges=f.outline.shape.flatMap(r=>r.map((v,i)=>[{x:v[0],y:v[1]},{x:r[(i+1)%r.length][0],y:r[(i+1)%r.length][1]}] as const)),distFacade=(p:XY)=>Math.sqrt(Math.min(...edges.map(([a,b])=>distance2(p,a,b))))
 const at=(i:number)=>({x:b.left+(i%nx+.5)*step,y:b.bottom+(Math.floor(i/nx)+.5)*step})
 let total=0,wide=0,moat=0,veryWide=0,max=0
 for(let i=0;i<cells.length;i++){const p=at(i);if(!inShape(p,f.outline.shape)||roles.some(z=>inBox(p,z.bounds)))continue;total++;const df=distFacade(p),dr=Math.min(...closed.map(z=>distRect(p,z.bounds))),d=Math.min(df,dr);max=Math.max(max,d);if(d>=1.2){wide++;cells[i]=1}if(d>=1.8)veryWide++;if(df+dr<1.5)moat++}
 const groups:{area:number,c:XY,b:Bounds}[]=[]
 for(let i=0;i<cells.length;i++){if(cells[i]!==1)continue;const group=[i];cells[i]=2;for(let k=0;k<group.length;k++){const j=group[k],x=j%nx,y=Math.floor(j/nx);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const u=x+dx,v=y+dy,l=v*nx+u;if(u>=0&&u<nx&&v>=0&&v<ny&&cells[l]===1){cells[l]=2;group.push(l)}}}const pts=group.map(at);groups.push({area:group.length*step*step,c:pts[Math.floor(pts.length/2)],b:{left:Math.min(...pts.map(v=>v.x)),right:Math.max(...pts.map(v=>v.x)),bottom:Math.min(...pts.map(v=>v.y)),top:Math.max(...pts.map(v=>v.y))}})}
 function facadeContact(r:Bounds){let n=0;for(let x=r.left+.125;x<r.right;x+=.25)for(const y of [r.bottom,r.top])if(distFacade({x,y})<=.40)n+=.25;for(let y=r.bottom+.125;y<r.top;y+=.25)for(const x of [r.left,r.right])if(distFacade({x,y})<=.40)n+=.25;return n}
 const contacts=closed.map(z=>({kind:z.kind,id:z.id,facade:facadeContact(z.bounds),shared:closed.filter(q=>q!==z).reduce((n,q)=>n+shared(z.bounds,q.bounds),0)}))
 return {hallArea:total*step*step,wideCore:wide*step*step,veryWideCore:veryWide*step*step,moat:moat*step*step,maxHalfWidth:max,closed:closed.length,facadeRooms:contacts.filter(v=>v.facade>=1.5).length,sharedRooms:contacts.filter(v=>v.shared>=1.5).length,islands:contacts.filter(v=>Math.max(v.facade,v.shared)<1.5).length,groups:groups.sort((a,b)=>b.area-a.area),contacts}
}
