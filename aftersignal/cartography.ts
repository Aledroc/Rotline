import {outlinePath,inShape,shapeBounds,surface,type Shape} from './worldgen/shape.ts'
import {distance,around,byId,SpatialIndex,type Bounds,type XY} from './worldgen/spatial.ts'
import type {Overview,Scene} from './worldgen/scene.ts'
import type {World} from './sim.ts'
import {localNames} from './worldgen/scenario.ts'
import {mapPurposeCode,mapPurposeLabel} from './worldgen/map-purpose.ts'
import type {Directions} from './worldgen/transport.ts'

type Context=CanvasRenderingContext2D
const atlasCache=new WeakMap<Overview,HTMLCanvasElement>()
/** Draw static overview once per snapshot. This is deliberately separate from collision layers. */
export function paintAtlas(c:Context,map:Overview){
 const {left,bottom,right,top}=map.header.bounds
 const project=(x:number,y:number)=>[x-left,top-y]
 c.fillStyle='#293b31';c.fillRect(0,0,right-left,top-bottom)
 for(const [areas,colour] of [[map.green,'#3b523b'],[map.water,'#386169']] as const){
  c.fillStyle=colour
  for(const area of areas){outlinePath(c,area,project);c.fill('evenodd')}
 }
 c.save()
 c.lineCap='round';c.lineJoin='round'
 for(const layer of [-1,0,1]){
  for(const [x,y,u,v,width,level] of map.paths){
   if(Math.sign(level)!==layer)continue
   c.beginPath()
   c.moveTo(x-left,top-y);c.lineTo(u-left,top-v)
   c.lineWidth=Math.max(2,width)
   c.strokeStyle=layer<0?'#344d50':layer>0?'#a9afa0':width>=7?'#89907d':'#5c7069'
   c.setLineDash(layer<0?[8,6]:[])
   c.stroke()
  }
 }
 c.restore()
 c.fillStyle='#a6b08b'
 for(const p of map.footprints){
  outlinePath(c,p,project);c.fill('evenodd')
 }
 c.beginPath()
 for(let n=0;n<=2048;n+=128){
  c.moveTo(n,0);c.lineTo(n,2048);c.moveTo(0,n);c.lineTo(2048,n)
 }
 c.strokeStyle='#e7e6cc16';c.lineWidth=1.5;c.stroke()
}
function sheet(c:Context,map:Overview){
 let canvas=atlasCache.get(map)
 if(!canvas){
  canvas=document.createElement('canvas')
  canvas.width=2048;canvas.height=2048
  const ctx=canvas.getContext('2d')
  if(!ctx){paintAtlas(c,map);return}
  paintAtlas(ctx,map)
  atlasCache.set(map,canvas)
 }
 c.drawImage(canvas,0,0)
}
export function previewPoint(x:number,y:number,quarter:number,zoom:number,centre:XY){
 const k=zoom*600/2048,a=quarter*Math.PI/2,dx=(x-300)/k,dy=(y-300)/k
 return {x:centre.x+dx*Math.cos(a)+dy*Math.sin(a),y:centre.y+dx*Math.sin(a)-dy*Math.cos(a)}
}
/** Never reveal blank space outside the actual bounded native district. */
export function clampPreviewCentre(p:XY,zoom:number):XY{
 const edge=1024/Math.max(1,zoom),clamp=(n:number)=>Math.max(edge,Math.min(2048-edge,n))
 return {x:clamp(p.x),y:clamp(p.y)}
}
/** Preserve the exact unclamped intent separately from the visible centre.
 * The 600-unit canvas makes the release threshold independent of map zoom,
 * rotation and physical CSS/dialog size. No source request while dragging. */
