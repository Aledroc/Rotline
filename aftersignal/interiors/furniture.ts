import {distance,stream,touches,type Bounds,type XY} from '../worldgen/spatial.ts'
import {offset} from '../worldgen/shape.ts'
import {box,boxInside,centre,depth,directions,enclosed,grid,inBox,local,mid,rectangle,shelf,width,world} from './geometry.ts'
import {equipment,modules,palette,recipes,type FixtureKind,type RoomKind} from './presets.ts'
import {reserved} from './design.ts'
import {openProgram} from './open-program.ts'
import type {Binding,Design,Fixture,Interior,Zone} from './model.ts'

function free(f:Interior,b:Bounds,approach:Bounds,wallPadding=.05){
 if(!enclosed(f.outline,b,.105)||!enclosed(f.outline,approach,.105))return false
 for(const wall of f.walls){
  if(touches(wall.bounds,b,wallPadding)||touches(wall.bounds,approach,.051))return false
  if(wall.kind==='door'||wall.kind==='arch'){
   const r=wall.kind==='door'?distance(wall.a,wall.b):.55
   const door=wall.bounds
   const swing=box(door.left-.03,door.bottom-r,door.right+.03,door.top+r)
   if(touches(swing,b))return false
  }
 }
 for(const v of f.fixtures){
  if(touches(b,v.bounds,.035)||touches(b,v.approach,.005)||touches(approach,v.bounds,.01))return false
 }
 for(const goal of f.goals)if(inBox(goal.local,b,goal.cart?-.53:-.4))return false
 return true
}
const patientNotes=[
 'После обхода пациентку перевели в соседний корпус.', 'К выписке успел приехать брат.',
 'За пациентом прислали машину из приюта.', 'До темноты обещали вывезти всех, кто может идти.',
 'Пациент уступил место раненому и ушёл пешком.', 'Ночью вызвали бригаду для перевозки.',
 'Вчера отсюда звонили на радиопост.', 'Пациентка ушла искать родных на вокзале.',
 'Утром пациент помог раздать завтрак.', 'К ночной смене место освободили для эвакуации.',
 'За ширмой устроили временную перевязочную.'
]
const belongings=[
 'На спинке сушится шарф.', 'Между страницами книги сохранился билет.', 'На рисунке у окна видна река.',
 'На тумбочке лежит конверт с адресом.', 'В изголовье лежат старые очки.', 'На полу остался синий тапок.',
 'К простыне приколота бирка прачечной.', 'В кружке засох мятный чай.', 'На наволочке вышито солнце.',
 'Под матрасом забыли открытку.', 'В блокноте обведено время следующего приёма.',
 'За ножкой кровати виден игрушечный заяц.', 'На стене остался след от фотографии.'
]
function patientStory(f:Interior,z:Zone){
 const number=f.fixtures.filter(o=>o.kind==='cot'&&o.room===z.id).length
 const room=f.zones.indexOf(z)
 // Up to 28 bays and three accessible beds per ward. Use distinct combinations across floors.
 const index=84*f.level+3*(room-1)+number
 const offset=Math.floor(stream(f.id.split('@')[0],'case-notes','order')()*patientNotes.length*belongings.length)
 const n=(index*37+offset)%(patientNotes.length*belongings.length)
 const note=patientNotes[n%patientNotes.length]+' '+belongings[Math.floor(n/patientNotes.length)]
 const record=String(1+index).padStart(3,'0')
 return 'Запись №'+record+' · палата '+room+' · место '+(number+1)+'. '+note
}
function place(f:Interior,z:Zone,kind:FixtureKind,b:Bounds,front:XY,slot:string,binding?:Binding){
 const {face,stand,approach}=shelf(b,front)
 if(!free(f,b,approach))return
 const id=binding==='main'?f.id:z.id+'/'+slot
 const point=(p:XY)=>world(f.frame,p,f.level)
 const v:Fixture={id,owner:f.id,room:z.id,kind,level:f.level,name:palette[kind].name,bounds:b,
  front,approach,face:point(face),stand:point(stand),centre:point(centre(b))}
 if(binding)v.binding=binding
 if(kind==='lockbox')v.key=f.id+'/lock/shift'
 if(kind==='pharmacy'&&f.program.small&&!binding)v.key=f.id+'/lock/pharmacy'
 if(kind==='medicine'&&z.kind==='sterile')v.role='sterile'
 if(kind==='trolley')v.role='sterile'
 if(kind==='maintenance'||kind==='parts')v.role='technical'
 if(kind==='duty')v.role='duty'
 if(kind==='locker')v.role='personal'
 if(kind==='cot'&&z.kind==='ward'){
  v.story=patientStory(f,z)
  v.role='patient'
 }
 f.fixtures.push(v)
 f.goals.push({id,local:stand,type:kind==='steps'?'landing':'furniture',cart:
  binding==='service'||binding==='case'||f.reference&&['trolley','cot','couch','pharmacy','maintenance'].includes(kind)})
 return v
}
const fixed:Record<string,FixtureKind>={
 laundry:'board',hospital:'maintenance',car_repair:'parts',garage:'parts',police:'duty',
 clinic:'medicine',pharmacy:'medicine',ward:'trolley',office:'desk',apartment:'nightstand',
 apartments:'nightstand',house:'pantry',supermarket:'shelf'
}
export function attachEquipment(d:Design,f:Interior){
 const hall=f.zones[0]
 for(const shaft of d.shafts){
  const v=place(f,hall,'steps',shaft.bounds,shaft.front,'shaft/'+shaft.id)
  if(!v)return 'Лестница'
  v.link=shaft.floors.slice()
 }
 const keys:Binding[]=['main','case','service','bed']
 for(const binding of keys){
  const p=d.points[binding]
  if(!p)continue
  const kind=binding==='bed'?'cot':binding==='service'?'maintenance':binding==='case'?'pharmacy':fixed[f.program.kind]??'basket'
  let done=false
  const types:FixtureKind[]=binding==='main'?[kind,'basket']:binding==='case'?[kind,'medicine']:[kind]
  for(const name of types){
   const spec=palette[name]
   const sides=d.reference?[directions[0],directions[2],directions[1],directions[3]]:
    [directions[0],directions[2],directions[3],directions[1]]
   for(let i=0;i<4;i++){
    const front=sides[(i+f.attempt)%4]
    const b=rectangle(offset(p,front,-spec.depth/2-(binding==='main'&&!d.reference?.88:.575)),front.x?spec.depth:spec.width,front.x?spec.width:spec.depth)
    if(reserved(d,b,-.005))continue
    const v=place(f,hall,name,b,front,'binding/'+binding,binding)
    if(!v)continue
    if(binding==='main'){f.primary=v.id;f.access=v.stand}
    done=true;break
   }
   if(done)break
  }
  if(!done){
   // A narrow ledge at a pre-existing exterior reservation may need a wall box.
   if(binding==='main'&&d.plan.area<20)continue
   return 'Привязка '+binding
  }
 }
}

