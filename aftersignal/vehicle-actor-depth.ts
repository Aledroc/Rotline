import {sameDeck} from './worldgen/road-vehicle-state.ts'
import type {Position} from './worldgen/scene.ts'
import type {Shape,Pair} from './worldgen/shape.ts'
type Project=(x:number,y:number,h?:number)=>number[]
type Paint=(c:CanvasRenderingContext2D)=>void
export type VehicleActorLayer={ground:Pair[],position:Position,left:number,right:number,near:number,far:number,masks:Paint[],x:number,y:number,radius:number,top:number,k:number}
/** Compute exact near-ground edge of the oriented hull at a screen column.
 * A globally nearest corner cannot order a long vehicle against an actor
 * near one side/nose. Same camera projection as the existing house sort. */
export function nearestHullEdge(ground:readonly Pair[],x:number){
 let near=-Infinity
 for(let i=0;i<ground.length;i++){
  const a=ground[i],b=ground[(i+1)%ground.length],min=Math.min(a[0],b[0]),max=Math.max(a[0],b[0]);if(x<min-1e-6||x>max+1e-6)continue
  const dx=b[0]-a[0]
  if(Math.abs(dx)<1e-6){near=Math.max(near,a[1],b[1]);continue}
  const u=Math.max(0,Math.min(1,(x-a[0])/dx));near=Math.max(near,a[1]+u*(b[1]-a[1]))
 }
 return near
}
export function vehicleActorLayer(hull:Shape,position:Position,project:Project,k:number,halfLength:number,halfWidth:number,height:number,cargoOpen=false,serviceOpen=false):VehicleActorLayer{
 const ground=hull[0].map(([x,y])=>project(x,y) as Pair),[x,y]=project(position.x,position.y),left=Math.min(...ground.map(p=>p[0])),right=Math.max(...ground.map(p=>p[0])),near=Math.max(...ground.map(p=>p[1])),far=Math.min(...ground.map(p=>p[1]))
 // Native cached sprite includes ground shadow and actual open-panel overhang.
 // Bounded only for the temporary composite; physical hull is unchanged.
 const radius=Math.SQRT2*Math.hypot(halfLength+(cargoOpen?1.12:0),halfWidth)+.28,top=height+(cargoOpen?.65:0)+(serviceOpen?1.45:0)+.25
 return {ground,position,left,right,near,far,masks:[],x,y,radius,top,k}
}
export function foregroundActor(layer:VehicleActorLayer,position:Position,x:number,y:number,halfWidth:number){
 // Actors with later ground painter depth already draw normally in front.
 // Back-facing actors and occupants on another deck must remain occluded.
 if(!sameDeck(layer.position,position)||y>=layer.near-1e-6||y<=layer.far||x+halfWidth<=layer.left||x-halfWidth>=layer.right)return false
 const column=Math.max(layer.left,Math.min(layer.right,x)),edge=nearestHullEdge(layer.ground,column)
 // The feet really are on the camera-facing side of this local hull cross
 // section; do not make an actor behind the car visible through its roof.
 return Number.isFinite(edge)&&y>edge+.01
}
export function addVehicleActorMask(layers:readonly VehicleActorLayer[],position:Position,x:number,y:number,halfWidth:number,paint:Paint){
 for(const a of layers)if(foregroundActor(a,position,x,y,halfWidth))a.masks.push(paint)
}
/** Keep global vehicle/house/other actor draw order. Only where a proven
 * earlier foreground body would be incorrectly overwritten by the late
 * vehicle, remove its exact native alpha silhouette from a tight reusable
 * temporary vehicle bitmap. The already-painted scene remains intact:
 * any intervening genuine foreground wall/actor is not repainted. */
export function vehicleActorCompositor(create:()=>HTMLCanvasElement=()=>document.createElement('canvas'),profile=false){
 let scratch:HTMLCanvasElement|undefined
 function paint(c:CanvasRenderingContext2D,layer:VehicleActorLayer,body:Paint){
  if(!layer.masks.length){body(c);return}
  const k=layer.k,R=layer.radius*k,left=Math.max(0,Math.floor(layer.x-R)),right=Math.min(c.canvas.width,Math.ceil(layer.x+R)),top=Math.max(0,Math.floor(layer.y-R*.5-layer.top*k)),bottom=Math.min(c.canvas.height,Math.ceil(layer.y+R*.5+.2*k)),w=right-left,h=bottom-top
  if(w<=0||h<=0){body(c);return}
  const start=profile?performance.now():0
  scratch??=create();if(scratch.width<w)scratch.width=w;if(scratch.height<h)scratch.height=h
  const g=scratch.getContext('2d');if(!g){body(c);return}
  g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.globalCompositeOperation='source-over';g.clearRect(0,0,w,h)
  g.save();g.translate(-left,-top);body(g)
  g.globalCompositeOperation='destination-out';for(const mask of layer.masks)mask(g)
  g.restore()
  c.drawImage(scratch,0,0,w,h,left,top,w,h)
  if(profile)performance.measure('rotline.vehicleActorMask',{start,end:performance.now(),detail:{actors:layer.masks.length,width:w,height:h}})
 }
 return {paint}
}