export const previewEdgeThreshold=60
export function panPreview(origin:XY,dx:number,dy:number,quarter:number,zoom:number){
 const shift=previewPoint(300+dx,300+dy,quarter,zoom,origin)
 const wanted={x:2*origin.x-shift.x,y:2*origin.y-shift.y}
 const centre=clampPreviewCentre(wanted,zoom)
 const overflow=distance(wanted,centre)*zoom*600/2048
 return {wanted,centre,beyond:overflow>=previewEdgeThreshold}
}
export function paintPreview(c:Context,map:Overview,quarter:number,zoom:number,centre:XY={x:1024,y:1024},selection?:{index:number,near:XY}){
 c.save()
 c.clearRect(0,0,600,600)
 c.translate(300,300)
 c.rotate(Math.PI*quarter/2)
 c.scale(zoom*600/2048,zoom*600/2048)
 c.translate(-centre.x,-(2048-centre.y))
 if(zoom>7)paintAtlas(c,map);else sheet(c,map)
 if(selection&&map.footprints[selection.index]){
  outlinePath(c,map.footprints[selection.index],(x,y)=>[x,2048-y])
  c.strokeStyle='#ebc67e';c.lineWidth=4/(zoom*600/2048);c.stroke()
  const q=selection.near,r=5/(zoom*600/2048)
  c.fillStyle='#ffc473';c.strokeStyle='#26362b';c.lineWidth=2/(zoom*600/2048)
  c.beginPath();c.arc(q.x,2048-q.y,r,0,Math.PI*2);c.fill();c.stroke()
 }
 c.restore()
 c.save()
 c.strokeStyle='#f6c074';c.lineWidth=2
 c.strokeRect(1,1,598,598)
 c.fillStyle='#152727e8';c.fillRect(14,14,140,38)
 c.fillStyle='#f4ddbb';c.textAlign='left';c.font='bold 17px monospace'
 c.fillText(['Север ↑','Север →','Север ↓','Север ←'][(quarter%4+4)%4],27,39)
 c.fillStyle='#152727e8';c.fillRect(14,544,172,40)
 c.fillStyle='#fff0c8';c.fillText(Math.round(512/zoom)+' м',25,568)
 c.fillRect(25,575,150,2);c.fillRect(25,569,2,8);c.fillRect(173,569,2,8)
 
 c.restore()
}

export type MapHit={key:string,label:string,shape?:Shape,world:XY,target?:number,source:'native'|'overview'|'vehicle'}
export const mapView={zoom:1,x:0,y:0,directions:undefined as Directions|undefined,hover:undefined as MapHit|undefined}
export function zoomMap(amount:number){
 mapView.zoom=Math.max(1,Math.min(8,mapView.zoom*Math.exp(-amount*.002)))
 if(mapView.zoom===1)mapView.x=mapView.y=0
}
type MapView=Pick<typeof mapView,'zoom'|'x'|'y'>
/** One shared metric projection for actual render, hover, click, touch and
 * pointer-centred zoom. Use the whole map width; compact toolbar reserves
 * only the top band, never a destination list on the right. */
