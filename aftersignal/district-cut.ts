import {axis,leftNormal,offset,inShape,inRing,lerp,edges,turn,clearance,orientedBox,intersects,xy as pairPoint,type Pair,type Shape} from './worldgen/shape.ts'
import type {XY} from './worldgen/spatial.ts'
import type {Plan,Piece} from './worldgen/scene.ts'
import type {ExteriorFamily,ExteriorLayer} from './district-stack.ts'
/** A cutaway is a property of a whole supporting wall line, not of its
 * individual window/door/solid fragments. Closing or breaking a window cannot
 * change the cut plane. Exterior foreground sides are determined by the true
 * shell interior and current camera projection; interior lines use the same
 * unbounded projection of the observer for every collinear fragment. */
export function wallCutHeight(plan:Plan,wall:Piece,player:XY,depth:(p:XY)=>number,cut:boolean){
 const full=wall.interior?2.45:3.1,low=wall.interior?.29:.43
 if(!cut)return full
 const d=axis(wall.a,wall.b)
 if(wall.interior){
  const t=(player.x-wall.a.x)*d.x+(player.y-wall.a.y)*d.y
  const onLine=offset(wall.a,d,t)
  return depth(onLine)>depth(player)+.1?low:full
 }
 const midpoint=lerp(wall.a,wall.b,.5),n=leftNormal(d)
 const inward=inShape(offset(midpoint,n,.035),plan.shape)?n:{x:-n.x,y:-n.y}
 return depth(offset(midpoint,inward,-1))>depth(midpoint)+.001?low:full
}

/** A closed opaque extrusion hides outside walls facing away from the
 * camera. Only eliminate a real boundary segment with a proven outward
 * side. Keep tangent/ambiguous segments, never use this for cutaways or
 * a stack with open portals. The caller composites whole faded stacks. */
export function exteriorWallFacing(plan:Plan,wall:Piece,signs:XY){
 if(wall.interior)return true
 const midpoint=lerp(wall.a,wall.b,.5),n=leftNormal(axis(wall.a,wall.b))
 const left=inShape(offset(midpoint,n,.035),plan.shape),right=inShape(offset(midpoint,n,-.035),plan.shape)
 if(left===right)return true
 const side=left?-1:1
 return (n.x*signs.x+n.y*signs.y)*side>=-1e-8
}

// Draw-only strips: a long wall cannot have one painter depth at its midpoint
// or at the player-nearest point. Keep original geometry/IDs and keep complete
// doors, window frames and openings; split only opaque supporting surfaces.
const strips=new WeakMap<Piece,readonly Piece[]>()
export function wallRenderStrips(wall:Piece):readonly Piece[]{
 if(wall.kind!=='wall'&&wall.kind!=='inside')return [wall]
 const cached=strips.get(wall);if(cached)return cached
 const length=Math.hypot(wall.b.x-wall.a.x,wall.b.y-wall.a.y)
 const n=Math.min(24,Math.max(1,Math.ceil(length/1.35)))
 const result=n===1?[wall]:Array.from({length:n},(_,i)=>({...wall,a:i===0?wall.a:lerp(wall.a,wall.b,i/n),b:i===n-1?wall.b:lerp(wall.a,wall.b,(i+1)/n)}))
 strips.set(wall,result);return result
}

// Screen AABB of a world footprint swept vertically from floor to roof.
// Broad phase only: the precise occupied mask uses the actual rings+holes.
type Project=(x:number,y:number,h?:number)=>number[]
type ScreenBounds={left:number,right:number,top:number,bottom:number}
export function projectionBounds(shape:Shape,project:Project,height:number,base=0):ScreenBounds{
 let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
 for(const [x,y] of shape[0])for(const h of height!==base?[base,height]:[base]){
  const [u,v]=project(x,y,h)
  left=Math.min(left,u);right=Math.max(right,u);top=Math.min(top,v);bottom=Math.max(bottom,v)
 }
 return {left,right,top,bottom}
}
export function overlapsOccupiedProjection(shape:Shape,project:Project,occupied:ScreenBounds,base=0,top=3.1){
 const b=projectionBounds(shape,project,top,base)
 return b.left<occupied.right&&b.right>occupied.left&&b.top<occupied.bottom&&b.bottom>occupied.top
}

