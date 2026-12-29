import type {Layer} from './osm.ts'
import type {RoadPoint} from './roads.ts'
import type {Scene} from './scene.ts'
import {rect,shapeBounds} from './shape.ts'
import data from '../data.json' with {type:'json'}

/** Chapter 01. The training court has no geographical coordinates. */
export function trainingLayer():Layer{
 const layer:Layer={features:[],roads:[],masks:[],pois:[],entrances:[],diagnostics:[]}
 const building=(id:string,kind:string,x:number,y:number,w:number,h:number,floors:number,doors:number[][]=[])=>{
  layer.features.push({id:'game/'+id,kind,polygons:[rect(x,y,w,h)],priority:0,level:0,end:floors})
  doors.forEach(([x,y],i)=>layer.entrances.push({id:id+'/'+i,x,y,level:0,access:i?'service':'main'}))
 }
 building('0/laundry','laundry',900,920,18,14,1,[[900,913],[909,920]])
 building('0/car_repair','car_repair',966,945,20,14,1,[[966,938],[956,945]])
 building('0/police','police',1010,966,26,18,2,[[997,966],[1010,975]])
 building('0/hospital','hospital',1090,996,36,18,2,[[1072,996],[1108,996]])
 for(let i=0;i<4;i++)building('row/'+i,'terrace',873+i*9,946,9,12,1,[[873+i*9,940]])
 building('neighbours','apartments',885,895,24,16,3,[[885,903]])
 building('near-shop','convenience',937,920,14,12,1,[[937,914]])
 building('small-clinic','clinic',948,980,22,17,1,[[959,980]])
 building('pharmacy','pharmacy',1033,1014,16,12,1,[[1041,1014]])
 building('store','warehouse',1091,949,30,18,1,[[1091,958]])
 building('closed','abandoned',958,897,16,14,1)
 building('school','school',985,1016,30,18,2,[[985,1007]])
 building('fuel','fuel',1034,921,12,12,1,[[1040,921]])
 const point=(x:number,y:number):RoadPoint=>({x,y,node:'n'+x+'-'+y})
 function street(line:number[][],width=6){
  const way='game/road/'+layer.roads.length
  for(let i=1;i<line.length;i++){
   const [x,y]=line[i-1],[u,v]=line[i]
   layer.roads.push({id:way+'/'+i,way,a:point(x,y),b:point(u,v),width,kind:'residential',foot:true,
    vehicle:true,level:0,bridge:false,tunnel:false,link:false,oneway:0,clearance:99,surface:'asphalt'})
  }
 }
 const xs=[850,919,986,1052,1118,1150]
 const ys=[906,932,984,1033]
 for(const y of ys)street(xs.map(x=>[x,y]))
 for(const x of xs.slice(1,-1))street([880,...ys,1060].map(y=>[x,y]))
 const park=rect(929,1009,74,31)
 layer.masks.push({id:'game/green',kind:'park',shape:park,usage:'park',bounds:shapeBounds(park)})
 return layer
}

/** Preserve the authored points in the source data. Furniture is adjacent to a standing point. */
export function trainingSites(scene:Scene){
 const m=scene.map
 for(const [i,s] of data.sites.entries()){
  const pos={x:s.xM,y:s.yM}
  const place=m.places[i]
  Object.assign(place,pos)
  if(place.plan)scene.plans.get(place.plan)!.access=pos
 }
 m.cot={x:903,y:923}
 m.case={x:1103,y:1002}
 m.service={x:1102,y:991}
}