export function mapProjection(W:number,H:number,p:XY,training=false,view:MapView=mapView){
 const margin=W<900?12:20,left=margin,right=W-margin,top=margin+(W<540?132:W<900?86:56),bottom=Math.max(top+1,H-margin-30)
 const usable=right-left,height=bottom-top,k=Math.max(.001,Math.min(usable,height)/2048*view.zoom)
 const centre=(n:number)=>Math.max(0,Math.min(2048,n)),origin=training?{x:995,y:961}:p
 const cx=view.zoom>1?centre(origin.x-view.x/k):1024,cy=view.zoom>1?centre(origin.y+view.y/k):1024
 const X=(x:number)=>left+usable/2+(x-cx)*k,Y=(y:number)=>top+height/2+(cy-y)*k
 const world=(x:number,y:number):XY|undefined=>{
  if(x<left||x>right||y<top||y>bottom)return
  const q={x:cx+(x-left-usable/2)/k,y:cy-(y-top-height/2)/k}
  if(q.x<0||q.x>2048||q.y<0||q.y>2048)return
  return q
 }
 return {left,right,top,bottom,usable,height,k,X,Y,world}
}
function clampMapPan(W:number,H:number,p:XY,training:boolean){
 const {k}=mapProjection(W,H,p,training),origin=training?{x:995,y:961}:p
 mapView.x=Math.max((origin.x-2048)*k,Math.min(origin.x*k,mapView.x))
 mapView.y=Math.max(-origin.y*k,Math.min((2048-origin.y)*k,mapView.y))
}
export function panMapBy(dx:number,dy:number,W:number,H:number,p:XY,training:boolean){
 if(mapView.zoom<=1)return
 mapView.x+=dx;mapView.y+=dy;clampMapPan(W,H,p,training)
}
export function zoomMapAt(amount:number,W:number,H:number,p:XY,training:boolean,x:number,y:number){
 const before=mapProjection(W,H,p,training).world(x,y)
 zoomMap(amount)
 if(!before||mapView.zoom===1){if(mapView.zoom>1)clampMapPan(W,H,p,training);return}
 const after=mapProjection(W,H,p,training)
 // Preserve the actual point under the pointer. Relative projected position
 // remains meaningful even at the edge clamp.
 const dx=after.X(before.x)-x,dy=after.Y(before.y)-y
 mapView.x-=dx;mapView.y-=dy;clampMapPan(W,H,p,training)
}
type OverviewFeature={index:number,bounds:Bounds,shape:Shape,area:number}
const purposeIndex=new WeakMap<Overview,SpatialIndex<OverviewFeature>>()
function overviewHit(overview:Overview,q:XY){
 let index=purposeIndex.get(overview)
 if(!index){
  const features=overview.footprints.map((shape,i)=>({index:i,shape,bounds:shapeBounds(shape),area:surface(shape)}))
  index=new SpatialIndex(features,64);purposeIndex.set(overview,index)
 }
 return index.query(around(q,.001)).filter(v=>inShape(q,v.shape)).sort((a,b)=>a.area-b.area||a.index-b.index)[0]
}
export function mapHitAt(w:World,scene:Scene,projection:ReturnType<typeof mapProjection>,sx:number,sy:number):MapHit|undefined{
 const q=projection.world(sx,sy);if(!q)return
 const plan=scene.index.query(around(q,.001)).filter(p=>p.level===0&&inShape(q,p.shape)).sort((a,b)=>a.area-b.area||byId(a,b))[0]
 if(plan){
  const site=w.sites.findIndex((s,i)=>i!==1&&!!s.plan&&(s.plan===plan.id||scene.plans.get(s.plan)?.building===plan.building)),target=site>=0?site:undefined
  const code=mapPurposeCode(plan),purpose=mapPurposeLabel(code),label=target!==undefined&&code!=='unknown'&&!code.includes('?')&&!code.startsWith('~')?(localNames(w)[target]??purpose):purpose
  return {key:plan.id,label,shape:plan.shape,world:q,target,source:'native'}
 }
 // The entire district sheet is visible even outside the streamed warm
 // plans. Resolve the exact rendered rough contour to its static native
 // purpose receipt, never ask the server per hover or guess a nearby role.
 const overview=scene.map.overview,feature=overviewHit(overview,q)
 if(!feature){
  // Let the actual building contour win over a low-zoom marker whose
  // screen hit radius can otherwise obscure many little buildings.
  const van=w.sites[1]
  if(van&&Math.hypot(projection.X(van.x)-sx,projection.Y(van.y)-sy)<=7)return {key:'van',label:localNames(w)[1]??'Фургон',world:{x:van.x,y:van.y},target:1,source:'vehicle'}
  return
 }
 const site=overview.siteFootprints?.findIndex((i,n)=>n!==1&&i===feature.index)??-1,target=site>=0&&site<w.sites.length?site:undefined
 const code=overview.purposes?.[feature.index],purpose=mapPurposeLabel(code)
 const label=target!==undefined&&code&&code!=='unknown'&&!code.includes('?')&&!code.startsWith('~')?(localNames(w)[target]??purpose):purpose
 return {key:'overview/'+feature.index,label,shape:feature.shape,world:q,target,source:'overview'}
}
export function gameMap(c:Context,w:World,scene:Scene,player:string,goal:number){
 const W=c.canvas.width,H=c.canvas.height,p=w.players[player]
 const {map}=scene,dirs=mapView.directions
 if(dirs)goal=dirs.target
 const {left,right,top,bottom,usable,height,k,X,Y}=mapProjection(W,H,p,map.header.terrain==='training')
 c.save()
 c.fillStyle='#17291f';c.fillRect(0,0,W,H)
 c.fillStyle='#324b37';c.fillRect(left,top,usable,height)
 c.strokeStyle='#ac9669';c.lineWidth=1;c.strokeRect(left,top,usable,height)
 c.beginPath();c.rect(left,top,usable,height);c.clip()
 c.save();c.translate(X(0),Y(2048));c.scale(k,k);sheet(c,map.overview);c.restore()
 c.lineWidth=2;c.strokeStyle='#cfae7077';c.strokeRect(X(0),Y(2048),k*2048,k*2048)
 if(w.insights?.streets?.length){
  c.strokeStyle='#7ed6bc';c.lineWidth=4;c.lineCap='round'
  c.beginPath()
  for(const r of map.roads)if(w.insights.streets.includes(r.way)){
   c.moveTo(X(r.a.x),Y(r.a.y));c.lineTo(X(r.b.x),Y(r.b.y))
  }
  c.stroke()
 }
 // The route joins surveyed street approaches, not a straight line through a building.
 if(dirs?.path){
  c.beginPath()
  for(const v of dirs.path.points)c.lineTo(X(v.x),Y(v.y))
  c.strokeStyle='#132827';c.lineWidth=6;c.lineJoin='round';c.stroke()
  c.strokeStyle=dirs.mode==='car'?'#ffcd82':'#89f5dc';c.lineWidth=3;c.stroke()
 }else if(!dirs&&goal>=0&&goal!==1){
  const paths=map.routes.filter(path=>path.length&&w.sites[goal]?.outside&&
   (distance(path[0],w.sites[goal].outside!)<1||distance(path.at(-1)!,w.sites[goal].outside!)<1))
  const nearest=(path:XY[])=>Math.min(...path.map(q=>distance(q,p)))
  const best=paths.sort((a,b)=>nearest(a)-nearest(b))[0]
  if(best){
   c.beginPath()
   for(const v of best)c.lineTo(X(v.x),Y(v.y))
   c.setLineDash([6,6]);c.strokeStyle='#ffc674';c.lineWidth=2.5;c.stroke();c.setLineDash([])
  }
 }
 if(mapView.hover?.shape){
  outlinePath(c,mapView.hover.shape,(x,y)=>[X(x),Y(y)])
  c.fillStyle='#f0c77b25';c.fill('evenodd');c.strokeStyle='#ffcf80';c.lineWidth=2;c.stroke()
 }
 // No numbered pins or floating POI titles. Actual optional route endpoint
 // and actual moving van/players are the only small positional marks.
 if(goal>=0&&w.sites[goal]&&goal!==1){const s=w.sites[goal];c.beginPath();c.arc(X(s.x),Y(s.y),4,0,Math.PI*2);c.strokeStyle='#ffcf80';c.lineWidth=2;c.stroke()}
 const van=w.sites[1]
 if(van){const x=X(van.x),y=Y(van.y);c.fillStyle=mapView.hover?.source==='vehicle'?'#ffcd82':'#d7c6a0';c.strokeStyle='#263a2e';c.lineWidth=1.5;c.fillRect(x-4,y-3,8,6);c.strokeRect(x-4,y-3,8,6)}
 for(const [id,q] of Object.entries(w.players))if(q.online){
  c.beginPath();c.arc(X(q.x),Y(q.y),id===player?6:5,0,Math.PI*2)
  c.fillStyle=id===player?'#ffb34e':'#55e4d1';c.strokeStyle='#142326';c.lineWidth=2;c.fill();c.stroke()
 }
 c.restore();c.save()
 // Native paper frame/navigation, not a separate list of buildings.
 c.fillStyle='#e4c78f';c.textAlign='left';c.font='600 13px monospace'
 c.fillText('СЕВЕР ↑',left+10,top+19)
 const ruler=Math.min(120,usable*.25),metres=Math.round(ruler/k)
 c.fillStyle='#17291fe8';c.fillRect(left+4,bottom-45,ruler+30,41)
 c.fillStyle='#ddc89c';c.fillRect(left+12,bottom-13,ruler,2)
 c.fillRect(left+12,bottom-17,2,10);c.fillRect(left+12+ruler,bottom-17,2,10)
 c.fillText(metres+' м',left+12,bottom-25)
 c.fillText('×'+mapView.zoom.toFixed(1),right-42,bottom-10)
 c.restore()
}