function* anchors(bounds:Bounds,kind:FixtureKind,start:number,wall:boolean){
 const {width:w,depth:h}=palette[kind]
 for(let i=0;i<4;i++){
  const front=directions[(i+start)%4]
  const x=!!front.x
  const min=x?bounds.bottom:bounds.left,max=x?bounds.top:bounds.right
  const first=grid(min+w/2+.24),last=grid(max-w/2-.24)
  const length=Math.floor((last-first)*4)
  if(length<0)continue
  // Check corners, then the middle. Slide in quarter-metre increments along the same wall.
  const tests=[0,length,Math.round(length/2)]
  for(let j=1;j<length&&j<=160;j++)if(j!==tests[2])tests.push(j)
  const back=front.x>0?bounds.left:front.x<0?bounds.right:front.y>0?bounds.bottom:bounds.top
  const sign=front.x||front.y
  const side=grid(back+sign*(wall?.225:.25))+sign*h/2
  for(const j of tests){
   const v=first+j*.25
   const b=rectangle(x?{x:side,y:v}:{x:v,y:side},x?h:w,x?w:h)
   if(!boxInside(b,bounds,.08))continue
   yield {b,front}
  }
 }
}
function windowIn(d:Design,z:Zone){
 return d.plan.walls.some(e=>e.kind==='window'&&inBox(local(d.frame,mid(e)),z.bounds,-.31))
}
function decorate(d:Design,f:Interior,z:Zone,kind:FixtureKind,slot:string,start:number){
 const area=z.kind==='hall'&&f.openBounds?f.openBounds:z.bounds
 for(const {b,front} of anchors(area,kind,start,z.kind!=='hall')){
  if(reserved(d,b,.05)||z.kind==='hall'&&f.spine&&touches(b,f.spine,.01))continue
  const {approach}=shelf(b,front)
  if(!boxInside(approach,area,.06))continue
  if(z.kind==='hall'&&f.zones.some(q=>q!==z&&(touches(q.bounds,b,.06)||touches(q.bounds,approach,.06))))continue
  const v=place(f,z,kind,b,front,slot)
  if(v)return v
 }
 if(z.kind==='hall'){
  // For a concave perimeter, try along the axes of real facade fragments inside each wing.
  const spec=palette[kind]
  for(const wall of d.plan.walls){
   if(wall.kind!=='wall'||wall.shared)continue
   const edge=local(f.frame,mid(wall))
   for(const front of directions){
    const c=offset(edge,front,.25+spec.depth/2)
    const b=rectangle({x:grid(c.x),y:grid(c.y)},front.x?spec.depth:spec.width,front.x?spec.width:spec.depth)
    if(reserved(d,b,.05)||z.kind==='hall'&&f.spine&&touches(b,f.spine,.01))continue
    const {approach}=shelf(b,front)
    if(f.openBounds&&(!boxInside(b,area,.04)||!boxInside(approach,area,.04)))continue
    if(f.zones.some(q=>q!==z&&(touches(q.bounds,b,.06)||touches(q.bounds,approach,.06))))continue
    const v=place(f,z,kind,b,front,slot)
    if(v)return v
   }
  }
 }
}
const extras:Record<string,FixtureKind[]>={
 police:['bench','duty','radio','log'],hospital:['notice','trolley','board'],laundry:['fuse','cold','radio','light','light','dryer'],
 apartments:['hooks','files'],car_repair:['workbench','maintenance'],garage:['workbench'],office:['board'],
 supermarket:['till','basket'],restaurant:['table'],clinic:['bench','medicine'],hotel:['till','notice'],
 house:['board','chair'],school:['notice','bench']
}
/** With no free bay, co-locate a compatible information service at a real front desk.
 * Other uses remain in diagnostics, never inside a protected store or a dwelling. */