// A broad phase box alone clips many harmless neighbors. Detect genuine
// screen-space intersection between the occupied floor and the roof or
// swept facade, respecting holes and ignoring edge-only contact.
export function occupiedSilhouetteOverlap(shape:Shape,occupied:Shape,project:Project,base=0,top=3.1){
 const mask=occupied.map(r=>r.map(([x,y])=>project(x,y,0) as Pair))
 const roof=shape.map(r=>r.map(([x,y])=>project(x,y,top) as Pair))
 const ground=shape.map(r=>r.map(([x,y])=>project(x,y,base) as Pair))
 const crosses=(a:XY,b:XY,c:XY,d:XY)=>turn(a,b,c)*turn(a,b,d)<-1e-5&&turn(c,d,a)*turn(c,d,b)<-1e-5
 const maskEdges=edges(mask)
 const overlap=(a:Shape)=>a[0].some(v=>clearance(pairPoint(v),mask)>.25)||mask[0].some(v=>clearance(pairPoint(v),a)>.25)||
  edges(a).some(e=>maskEdges.some(f=>crosses(e.a,e.b,f.a,f.b)))
 if(overlap(roof))return true
 for(let j=0;j<ground.length;j++)for(let i=0;i<ground[j].length;i++){
  const n=(i+1)%ground[j].length
  const wall:Shape=[[ground[j][i],ground[j][n],roof[j][n],roof[j][i]]]
  if(overlap(wall))return true
 }
 return false
}

/** Painter depth must come from the projected ground silhouette, not roof
 * height, plan centre or a fixed screen shift. Recompute just for the current
 * camera quadrant; no gameplay or persistent data. */
export function frontDepthPoint(shape:Shape,project:Project):XY{
 let point=shape[0][0],depth=-Infinity
 for(const v of shape[0]){const y=project(v[0],v[1])[1];if(y>depth){depth=y;point=v}}
 return {x:point[0],y:point[1]}
}

/** Clip a projected ring against the near-ground depth half-plane.
 * Roof pixels carry their original ground depth via the known height shift. */
export function nearDepthRing(ring:Pair[],threshold:number):Pair[]{
 const out:Pair[]=[]
 for(let i=0;i<ring.length;i++){
  const a=ring[(i+ring.length-1)%ring.length],b=ring[i],insideA=a[1]>threshold,insideB=b[1]>threshold
  if(insideA!==insideB){const t=(threshold-a[1])/(b[1]-a[1]);out.push([a[0]+(b[0]-a[0])*t,threshold])}
  if(insideB)out.push(b)
 }
 return out
}
/** Vehicle-only occlusion using exact projected roof/facade, clipped by
 * actual ground depth. A whole-building sort key is incorrect at the sides
 * of large or L-shaped footprints. Clip only nearby intersecting silhouettes,
 * never alter collision, ownership or hidden-room state. */
