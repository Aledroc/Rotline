import clip from 'polygon-clipping'
import {around,byId,cm,contains,distance,stream,SpatialIndex,worldBounds,type XY} from './spatial.ts'
import {inShape,edges,covers,rect,orientedBox,axis,offset,shapeBounds,segmentDistance2,xy,type Shape} from './shape.ts'
import {roadBox,occupiesRoad} from './roads.ts'
import {type Feature} from './solids.ts'
import type {Layer,Mask} from './osm.ts'

/** Only area masks are cut at package boundaries. A building spanning a seam stays intact. */
export function cropMasks(masks:Mask[],bounds=worldBounds){
 const result:Mask[]=[]
 const region=rect((bounds.left+bounds.right)/2,(bounds.bottom+bounds.top)/2,
  bounds.right-bounds.left,bounds.top-bounds.bottom)
 for(const m of masks){
  if(m.kind==='coast'){result.push(m);continue}
  const b=m.bounds
  if(b.left>=bounds.left&&b.bottom>=bounds.bottom&&b.right<=bounds.right&&b.top<=bounds.top){result.push(m);continue}
  for(const [i,p] of clip.intersection(m.shape,region).entries()){
   const shape:Shape=p.map(r=>r.slice(0,-1).map(([x,y])=>[cm(x),cm(y)]))
   if(shape[0].length>=3)result.push({...m,id:m.id+'/'+i,shape,bounds:shapeBounds(shape)})
  }
 }
 return result
}
function tooNear(a:Shape,b:Shape,d:number){
 if(inShape(xy(a[0][0]),b)||inShape(xy(b[0][0]),a))return true
 const segments=edges(b)
 return edges(a).some(e=>segments.some(f=>segmentDistance2(e.a,e.b,f.a,f.b)<d*d))
}
const families=['house','detached','apartments','terrace','supermarket','convenience','pharmacy',
 'clinic','fire_station','car_repair','fuel','warehouse','industrial','school','library','hotel','restaurant',
 'office','station','farm','barn','place_of_worship','sports_centre','hardware','post_office','unknown']

export type Parcel={id:string,centre:XY,direction:XY,width:number,depth:number,kind?:string,zone?:Shape}
/** Accept the first candidate that respects every reservation. Decoration never consumes this stream. */
export function fillParcels(layer:Layer,parcels:Parcel[],seed:string,log?:{id:string,attempt:number,cause:string}[]){
 const existing=layer.features.flatMap(f=>f.polygons.map(shape=>({shape,bounds:shapeBounds(shape)})))
 const solids=new SpatialIndex(existing,32)
 const barriers=new SpatialIndex(layer.masks.filter(m=>m.kind!=='buildingZone'),64)
 const roads=new SpatialIndex(layer.roads.filter(r=>!r.bridge&&!r.tunnel).map(r=>({...r,bounds:roadBox(r)})),32)
 const accepted:Feature[]=[]
 for(const parcel of [...parcels].sort(byId)){
  const {id,centre,direction,kind}=parcel
  const p=around(centre,Math.max(parcel.width,parcel.depth)+4)
  const near=solids.query(p),street=roads.query(p),water=barriers.query(p)
  for(let attempt=0;attempt<12;attempt++){
   const rand=stream(seed,'footprint',id,attempt)
   const scale=1-attempt*.034
   const x=(attempt?rand()-.5:0)*parcel.width*.3,y=(attempt?rand()-.5:0)*parcel.depth*.3
   const dir=attempt%4===3?{x:-direction.y,y:direction.x}:direction
   const poly=orientedBox({x:centre.x+x,y:centre.y+y},dir,
    parcel.width*scale*.5,parcel.depth*scale*.5)
   for(const ring of poly)for(const v of ring){v[0]=cm(v[0]);v[1]=cm(v[1])}
   const bounds=shapeBounds(poly)
   let cause=''
   if(poly[0].some(p=>!contains(worldBounds,xy(p),3)))cause='Граница'
   else if(parcel.zone&&!covers(parcel.zone,poly))cause='Участок'
   else if(street.some(r=>occupiesRoad(poly,r,r.vehicle?2:1)))cause='Проезд'
   else if(near.some(o=>tooNear(poly,o.shape,1.5)))cause='Корпус'
   else if(water.some(o=>tooNear(poly,o.shape,1.5)))cause='Резерв территории'
   else if(layer.entrances.some(e=>inShape(e,poly)||edges(poly).some(w=>segmentDistance2(w.a,w.b,e,e)<4)))cause='Вход'
   log?.push({id,attempt,cause})
   if(cause)continue
   const usage=kind??families[Math.floor(stream(seed,'function',id)()*families.length)]
   const end=usage==='apartments'||usage==='hospital'||usage==='police'?2:1
   const shape:Shape=poly
   // A through courtyard can only be drawn where the remaining wings have enough depth.
   if(parcel.width>=25&&parcel.depth>=19&&attempt===0&&stream(seed,'courtyard',id)()<.48){
    const inner=orientedBox(centre,dir,parcel.width*.18,parcel.depth*.15)[0]
    shape.push(inner.map(([x,y])=>[cm(x),cm(y)]))
   }
   accepted.push({id,kind:usage,level:0,end,priority:0,polygons:[shape]})
   solids.add({shape,bounds})
   break
  }
 }
 return accepted
}