function shareCounter(f:Interior){
 if(!f.unplaced.length)return
 const lobbies=['office','shop','supermarket','convenience','hotel','station','post_office']
 if(!lobbies.includes(f.program.kind))return
 for(const use of f.program.uses){
  if(!f.unplaced.includes(use.ref)||!lobbies.includes(use.kind)||use.kind===f.program.kind)continue
  if(!['office','counter','ticket','mail'].includes(use.room))continue
  const fixture=f.fixtures.find(v=>!v.grants&&!v.key&&!v.binding&&['till','desk'].includes(v.kind)&&
   !f.walls.some(e=>e.room===v.room&&e.key)&&!f.zones.find(z=>z.id===v.room)?.shared)
  if(!fixture)continue
  const room=f.zones.find(z=>z.id===fixture.room)!
  const service=recipes[use.kind].entrance
  room.shared=[use.ref]
  room.label+=' / '+service
  fixture.name+=' · '+service
  fixture.story=recipes[use.kind].story
  f.unplaced.splice(f.unplaced.indexOf(use.ref),1)
 }
}
/** Real interior islands, not decorative rectangles. Existing place() adds
 * the physical furniture and accessible stand/goal; final trial validates the
 * way to each object and the exit. The entry reservation stays unoccupied. */
function openIsland(d:Design,f:Interior,hall:Zone,kind:FixtureKind,slot:string,start:number){
 const b=f.openBounds??hall.bounds,spec=palette[kind],candidates:XY[]=[]
 const distributed=hall.openKind==='wash'||hall.openKind==='groceries'
 for(const y of distributed?[.22,.42,.62,.82,.32,.72]:[.32,.48,.17,.64,.78])for(const x of distributed?[.18,.34,.66,.82,.5]:[.5,.24,.76,.37,.63])candidates.push({x:grid(b.left+width(b)*x),y:grid(b.bottom+depth(b)*y)})
 // Spread fixtures across the actual free hall instead of placing every island
 // at the first viable entrance-side anchor. Common axes form readable rows.
 const placed=f.fixtures.filter(v=>v.room===hall.id&&v.kind!=='steps').map(v=>centre(v.bounds))
 const score=(q:XY)=>placed.length?Math.min(...placed.map(v=>distance(v,q))):distance(centre(b),q)*-.1
 const ranked=candidates.map(q=>({q,score:distributed?score(q):0})).sort((a,b)=>b.score-a.score)
 for(const {q:c} of ranked)for(let i=0;i<4;i++){
  const front=directions[(i+start)%4],bounds=rectangle(c,front.x?spec.depth:spec.width,front.x?spec.width:spec.depth),{approach}=shelf(bounds,front)
  if(!boxInside(bounds,b,.3)||!boxInside(approach,b,.12)||reserved(d,bounds,.12)||f.zones.slice(1).some(z=>touches(z.bounds,bounds,.18)||touches(z.bounds,approach,.05)))continue
  const object=place(f,hall,kind,bounds,front,slot)
  if(object)return object
 }
}
function furnishOpen(d:Design,f:Interior,hall:Zone){
 const spec=openProgram(d.program),kind=hall.openKind
 if(!kind||!spec)return
 const area=d.plan.area-f.zones.slice(1).reduce((n,z)=>n+width(z.bounds)*depth(z.bounds),0)
 const kit=equipment(hall.id,kind,area,windowIn(d,hall),f.zones.slice(1).map(z=>z.kind as RoomKind),d.seed)
 // A large shop/warehouse can have actual freestanding shelves or pallets.
 // This is bounded per floor, not per metre and not a new draw/update loop.
 if(f.attempt<3&&area>80&&spec.style==='retail'&&kind==='groceries')kit.push(...Array.from({length:Math.min(10,Math.floor(area/26))},()=> 'shelf' as FixtureKind))
 if(f.attempt<3&&area>65&&kind==='office')kit.push('desk','chair')
 if(f.attempt<3&&area>80&&kind==='living')kit.push('couch','table','chair','chair','shelf')
 if(f.attempt<3&&area>100&&d.program.kind==='laundry'){
  kit.push(...Array.from({length:Math.min(8,Math.floor(area/48))},()=> 'dryer' as FixtureKind),'basket','table','bench','table','bench','basket')
 }
 if(d.program.kind==='laundry')for(const critical of ['fuse','cold','radio','light'] as FixtureKind[])if(!f.fixtures.some(v=>v.kind===critical)&&!kit.includes(critical))kit.unshift(critical)
 if(f.attempt<3&&area>105&&spec.style==='work'&&['warehouse','workshop'].includes(kind))kit.push(...Array.from({length:Math.min(6,Math.floor(area/55))},()=> 'pallet' as FixtureKind))
 let made=0
 for(const [i,object] of kit.entries()){
  if(f.attempt>=3&&made>=(f.attempt>=6?2:4))break
  if(f.fixtures.some(v=>v.binding&&v.room===hall.id&&v.kind===object)){made++;continue}
  const start=Math.floor(stream(d.seed,'open-fitting-v2',hall.id,i)()*4),slot='open/'+i
  const island=f.attempt<4&&area>26&&(kind==='living'&&object==='table'||kind==='groceries'&&object==='shelf'||spec.style==='work'&&object==='pallet'||kind==='dining'&&object==='table'||kind==='office'&&object==='desk'||kind==='wash'&&['dryer','table','bench','basket'].includes(object))
  const rowStart=kind==='groceries'&&object==='shelf'||kind==='wash'&&object==='dryer'?Math.floor(stream(d.seed,'open-row-v2/'+object,hall.id)()*4):start
  if((island&&openIsland(d,f,hall,object,slot,rowStart))||decorate(d,f,hall,object,slot,start))made++
 }
 if(!made&&!f.fixtures.some(v=>v.room===hall.id&&v.kind!=='steps')&&!decorate(d,f,hall,'basket','open/fallback',0))return 'Нет функции общего зала'
}
export function furnish(d:Design,f:Interior){
 const hall=f.zones[0],p=f.program
 const roomList=f.zones.slice(1)
 for(const z of roomList){
  const bounds=z.bounds,area=(width(bounds)-.2)*(depth(bounds)-.2)
  const neighbors=roomList.filter(t=>z!==t&&touches(t.bounds,z.bounds,.1)).map(t=>t.kind as RoomKind)
  const kind=z.kind as RoomKind
  const kit=equipment(z.id,kind,area,windowIn(d,z),neighbors,d.seed)
  if(z.open&&kind==='kitchen')kit.sort((a,b)=>Number(b==='table')-Number(a==='table'))
  let made=0
  for(const [i,name] of kit.entries()){
   if((name==='pharmacy'||name==='maintenance')&&f.fixtures.some(v=>v.room===z.id&&v.kind===name&&v.binding)){
    made++;continue
   }
   if(f.attempt>=3&&made>=(f.attempt>=6?1:3)&&name!=='cot')continue
   const start=Math.floor(stream(d.seed,'fitting',z.id,i)()*4)
   const obj=decorate(d,f,z,name,'slot/'+i,(start+f.attempt)%4)
   if(obj)made++
  }
  if(z.open&&kind==='kitchen'&&!f.fixtures.some(v=>v.room===z.id&&v.kind==='table'))return 'Нет места для кухонной столешницы'
  if(!made){
   const fallback=decorate(d,f,z,'basket','store',f.attempt%4)
   if(!fallback)return 'Нет функции комнаты '+z.kind
  }
 }
 if(hall.openKind){const failure=furnishOpen(d,f,hall);if(failure)return failure}
 // The entrance holds additional bindings in small branches and compact clinics.
 const wanted:FixtureKind[]=[]
 if(p.secure&&!f.fixtures.some(v=>v.kind==='lockbox'))wanted.push('lockbox')
 if(p.kind==='police'&&!p.secure&&!f.fixtures.some(v=>v.kind==='locker'))wanted.push('locker')
 if(p.kind==='hospital'&&!f.fixtures.some(v=>v.kind==='pharmacy'||v.binding==='case'))wanted.push('pharmacy')
 for(const v of wanted)if(!decorate(d,f,hall,v,'niche/'+v,0)&&p.secure&&v==='lockbox')return 'Нет места для защищённого шкафа'
 const count=roomList.length?Math.min(f.attempt<3?6:1,Math.floor(d.plan.area/36)):4
 const extra=hall.openKind?(p.kind==='laundry'?(extras[p.kind]??[]).filter(k=>!f.fixtures.some(v=>v.kind===k)):[]):(extras[p.kind]??['notice']).slice(0,count)
 if(!hall.openKind&&!roomList.length)for(const kind of p.rooms.slice(0,4)){
  const name=modules[kind].objects[0]
  if(!extra.includes(name)&&!f.fixtures.some(v=>v.kind===name))extra.unshift(name)
 }
 if(!hall.openKind&&!f.primary&&!d.reference&&!roomList.length&&!extra.length)extra.push('basket')
 for(const [i,v] of extra.entries()){
  if(f.attempt===8&&f.fixtures.length>=4)break
  decorate(d,f,hall,v,'extra/'+i,(i+f.attempt)%4)
 }
 if(hall.openKind&&p.kind==='laundry'&&(['fuse','cold','radio','light','dryer'] as FixtureKind[]).some(k=>!f.fixtures.some(v=>v.kind===k)))return 'Не помещается оборудование прачечной'
 if(!f.fixtures.some(v=>v.kind!=='steps'))return 'Нет места для функциональной ниши'
 const pickKey=(lock:string,candidates:FixtureKind[],blockedRoom?:string)=>{
  const choices=f.fixtures.filter(v=>v.room!==blockedRoom&&!v.grants&&!v.binding&&!v.key&&
   v.kind!=='steps'&&candidates.includes(v.kind)&&!f.walls.some(w=>w.room===v.room&&w.key))
  if(!choices.length)return
  const index=Math.floor(stream(d.seed,'key-place',lock)()*choices.length)
  choices[index].grants=lock
 }
 const shift=f.id+'/lock/shift',flat=f.id+'/lock/flat',pharmacy=f.id+'/lock/pharmacy'
 if(f.fixtures.some(v=>v.key===shift))pickKey(shift,['duty','hooks','files','desk','log'],f.zones.find(z=>z.kind==='vault')?.id)
 if(f.walls.some(v=>v.key===flat))pickKey(flat,['hooks','files','table','basket'])
 if(f.fixtures.some(v=>v.key===pharmacy))pickKey(pharmacy,['hooks','till','desk','log','notice','board'])
 shareCounter(f)
}