export function clipVehicleBehindExteriors(c:CanvasRenderingContext2D,plans:readonly (Plan|ExteriorLayer)[],project:Project,vehicle:{x:number,y:number,frontDepth:number},k:number){
 const {width:W,height:H}=c.canvas,extent=k*5
 const aabb={left:vehicle.x-extent,right:vehicle.x+extent,top:vehicle.y-4*k,bottom:vehicle.y+2*k}
 let masks=0,hidesBody=false
 const cut=(rings:Pair[][])=>{
  if(!rings[0]||rings[0].length<3)return
  const body={x:vehicle.x,y:vehicle.y-1.1*k}
  if(rings.reduce((n,ring)=>n+(ring.length>=3&&inRing(body,ring)?1:0),0)%2===1)hidesBody=true
  // Each complement clip intersects the prior one, so overlapping wall and
  // roof masks remove their union without even-odd cancellation.
  c.beginPath();c.rect(0,0,W,H)
  for(const ring of rings){
   if(ring.length<3)continue
   ring.forEach(([x,y],i)=>{if(i)c.lineTo(x,y);else c.moveTo(x,y)});c.closePath()
  }
  c.clip('evenodd');masks++
 }
 for(const layer of plans){
  const p='plan' in layer?layer.plan:layer,base='plan' in layer?layer.base:0,top='plan' in layer?layer.top:3.1,roofs='plan' in layer?layer.roofs:[p.shape]
  const b=('plan' in layer?layer.screen:undefined)??projectionBounds(p.shape,project,top,base)
  if(b.right<=aabb.left||b.left>=aabb.right||b.bottom<=aabb.top||b.top>=aabb.bottom||b.bottom+base*k<=vehicle.frontDepth)continue
  for(const shape of roofs)cut(shape.map(r=>nearDepthRing(r.map(([x,y])=>project(x,y,top) as Pair),vehicle.frontDepth-top*k)))
  for(const ring of p.shape)for(let i=0;i<ring.length;i++){
   const a=ring[i],z=ring[(i+1)%ring.length],u=project(a[0],a[1]) as Pair,v=project(z[0],z[1]) as Pair
   if(Math.max(u[1],v[1])<=vehicle.frontDepth||Math.max(u[0],v[0])<aabb.left||Math.min(u[0],v[0])>aabb.right)continue
   let first:Pair=u,last:Pair=v
   if(u[1]<=vehicle.frontDepth){const t=(vehicle.frontDepth-u[1])/(v[1]-u[1]);first=[u[0]+(v[0]-u[0])*t,vehicle.frontDepth]}
   if(v[1]<=vehicle.frontDepth){const t=(vehicle.frontDepth-v[1])/(u[1]-v[1]);last=[v[0]+(u[0]-v[0])*t,vehicle.frontDepth]}
   cut([[[first[0],first[1]-base*k],[last[0],last[1]-base*k],[last[0],last[1]-top*k],[first[0],first[1]-top*k]]])
  }
 }
 return {masks,hidesBody}
}

/** Exterior-only camera section. Along a real isometric camera ray, adding
 * h to both signed ground axes cancels elevation h. Test the complete
 * interval swept by the actor's 1.9m image (including its .32m collision
 * footprint), not just base/mid/top samples. No level/shape mutation. */
const obstructionEdges=new WeakMap<Plan,ReturnType<typeof edges>>()
export function footLayerObstructs(layer:ExteriorLayer,player:XY,signs:XY){
 if(layer.top<=.035)return false
 const start=Math.max(.035,layer.base-1.9),end=layer.top,shape=layer.plan.shape,bounds=layer.plan.bounds
 if(end<=start)return false
 const side={x:signs.y/Math.SQRT2,y:-signs.x/Math.SQRT2}
 for(const sample of [0,-.32,.32]){
  const p=sample?offset(player,side,sample):player,a=offset(p,signs,start),b=offset(p,signs,end)
  if(Math.max(a.x,b.x)<bounds.left||Math.min(a.x,b.x)>bounds.right||Math.max(a.y,b.y)<bounds.bottom||Math.min(a.y,b.y)>bounds.top)continue
  if(inShape(a,shape)||inShape(b,shape))return true
  let outline=obstructionEdges.get(layer.plan);if(!outline){outline=edges(shape);obstructionEdges.set(layer.plan,outline)}
  if(outline.some(e=>intersects(a,b,e.a,e.b)))return true
 }
 return false
}
export type FootHighriseCut={layers:readonly ExteriorLayer[],firstBlocked:number,cutAt:number,local:boolean,omitted:number}
/** An outdoor tower should not become a screen-wide glass ghost. Preserve
 * the genuinely readable lower levels and one neutral *section plane* at
 * the topmost retained slab; never call that slab the imported roof. Keep
 * ordinary short buildings, occupied floors/vehicles and nonblocking
 * views on their existing paths. Only screen-visible native family rows. */
