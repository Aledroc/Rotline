import {distance,type XY} from './spatial.ts'
import {Frontier} from './roads.ts'
import {traversable,type GeoWorld,type Position,type Scene,type Passage} from './scene.ts'
import {offset} from './shape.ts'
const steps=[[1,0],[0,1],[-1,0],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]
export function simplifyPath(path:XY[],free:(a:XY,b:XY)=>boolean){
 if(path.length<=2)return path
 const out=[path[0]]
 for(let i=0;i<path.length-1;){
  let j=i+1
  // Exponential lookahead avoids repeatedly tracing a long route through the whole district.
  for(let n=2;i+n<=path.length&&j<path.length-1;n*=2){
   const next=Math.min(i+n,path.length-1)
   if(!free(path[i],path[next]))break
   j=next
  }
  while(j+1<path.length&&free(path[i],path[j+1]))j++
  out.push(path[j]);i=j
 }
 return out
}

/** Grid A* with continuous segment validation. No diagonal corner cutting.
 * start and end need not be grid aligned or cell centres. */
export function findRoute(scene:Scene,w:GeoWorld,start:Position,end:Position,
 kind:Passage='walk',spacing=1,budget=50000,edges?:Map<string,boolean>):XY[]|undefined{
 const level=start.level??0
 if(level!==(end.level??0)||spacing<=0||!Number.isFinite(start.x+start.y+end.x+end.y+spacing))return
 const place=(p:XY)=>level?{...p,level}:p
 const scale=1/spacing
 const edgePrefix=`${level}:${kind}:${spacing}:`
 const free=(p:XY,q:XY)=>{
  const px=p.x*scale,py=p.y*scale,qx=q.x*scale,qy=q.y*scale
  // Only short, grid-aligned edges are likely to recur between actors.
  // Keep exact, directional coordinates; never cache arbitrary long shortcuts.
  if(!edges||'track' in p||'track' in q||!Number.isSafeInteger(px)||!Number.isSafeInteger(py)||
   !Number.isSafeInteger(qx)||!Number.isSafeInteger(qy)||
   Math.abs(px-qx)>1||Math.abs(py-qy)>1)return traversable(scene,w,place(p),place(q),kind)
  const key=`${edgePrefix}${px},${py}:${qx},${qy}`
  const cached=edges.get(key)
  if(cached!==undefined)return cached
  const result=traversable(scene,w,place(p),place(q),kind)
  if(edges.size<25000)edges.set(key,result)
  return result
 }
 if(!free(start,start)||!free(end,end))return
 if(free(start,end))return [{x:start.x,y:start.y},{x:end.x,y:end.y}]
 const coords=(x:number,y:number)=>x*1e6+y
 type Step={x:number,y:number,ix:number,iy:number,prev?:Step,cost:number}
 const origin:Step={x:start.x,y:start.y,ix:0,iy:0,cost:0}
 const queue=new Frontier<Step>()
 const reached=new Map<number,number>()
 const closed=new Set<number>()
 function visit(ix:number,iy:number,from:Step){
  const key=coords(ix,iy)
  if(closed.has(key))return
  const p={x:ix*spacing,y:iy*spacing}
  const cost=distance(from,p)+from.cost
  if(cost+1e-7>=(reached.get(key)??Infinity)||!free(from,p))return
  reached.set(key,cost)
  queue.push(cost+distance(p,end)*1.12,{...p,ix,iy,prev:from,cost})
 }
 const x=Math.round(start.x*scale),y=Math.round(start.y*scale)
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)visit(x+i,y+j,origin)
 while(queue.heap.length&&closed.size<budget){
  const {value:p}=queue.pop()
  const key=coords(p.ix,p.iy)
  if(closed.has(key))continue
  closed.add(key)
  if(distance(p,end)<spacing*2.5&&free(p,end)){
   const result:XY[]=[{x:end.x,y:end.y}]
   for(let q:Step|undefined=p;q;q=q.prev)result.push({x:q.x,y:q.y})
   return simplifyPath(result.reverse(),free)
  }
  for(const [dx,dy] of steps)visit(p.ix+dx,p.iy+dy,p)
 }
}
export function metres(path:XY[]){
 let sum=0
 for(let i=1;i<path.length;i++)sum+=distance(path[i-1],path[i])
 return sum
}

/** Locate a free nearby cell without crossing a barrier en route. */
export function landing(scene:Scene,w:GeoWorld,from:Position,max:number,radius=.32,occupied:Position[]=[]){
 for(let d=Math.max(1,radius);d<=max;d+=.4)for(let j=0;j<16;j++){
  const p={...offset(from,{x:Math.cos(j*Math.PI/8),y:Math.sin(j*Math.PI/8)},d),level:from.level}
  if(occupied.every(q=>distance(p,q)>.75)&&traversable(scene,w,from,p,radius>.4?'cart':'walk'))return p
 }
}