/** In a mapped region, gaps may only be filled on a suitable land-use polygon. */
export function mappedParcels(layer:Layer,seed:string){
 const zones=new SpatialIndex(layer.masks.filter(m=>m.kind==='buildingZone'),64)
 const proposals:Parcel[]=[]
 const seen=new Set<string>()
 for(const r of [...layer.roads].sort(byId)){
  if(!r.vehicle||r.bridge||r.tunnel||distance(r.a,r.b)<10)continue
  const direction=axis(r.a,r.b)
  for(const d of [1,-1]){
   const centre=offset(r.a,{x:-direction.y,y:direction.x},d*(r.width/2+12))
   const zone=zones.query(around(centre,.01)).find(m=>inShape(centre,m.shape))
   const id='game/infill/'+Math.floor(centre.x/28)+'/'+Math.floor(centre.y/28)
   if(!zone||seen.has(id))continue
   seen.add(id)
   const kind=zone.usage==='industrial'?'warehouse':zone.usage==='farmyard'?'barn':
    zone.usage==='residential'?'house':'shop'
   proposals.push({id,kind,centre,direction,width:13+stream(seed,'width',id)()*7,depth:11,zone:zone.shape})
  }
 }
 return proposals
}

/** A labeled provisional area. Never use these streets to represent an OSM extract. */
export function syntheticLayer(seed:string,terrain:string){
 const layer:Layer={features:[],roads:[],masks:[],pois:[],entrances:[],diagnostics:[]}
 const remote=['forest','polar','island'].includes(terrain)
 const streetCount=remote?0:terrain==='rural'?4:9
 const grid:number[]=Array.from({length:streetCount},(_,i)=>Math.round(1024+(i-Math.floor(streetCount/2))*116+
  (stream(seed,'street',String(i))()-.5)*35))
 function road(x:number,y:number,u:number,v:number,way:string){
  const node=(x:number,y:number)=>({x,y,node:'game/node/'+x+'/'+y})
  layer.roads.push({id:way+'/'+x+'/'+y,way,a:node(x,y),b:node(u,v),width:7,level:0,kind:'residential',
   surface:'asphalt',bridge:false,tunnel:false,link:false,oneway:0,foot:true,vehicle:true,clearance:50})
 }
 for(const i of grid){
  const pts=[200,...grid,1848]
  for(let j=1;j<pts.length;j++){
   road(i,pts[j-1],i,pts[j],'game/vertical/'+i)
   road(pts[j-1],i,pts[j],i,'game/horizontal/'+i)
  }
 }
 const parcels:Parcel[]=[]
 const keyTypes=['laundry','car_repair','police','hospital']
 const core=remote?[[975,962],[1056,961],[970,1064],[1084,1064]]:
  [[-31,-31],[32,-31],[-31,31],[38,31]].map(([x,y])=>[grid[Math.floor(grid.length/2)]+x,grid[Math.floor(grid.length/2)]+y])
 for(const [i,[x,y]] of core.entries()){
  const kind=keyTypes[i]
  parcels.push({id:'game/0/'+kind,kind,centre:{x,y},direction:{x:1,y:0},
   width:remote?12:i===3?36:20,depth:remote?9:i===3?18:15})
 }
 if(!remote)for(let i=1;i<grid.length;i++)for(let j=1;j<grid.length;j++){
  const left=grid[i-1],bottom=grid[j-1],width=grid[i]-left,depth=grid[j]-bottom
  for(let u=0;u<3;u++)for(let v=0;v<3;v++){
   const id=['game/parcel',i,j,u,v].join('/')
   const random=stream(seed,'parcel',id)
   if((u===1&&v===1)||random()<(terrain==='rural'?.45:.22))continue
   const centre={x:left+width*(u+.55)/3.1,y:bottom+depth*(v+.55)/3.1}
   parcels.push({id,centre,direction:{x:1,y:0},width:16+random()*11,depth:11+random()*10})
  }
 }
 layer.features=fillParcels(layer,parcels,seed)
 if(remote){
  const shape=rect(1024,1024,2048,2048)
  if(terrain==='island'){
   const shore:Shape=[[[900,1008],[919,972],[982,946],[1046,949],[1070,952],[1110,977],
    [1148,1051],[1126,1110],[1012,1160],[942,1129],[895,1056]]]
   const sea:Shape=[shape[0],shore[0].slice().reverse()]
   layer.masks.push({id:'game/sea',kind:'water',usage:'sea',shape:sea,bounds:shapeBounds(sea)})
   layer.masks.push({id:'game/shore',kind:'forest',usage:terrain,shape:shore,bounds:shapeBounds(shore)})
  }else if(terrain==='forest'){
   layer.masks.push({id:'game/land',kind:'forest',usage:terrain,shape,bounds:shapeBounds(shape)})
   const bank:[number,number][]=Array.from({length:33},(_,i)=>[Math.round(932+8*Math.sin(i/2)),i*64])
   const river:Shape=[[...bank,...bank.slice().reverse().map(([x,y]):[number,number]=>[x-12,y])]]
   layer.masks.push({id:'game/river',kind:'water',usage:'river',shape:river,bounds:shapeBounds(river)})
  }
 }
 return layer
}