export function footHighriseCut(family:ExteriorFamily,layers:readonly ExteriorLayer[],player:XY,level:number,signs:XY):FootHighriseCut|undefined{
 // Only a genuinely complete tall stack at the current exterior ground.
 if(level!==0||family.minimum!==0||family.frontier<3||![0,1,2,3].every(z=>family.plans.some(p=>p.level===z)))return
 const blocked=layers.find(l=>footLayerObstructs(l,player,signs))
 if(!blocked)return
 const firstBlocked=blocked.plan.level,local=firstBlocked<=level,cutAt=local?level:firstBlocked-1
 if(!layers.some(l=>l.plan.level>cutAt))return
 const kept=layers.filter(l=>l.plan.level<=cutAt).map(l=>l.plan.level===cutAt&&!(l.roofs.length===1&&l.roofs[0]===l.plan.shape)&&family.plans.some(p=>p.level===cutAt+1)?{...l,cutCap:true}:l)
 // The bottom of a lifted/stepped family need not be visible on this view.
 // Do not synthesize a lower floor or attach a fake cap to an absent layer.
 return {layers:kept,firstBlocked,cutAt,local,omitted:layers.length-kept.length}
}

/** Exterior ghost reveal for a genuinely occupied vehicle only. A compact
 * convex projection of its padded physical hull from ground to roof; never
 * an arbitrary screen circle, never changes collision or house contours. */
export type VehicleGhostReveal={ring:Pair[],screen:ScreenBounds,k:number}
export function occupiedVehicleReveal(p:XY,yaw:number,halfLength:number,halfWidth:number,height:number,project:Project,k:number):VehicleGhostReveal{
 const padded=orientedBox(p,{x:Math.cos(yaw),y:Math.sin(yaw)},halfLength+.72,halfWidth+.72)[0],points=padded.flatMap(([x,y])=>[project(x,y,-.20) as Pair,project(x,y,height+.35) as Pair]).sort((a,b)=>a[0]-b[0]||a[1]-b[1])
 const cross=(a:Pair,b:Pair,c:Pair)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]),chain=(source:Pair[])=>{const out:Pair[]=[];for(const q of source){while(out.length>=2&&cross(out.at(-2)!,out.at(-1)!,q)<=1e-7)out.pop();out.push(q)}return out.slice(0,-1)}
 const ring=[...chain(points),...chain(points.slice().reverse())],margin=k*1.10,screen={left:Math.min(...ring.map(v=>v[0]))-margin,right:Math.max(...ring.map(v=>v[0]))+margin,top:Math.min(...ring.map(v=>v[1]))-margin,bottom:Math.max(...ring.map(v=>v[1]))+margin}
 return {ring,screen,k}
}
export function revealOverlaps(reveal:VehicleGhostReveal,screen:ScreenBounds){const a=reveal.screen;return a.left<screen.right&&a.right>screen.left&&a.top<screen.bottom&&a.bottom>screen.top}
/** Local vertical camera cutaway through only the already-faded actual
 * foreground family. The width is the physical padded hull projection; the
 * opening runs to BOTH real stack edges, never an isolated opaque car pasted
 * into a closed hole halfway up a facade. One continuous alpha gradient,
 * no coloured border, stepped strokes, extra bitmap or world erasure. */
export function occupiedGhostSection(reveal:VehicleGhostReveal,stack:ScreenBounds,width:number,height:number):ScreenBounds|undefined{
 const left=Math.max(0,reveal.screen.left),right=Math.min(width,reveal.screen.right),top=Math.max(0,stack.top-2),bottom=Math.min(height,stack.bottom+2)
 if(left>=right||top>=bottom)return
 return {left,right,top,bottom}
}
export function removeOccupiedVehicleGhost(c:CanvasRenderingContext2D,reveal:VehicleGhostReveal,stack:ScreenBounds){
 const section=occupiedGhostSection(reveal,stack,c.canvas.width,c.canvas.height);if(!section)return
 const {left,right,top,bottom}=section,a=reveal.screen,feather=Math.min(reveal.k*1.10,(a.right-a.left)/2),f=feather/(a.right-a.left)
 c.save();c.globalCompositeOperation='destination-out';c.globalAlpha=1
 const gradient=c.createLinearGradient(a.left,0,a.right,0)
 for(const [at,value] of [[0,0],[f*.25,.10],[f*.50,.50],[f*.75,.90],[f,1],[1-f,1],[1-f*.75,.90],[1-f*.50,.50],[1-f*.25,.10],[1,0]])gradient.addColorStop(at,'rgba(0,0,0,'+value+')')
 c.fillStyle=gradient;c.fillRect(left,top,right-left,bottom-top);c.restore();return section
}
