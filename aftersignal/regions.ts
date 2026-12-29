import data from './regions.json' with {type:'json'}
export type Region=(typeof data.regions)['47.141,9.521']
export const regions:Record<string,Region>=Object.fromEntries(Object.entries(data.regions).map(([k,v])=>['osm-'+k,v]))
export const revision=data.digest.slice(0,12)
type Road=Region['roads'][number]
export function hitsRoad(x:number,y:number,r:Road){
 const a=8+r.width/2,b=7+r.width/2
 const dx=r.u-r.x,dy=r.v-r.y
 // Separating axes of the expanded box and segment
 return Math.max(r.x,r.u)>=x-a&&Math.min(r.x,r.u)<=x+a&&
 Math.max(r.y,r.v)>=y-b&&Math.min(r.y,r.v)<=y+b&&
 Math.abs((x-r.x)*dy-(y-r.y)*dx)<=a*Math.abs(dy)+b*Math.abs(dx)
}
export function layout(region:Region){
 const lots:Region['buildings']=[]
 for(const s of [...region.buildings].sort((a,b)=>a.id-b.id)){
 if(region.roads.some(r=>hitsRoad(s.x,s.y,r)))continue
 if(lots.some(t=>Math.abs(t.x-s.x)<20&&Math.abs(t.y-s.y)<18))continue
 lots.push(s)
 }
 if(lots.length<4)throw Error('Недостаточно свободных участков')
 lots.sort((a,b)=>a.x-b.x||a.y-b.y)
 const home=lots.shift()!,clinic=lots.pop()!
 const garage=lots.shift()!,police=lots.pop()!
 const van=region.roads.flatMap(r=>[{x:r.x,y:r.y},{x:r.u,y:r.v}])
 .filter(p=>p.x>865&&p.x<1125&&p.y>885&&p.y<1035)
 .sort((a,b)=>Math.hypot(a.x-home.x,a.y-home.y+8)-Math.hypot(b.x-home.x,b.y-home.y+8)||a.x-b.x||a.y-b.y)[0]
 if(!van)throw Error('Нет дороги для фургона')
 return [home,{...van,id:0},garage,police,clinic,...lots]
}
const tiles=new Map<string,Map<number,number>>()
export function roadDistance(key:string,x:number,y:number){
 let map=tiles.get(key)
 if(!map){
 map=new Map()
 for(const r of regions[key].roads){
 const dx=r.u-r.x,dy=r.v-r.y
 for(let i=Math.max(700,Math.floor(Math.min(r.x,r.u)-8));i<=Math.min(1290,Math.max(r.x,r.u)+8);i++)
 for(let j=Math.max(720,Math.floor(Math.min(r.y,r.v)-8));j<=Math.min(1200,Math.max(r.y,r.v)+8);j++){
 const t=Math.max(0,Math.min(1,((i-r.x)*dx+(j-r.y)*dy)/(dx*dx+dy*dy||1)))
 const distance=Math.hypot(i-r.x-t*dx,j-r.y-t*dy)-r.width/2+4.5
 const id=i*2048+j
 if(distance<8&&distance<(map.get(id)??8))map.set(id,distance)
 }
 }
 tiles.set(key,map)
 }
 return map.get(x*2048+y)??8
}
