import {VectorTile,classifyRings} from '@mapbox/vector-tile'
import Pbf from 'pbf'
import clip,{type Pair,type Polygon} from 'polygon-clipping'

type Props=Record<string,string|number|boolean>
type Tags=Record<string,string>
type Tile={x:number,y:number,bytes:Uint8Array}
const size=4096,world=size*2**14
const roads=new Set(['motorway','trunk','primary','secondary','tertiary','residential','service','unclassified','living_street','track','road','busway','footway','pedestrian','steps','path','cycleway','bridleway'])
function road(p:Props):Tags|undefined{
 const c=String(p.class),sub=String(p.subclass)
 const kind=roads.has(sub)?sub:c==='minor'?'residential':c
 if(!roads.has(kind))return
 const t:Tags={highway:kind}
 if(p.brunnel==='bridge'||p.brunnel==='tunnel')t[p.brunnel]='yes'
 if(p.oneway===1||p.oneway===-1)t.oneway=String(p.oneway)
 if(typeof p.layer==='number')t.layer=String(p.layer)
 if(p.access==='no'||p.access==='private')t.access='no'
 return t
}
function area(layer:string,p:Props):Tags|undefined{
 const kind=String(p.class)
 if(layer==='building'){
  const t:Tags={building:'yes'}
  // Render heights are estimates, not surveyed floor counts.
  if(Number(p.render_height)>0)t.height=String(p.render_height)
  if(Number(p.render_min_height)>0)t.min_height=String(p.render_min_height)
  return t
 }
 if(layer==='water')return {natural:'water'}
 if(layer==='park'||kind==='park'||kind==='garden')return {leisure:'park'}
 if(kind==='wood'||kind==='forest')return {natural:'wood'}
 if(['grass','grassland','meadow','farmland','orchard','residential','industrial','commercial','retail','farmyard','cemetery'].includes(kind))return {landuse:kind==='grassland'?'grass':kind}
 if(kind==='parking')return {amenity:'parking'}
 if(kind==='scrub')return {natural:'scrub'}
}

// Remove buffered overlap. Shared border points snap to the same global node.
function segment(a:Pair,b:Pair,x:number,y:number):Pair[]|undefined{
 let lo=0,hi=1
 for(const axis of [0,1]){
  const start=a[axis],d=b[axis]-start,min=axis?y:x
  if(!d){if(start<min||start>min+size)return;continue}
  const u=(min-start)/d,v=(min+size-start)/d
  lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v))
  if(hi<=lo)return
 }
 return [lo,hi].map(t=>[Math.round(a[0]+t*(b[0]-a[0])),Math.round(a[1]+t*(b[1]-a[1]))])
}

/** IDs describe snapshot topology only. They are not original OSM IDs. */
export function vectorSnapshot(tiles:Tile[],date:string,bounds?:number[][]):Buffer{
 // Drop complete features outside the district before allocating IDs.
 // Retain full geometry of crossing features for the metric extractor.
 const boxes=bounds?.map(([s,w,n,e])=>{
  const y=(lat:number)=>world*(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2
  return [(w+180)*world/360,y(n),(e+180)*world/360,y(s)]
 })
 const elements:object[]=[],nodes=new Map<string,number>(),edges=new Set<string>()
 let id=0,vertices=0
 function put(type:string,data:object){
  if(id>=250000)throw Error('Слишком много объектов на векторной карте')
  elements.push({type,id:++id,...data})
  return id
 }
 function node([x,y]:Pair){
  const key=x+','+y,old=nodes.get(key)
  if(old)return old
  const lon=x/world*360-180,lat=Math.atan(Math.sinh(Math.PI*(1-2*y/world)))*180/Math.PI
  const i=put('node',{lat,lon});nodes.set(key,i);return i
 }
 function polygon(poly:Polygon,tags:Tags){
  const rings=poly.map(r=>r.map(node))
  if(rings.length===1){put('way',{nodes:rings[0],tags});return}
  const members=rings.map((refs,i)=>({type:'way',ref:put('way',{nodes:refs}),role:i?'inner':'outer'}))
  put('relation',{tags:{type:'multipolygon',...tags},members})
 }
 const seams=new Map<string,{tags:Tags,parts:Polygon[]}>()
 for(const tile of [...tiles].sort((a,b)=>a.y-b.y||a.x-b.x)){
  const layers=new VectorTile(new Pbf(tile.bytes)).layers
  const x=tile.x*size,y=tile.y*size
  const box:Polygon=[[[x,y],[x+size,y],[x+size,y+size],[x,y+size],[x,y]]]
  for(const name of ['building','transportation','water','landcover','landuse','park']){
   const layer=layers[name];if(!layer)continue
   for(let i=0;i<layer.length;i++){
    const f=layer.feature(i),line=name==='transportation'
    if(f.type!==(line?2:3))continue
    const tags=line?road(f.properties):area(name,f.properties)
    if(!tags)continue
    if(boxes){
     const [a,b,c,d]=f.bbox(),scale=size/f.extent
     if(!boxes.some(([l,t,r,u])=>x+c*scale>=l&&x+a*scale<=r&&y+d*scale>=t&&y+b*scale<=u))continue
    }
    const point=(p:{x:number,y:number}):Pair=>{
     if(++vertices>1500000||!f.extent)throw Error('Превышен размер геометрии района')
     return [x+Math.round(p.x*size/f.extent),y+Math.round(p.y*size/f.extent)]
    }
    if(line){
     for(const path of f.loadGeometry()){
      const points=path.map(point)
      for(let j=1;j<points.length;j++){
       const s=segment(points[j-1],points[j],x,y);if(!s)continue
       const a=node(s[0]),b=node(s[1]);if(a===b)continue
       const k=Math.min(a,b)+'/'+Math.max(a,b)+'/'+(tags.layer??'')+'/'+(f.properties.brunnel??'')
       if(edges.has(k))continue
       edges.add(k);put('way',{nodes:[a,b],tags})
      }
     }
     continue
    }
    for(const shape of classifyRings(f.loadGeometry())){
     const poly=shape.map(r=>r.map(point))
     if(poly[0].length<4)continue
     if(poly[0].every(([u,v])=>u>x&&u<x+size&&v>y&&v<y+size)){polygon(poly,tags);continue}
     const parts=clip.intersection(poly,box)
     if(!parts.length)continue
     // Clipped neighbours can differ by a sub-pixel due to their buffers.
     for(const part of parts)for(const ring of part)for(const p of ring){
      p[0]=Math.round(p[0]);p[1]=Math.round(p[1])
     }
     const k=name+'/'+(f.id??'')+'/'+JSON.stringify(tags)
     let group=seams.get(k)
     if(!group)seams.set(k,group={tags,parts:[]})
     group.parts.push(...parts)
    }
   }
  }
 }
 for(const {parts,tags} of seams.values()){
  const shapes=parts.length===1?parts:clip.union(parts[0],...parts.slice(1))
  for(const shape of shapes)polygon(shape,tags)
 }
 if(!elements.length)throw Error('В выбранном районе нет векторных данных')
 return Buffer.from(JSON.stringify({generator:'OpenFreeMap',osm3s:{timestamp_osm_base:date,copyright:'© OpenMapTiles · © OpenStreetMap contributors · ODbL 1.0'},elements}))
}
