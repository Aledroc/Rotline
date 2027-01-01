import {nearDepthRing,projectionBounds,frontDepthPoint} from './district-cut.ts'
import {orientedBox,inRing,type Pair} from './worldgen/shape.ts'
import type {XY} from './worldgen/spatial.ts'
import type {ExteriorLayer} from './district-stack.ts'

type Project=(x:number,y:number,h?:number)=>number[]
type Screen={left:number,right:number,top:number,bottom:number}
type ShapeMask=Pair[][]
type ObjectProjection={screen:Screen,frontDepth:number,sample:XY}
type RoofProjection={screen:Screen,rings:ShapeMask}
const empty:readonly ShapeMask[]=[]
const intersects=(a:Screen,b:Screen)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top
export const maskAt=(rings:ShapeMask,q:XY)=>rings.reduce((n,ring)=>n+(ring.length>=3&&inRing(q,ring)?1:0),0)%2===1
function roofProjection(shape:ExteriorLayer['roofs'][number],top:number,project:Project):RoofProjection{
 const rings=shape.map(r=>r.map(([x,y])=>project(x,y,top) as Pair)),screen={left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity}
 for(const [x,y] of rings[0]){screen.left=Math.min(screen.left,x);screen.right=Math.max(screen.right,x);screen.top=Math.min(screen.top,y);screen.bottom=Math.max(screen.bottom,y)}
 return {screen,rings}
}
/** Real standing/crawling actors use the interpolated ground point and the
 * existing .32m walk collision radius. This is a conservative near ground
 * edge, not the height of the sprite or an arbitrary screen depth. */
export function actorRoofProjection(x:number,y:number,k:number,prone=false):ObjectProjection{
 return {screen:{left:x-2.0*k,right:x+2.0*k,top:y-2.7*k,bottom:y+.95*k},frontDepth:y+k*(prone?.72:.32/Math.SQRT2),sample:{x,y:y-k*(prone?.15:1.0)}}
}
export function spriteRoofProjection(x:number,y:number,size:number):ObjectProjection{
 return {screen:{left:x-size*.54,right:x+size*.54,top:y-size*.72,bottom:y+size*.38},frontDepth:y+size*.14,sample:{x,y:y-size*.19}}
}
/** True oriented native ground object, not its screen icon. Reuse actual
 * physical authored dimensions for rain tarp, tent, bedding and crate. */
export function boxRoofProjection(q:XY,yaw:number,halfLength:number,halfWidth:number,height:number,project:Project):ObjectProjection{
 const hull=orientedBox(q,{x:Math.cos(yaw),y:Math.sin(yaw)},halfLength,halfWidth),front=frontDepthPoint(hull,project),screen=projectionBounds(hull,project,height,0),[x,y]=project(q.x,q.y,height*.48)
 return {screen,frontDepth:project(front.x,front.y)[1],sample:{x,y}}
}
/** Frame-local, lazy opaque exposed roof polygons. At a shared screen pixel,
 * an opaque roof is physically nearer iff its true ground depth (pixel Y +
 * roof height) exceeds the object's conservative front ground depth. The
 * original roof/terrace rings, including holes, are never rewritten. No node,
 * canvas, full-map index or per-tick simulation. Active/ghost exteriors are
 * intentionally not supplied here. */
export function worldRoofDepth(layers:readonly ExteriorLayer[],project:Project,k:number){
 const roofLayers=layers.filter(l=>l.top>0&&l.roofs.length),cached=new Map<ExteriorLayer,RoofProjection[]>()
 function masksFor(object:ObjectProjection):readonly ShapeMask[]{
  let result:ShapeMask[]|undefined
  for(const layer of roofLayers){
   const b=layer.screen
   if(b&&(!intersects(b,object.screen)||b.bottom+layer.base*k<=object.frontDepth))continue
   let roofs=cached.get(layer)
   if(!roofs){roofs=layer.roofs.map(shape=>roofProjection(shape,layer.top,project));cached.set(layer,roofs)}
   const threshold=object.frontDepth-layer.top*k
   for(const roof of roofs){
    if(!intersects(roof.screen,object.screen)||roof.screen.bottom<=threshold)continue
    const rings=roof.screen.top>=threshold?roof.rings:roof.rings.map(r=>nearDepthRing(r,threshold))
    if(rings[0]?.length>=3)(result??=[]).push(rings)
   }
  }
  return result??empty
 }
 /** Only mask intersecting object draws. Respect the current paint order of
  * actors/items themselves; independent complements form a union, never
  * cancel overlapping roofs via an even-odd union. */
 function draw(c:CanvasRenderingContext2D,object:ObjectProjection,paint:()=>void){
  const masks=masksFor(object)
  if(!masks.length){paint();return false}
  const {width:W,height:H}=c.canvas
  c.save()
  let hidden=false
  try{
   for(const rings of masks){
    if(maskAt(rings,object.sample))hidden=true
    c.beginPath();c.rect(0,0,W,H)
    for(const ring of rings){
     if(ring.length<3)continue
     ring.forEach(([x,y],i)=>{if(i)c.lineTo(x,y);else c.moveTo(x,y)});c.closePath()
    }
    c.clip('evenodd')
   }
   paint()
  }finally{c.restore()}
  return hidden
 }
 const mightOverlap=(screen:Screen)=>roofLayers.some(l=>!l.screen||intersects(l.screen,screen))
 return {masksFor,draw,mightOverlap}
}
