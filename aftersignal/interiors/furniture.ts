import {between,distance,stream,touches,type Bounds,type XY} from '../worldgen/spatial.ts'
import {offset} from '../worldgen/shape.ts'
import {box,boxHit,boxInside,centre,corners,depth,directions,enclosed,grid,inBox,local,mid,rectangle,shelf,width,world} from './geometry.ts'
import {equipment,modules,palette,recipes,type FixtureKind,type RoomKind} from './presets.ts'
import {reserved} from './design.ts'
import {openProgram} from './open-program.ts'
import {connectedInteriorVersion,clinicalInterior,policeInterior,compactInteriorVersion,semanticInteriorVersion} from './model.ts'
import {pass,interiorPath} from './navigation.ts'
import {roomEquipmentV3,roomEquipmentV5} from './room-kits.ts'
import {zoneContains} from './facade-aprons.ts'
import type {Binding,Design,Fixture,Interior,Zone} from './model.ts'

function free(f:Interior,b:Bounds,approach:Bounds,wallPadding=.05){
 if(!enclosed(f.outline,b,.105)||!enclosed(f.outline,approach,.105))return false
 for(const wall of f.walls){
  if(touches(wall.bounds,b,wallPadding)||touches(wall.bounds,approach,.051))return false
  if(wall.kind==='door'||wall.kind==='arch'){
   const r=wall.kind==='door'?distance(wall.a,wall.b):.55
   const door=wall.bounds
   const swing=f.architecture&&depth(door)>width(door)?box(door.left-r,door.bottom-.03,door.right+r,door.top+.03):box(door.left-.03,door.bottom-r,door.right+.03,door.top+r)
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
 if(f.architecture&&(![...corners(b),...corners(approach)].every(p=>zoneContains(z,p))))return
 const hallRoutes=(z.kind==='hall'||z.open)?f.hallRoutes:undefined,routeRadius=f.program.vehicle?.50:.36
 let connection:XY|undefined
 if(hallRoutes?.length){
  if(hallRoutes.some(({a,b:end})=>boxHit(a,end,between(a,end),b,routeRadius)))return
  // Check that a new stand can actually reach the existing common-space
  // walk route, and reserve that connection against subsequent furniture.
  const options=f.architecture?[]:hallRoutes.flatMap(r=>[r.a,r.b]).sort((a,b)=>distance(a,stand)-distance(b,stand))
  connection=options.find(q=>pass(f,stand,q)&&!boxHit(stand,q,between(stand,q),b,.32))
  if(!connection&&!f.architecture)return
 }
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
 if(connection&&hallRoutes)hallRoutes.push({a:stand,b:connection})
 f.goals.push({id,local:stand,type:kind==='steps'?'landing':'furniture',cart:
  binding==='service'||binding==='case'||f.reference&&['trolley','cot','couch','pharmacy','maintenance'].includes(kind)})
 if(f.architecture){
  const points=f.fixtures.filter(o=>o.room===z.id).map(o=>local(f.frame,o.stand)),anchors=f.goals.filter(g=>(z.door&&g.id.startsWith(z.door+'/')||g.type==='entry'||g.type==='landing')&&zoneContains(z,g.local)).map(g=>g.local)
  for(const link of f.openLinks??[]){const q=link.a===z.id?link.localA:link.b===z.id?link.localB:undefined;if(q&&zoneContains(z,q))anchors.push(q)}
  // Check only the affected room from its REAL door/open shared seam. No
  // repeated all-building route to every candidate; final proof covers all.
  if(anchors.length&&points.some(q=>!anchors.slice().sort((a,b)=>distance(a,q)-distance(b,q)).slice(0,2).some(a=>pass(f,a,q)||interiorPath(f,world(f.frame,a,f.level),world(f.frame,q,f.level))))){f.fixtures.pop();f.goals.pop();return}
 }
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
/** V3: bounded meaningful groups inside the existing residual hall. Use the
 * same fixture/approach/goal commit as every other room. No new loot resources
 * or objects from visual decoration. A failed group rolls back as a unit. */
function fitNear(d:Design,f:Interior,hall:Zone,kind:FixtureKind,slot:string,at:XY,preferred:number,spread=2){
 const area=hall.openKind==='groceries'?hall.bounds:f.openBounds??hall.bounds,spec=palette[kind]
 const attempt=(c:XY)=>{
 for(let i=0;i<4;i++){
  const front=directions[(preferred+i)%4],bounds=rectangle(c,front.x?spec.depth:spec.width,front.x?spec.width:spec.depth),{approach}=shelf(bounds,front)
  if(!boxInside(bounds,area,.06)||!boxInside(approach,area,.06)||reserved(d,bounds,.06)||f.zones.slice(1).some(z=>touches(z.bounds,bounds,.08)||touches(z.bounds,approach,.05)))continue
  const object=place(f,hall,kind,bounds,front,slot);if(object)return object
 }
 }
 for(const radius of [0,.65,1.3,1.95].filter(r=>r<=spread))for(let side=0;side<(radius?8:1);side++){
  const theta=side*Math.PI/4,c={x:grid(at.x+Math.cos(theta)*radius),y:grid(at.y+Math.sin(theta)*radius)}
  const object=attempt(c);if(object)return object
 }
 // Imported concave retail shells may have no floor at a preferred inset.
 // Try a bounded grid of alternatives nearest to it, over real residual hall.
 if(hall.openKind==='groceries'||compactInteriorVersion(d.interiorVersion)&&hall.openKind==='living'){
  const candidates:XY[]=[];for(const y of [.18,.32,.46,.60,.74,.87])for(const x of [.18,.32,.46,.60,.74,.87])candidates.push({x:grid(area.left+width(area)*x),y:grid(area.bottom+depth(area)*y)})
  candidates.sort((a,b)=>distance(a,at)-distance(b,at));for(const c of candidates){const object=attempt(c);if(object)return object}
 }
}
function fitRow(d:Design,f:Interior,hall:Zone,kind:FixtureKind,count:number,slot:string,at:XY){
 const area=hall.openKind==='groceries'?hall.bounds:f.openBounds??hall.bounds,spec=palette[kind],step=spec.width+.36
 const centres=[at,{x:at.x+1.35,y:at.y},{x:at.x-1.35,y:at.y},{x:at.x,y:at.y+1.4},{x:at.x,y:at.y-1.4},centre(area)]
 for(const c of centres)for(const front of [directions[2],directions[3],directions[0],directions[1]]){
  const countBefore=f.fixtures.length,goalsBefore=f.goals.length,objects:Fixture[]=[]
  for(let j=0;j<count;j++){
   const t=(j-(count-1)/2)*step,m={x:grid(c.x+(front.y?t:0)),y:grid(c.y+(front.x?t:0))}
   const b=rectangle(m,front.x?spec.depth:spec.width,front.x?spec.width:spec.depth),{approach}=shelf(b,front)
   if(!boxInside(b,area,.12)||!boxInside(approach,area,.05)||reserved(d,b,.08)||f.zones.slice(1).some(z=>touches(z.bounds,b,.12)||touches(z.bounds,approach,.05)))break
   const object=place(f,hall,kind,b,front,slot+'/'+j);if(!object)break;objects.push(object)
  }
  if(objects.length===count)return objects
  f.fixtures.length=countBefore;f.goals.length=goalsBefore
 }
}
function furnishSemanticHall(d:Design,f:Interior,hall:Zone){
 const kind=hall.openKind!,b=kind==='groceries'?hall.bounds:f.openBounds??hall.bounds,roomArea=kind==='groceries'||compactInteriorVersion(d.interiorVersion)&&kind==='living'?d.plan.area-f.zones.slice(1).reduce((n,z)=>n+width(z.bounds)*depth(z.bounds),0):width(b)*depth(b)
 const random=stream(d.seed,'semantic-hall-v3',hall.id),flip=random()>.5,anchor=(x:number,y:number)=>({x:b.left+width(b)*(flip?1-x:x),y:b.bottom+depth(b)*y})
 let made=0,slot=0
 const has=(object:FixtureKind)=>f.fixtures.some(v=>v.room===hall.id&&v.binding&&v.kind===object)
 const one=(object:FixtureKind,at?:XY,preferred=0,semantic?:Fixture['semantic'])=>{
  if(has(object)){made++;return}
  const id='semantic/'+slot++,v=(at&&fitNear(d,f,hall,object,id,at,preferred))||decorate(d,f,hall,object,id,preferred)
  if(v){
   made++
   if(kind==='wash'&&['table','basket','pallet'].includes(object)){v.semantic='linen';v.name=object==='table'?'Стол для белья':object==='basket'?'Корзина для белья':'Запас белья'}
   if(kind==='groceries'&&object==='table'){v.semantic='display';v.name=d.program.kind==='hardware'?'Выкладка инструмента':'Торговая выкладка'}
   if(kind==='groceries'&&object==='pallet'){v.semantic='reserve';v.name='Товарный запас'}
   if(semantic){v.semantic=semantic;v.name=semantic==='produce-display'?'Витрина овощей и фруктов':semantic==='cold-display'?'Холодильная витрина':semantic==='service-counter'?'Прилавок обслуживания':v.name}
  }
  return v
 }
 const row=(object:FixtureKind,count:number,at:XY)=>{
  let objects=count>1?fitRow(d,f,hall,object,count,'semantic/row/'+slot++,at):undefined
  if(!objects&&count>2)objects=fitRow(d,f,hall,object,2,'semantic/row/'+slot++,at)
  if(!objects){const v=one(object,at,2);return v?[v]:undefined}
  made+=objects.length;return objects
 }
 const beside=(v:Fixture|undefined,x:number,y:number,backup:XY)=>v?{x:centre(v.bounds).x+x,y:centre(v.bounds).y+y}:backup
 const compact=f.attempt>=3||roomArea<25
 switch(kind){
 case 'wash': {
  // Laundry work grouped on one side: a short bank, sorting counter,
  // basin and baskets; the other side is reception/waiting. No room-wide
  // scattered array. The existing story/utility and tenant bindings stay.
  const machines=row('dryer',compact?1:roomArea>=75?3:2,anchor(.24,.56)),near=machines?.[0]
  const sorting=one('table',beside(near,2.0,1.5,anchor(.40,.58)),2)
  one('sink',beside(near,-1.45,1.5,anchor(.18,.65)),2);one('basket',beside(sorting,.9,0,anchor(.42,.65)),2)
  if(!compact){const bench=one('bench',anchor(.78,.25),0);one('till',anchor(.75,.45),0);one('roll',anchor(.76,.72),2);if(roomArea>75){one('table',anchor(.52,.73),2);one('pallet',anchor(.20,.77),2);one('notice',beside(bench,1.1,.3,anchor(.84,.33)),0)}}
  for(const critical of ['fuse','cold','radio','light'] as FixtureKind[])if(!f.fixtures.some(v=>v.kind===critical))one(critical,undefined,2)
  break
 }
 case 'groceries': {
  const hardware=d.program.kind==='hardware',stock=hardware?'parts':'shelf'
  const register=one('till',anchor(.23,.14),2)
  const first=row(stock,compact?1:2,anchor(.59,.37))
  if(!compact){
   if(roomArea>=75)row(stock,2,anchor(.38,.62))
   one(hardware?'workbench':'cold',anchor(.14,.78),0,hardware?undefined:'cold-display')
   one('basket',anchor(.28,.48),2)
   if(roomArea>58){
    one('table',anchor(.28,.43),2,hardware?undefined:'produce-display')
    one('pallet',anchor(.77,.76),0);one('notice',anchor(.23,.35),0)
   }
   // Large full-function shop: differentiated storage, fresh produce,
   // packaged display, refrigerated goods, a separate service counter.
   // A few purposeful islands, not more than four generic shelving units.
   if(roomArea>=125){
    one('table',anchor(.46,.77),0)
    one(hardware?'parts':'cold',anchor(.20,.83),0,hardware?undefined:'cold-display')
    one('till',anchor(.29,.74),2,'service-counter')
    one('chair',beside(register,0,1.05,anchor(.24,.22)),0)
    one('bench',anchor(.15,.26),0)
   }
   if(roomArea>=250){one('table',anchor(.58,.50),1);one('pack',anchor(.69,.86),0)}
  }
  break
 }
 case 'living': {
  if(compactInteriorVersion(d.interiorVersion)&&f.zones.some(z=>z.kind==='living')){
   one('bench',undefined,2);one('hooks',undefined,1);one('board',undefined,0)
   break
  }
  const sofa=one('couch',anchor(.43,.54),2),table=one('table',beside(sofa,.3,-1.65,anchor(.43,.40)),0)
  one('chair',beside(table,-1.1,0,anchor(.25,.42)),1)
  if(!compact){one('chair',beside(table,1.1,0,anchor(.65,.42)),3);one(flip?'shelf':'radio',anchor(.78,.70),2);one('board',undefined,2)}
  break
 }
 case 'counter':one('till',anchor(.3,.2),2);one('parts',anchor(.72,.58),0);if(!compact){one('cold',anchor(.8,.75),2);one('board',undefined,1)}break
 case 'garage':case 'workshop': {
  const work=one('workbench',anchor(.24,.64),2)
  one('parts',beside(work,1.6,0,anchor(.43,.64)),2)
  if(!compact){one('maintenance',beside(work,1.2,-1.6,anchor(.38,.4)),0);one('locker',anchor(.14,.28),1);one('light',undefined,2)}
  break
 }
 case 'warehouse':case 'barn': {
  row('pallet',compact?1:2,anchor(.35,.58));one('shelf',anchor(.74,.72),0);one('basket',anchor(.23,.25),2);if(!compact)one('log',undefined,0);break
 }
 case 'reception': {
  one('till',anchor(.28,.55),2);one('bench',anchor(.76,.35),0);one('notice',undefined,1);if(!compact)one('chair',anchor(.74,.58),0);break
 }
 case 'office': {
  const desk=one('desk',anchor(.34,.52),2);one('chair',beside(desk,0,-1.05,anchor(.34,.38)),0);one('files',anchor(.8,.67),1);if(!compact){one('desk',anchor(.72,.4),2);one('chair',anchor(.72,.2),0);one('board',undefined,1)}break
 }
 case 'dining': {
  const table=one('table',anchor(.45,.5),2);one('chair',beside(table,-1.15,0,anchor(.26,.5)),1);one('chair',beside(table,1.15,0,anchor(.66,.5)),3);if(!compact){one('bench',anchor(.76,.7),0);one('till',anchor(.2,.2),2)}break
 }
 default:for(const object of roomEquipmentV3(hall.id,kind,roomArea,windowIn(d,hall),[],d.seed).slice(0,compact?2:4))one(object,undefined,2)
 }
 if(!made&&!f.fixtures.some(v=>v.room===hall.id&&v.kind!=='steps')&&!decorate(d,f,hall,'basket','semantic/fallback',0))return 'Нет функции общего зала'
}
function furnishOpen(d:Design,f:Interior,hall:Zone){
 if(semanticInteriorVersion(d.interiorVersion))return furnishSemanticHall(d,f,hall)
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
  if(!clinicalInterior(d)&&!policeInterior(d)&&f.attempt>=3&&made>=(f.attempt>=6?2:4))break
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
  const kit=policeInterior(d)&&z.open&&kind==='groceries'?['shelf','basket','table'] as FixtureKind[]:connectedInteriorVersion(d.interiorVersion)&&hall.openKind==='living'?roomEquipmentV5(z.id,kind,area,windowIn(d,z),neighbors,d.seed):compactInteriorVersion(d.interiorVersion)&&hall.openKind==='living'&&kind==='living'?['couch','table','chair','chair','shelf'] as FixtureKind[]:(semanticInteriorVersion(d.interiorVersion)?roomEquipmentV3:equipment)(z.id,kind,area,windowIn(d,z),neighbors,d.seed)
  if(z.open&&kind==='kitchen')kit.sort((a,b)=>Number(b==='table')-Number(a==='table'))
  let made=0
  for(const [i,name] of kit.entries()){
   if((name==='pharmacy'||name==='maintenance')&&f.fixtures.some(v=>v.room===z.id&&v.kind===name&&v.binding)){
    made++;continue
   }
   if(!clinicalInterior(d)&&!policeInterior(d)&&f.attempt>=3&&made>=(f.attempt>=6?1:3)&&name!=='cot'&&!(compactInteriorVersion(d.interiorVersion)&&hall.openKind==='living'&&['bedroom','kitchen','bath','dining','study','living'].includes(kind)))continue
   const start=Math.floor(stream(d.seed,'fitting',z.id,i)()*4)
   const obj=decorate(d,f,z,name,'slot/'+i,(start+f.attempt)%4)
   if(obj){
    if(policeInterior(d)&&z.open&&kind==='groceries'&&name==='table'){obj.semantic='display';obj.name='Торговая выкладка'}
    made++
   }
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

/** V10 rooms have already been physically partitioned. Furnish only real
 * contiguous cores; no generic shelves in the transit network. Each role has
 * a useful primary object, room size and deterministic actual kit variants. */
export function furnishPartitioned(d:Design,f:Interior){
 const native:Partial<Record<RoomKind,FixtureKind[]>>={
  bedroom:['cot','nightstand','wardrobe','light'],living:['couch','table','chair','radio'],kitchen:['sink','table','cold','pantry'],dining:['table','chair','chair','notice'],study:['desk','chair','files','light'],bath:['sink','shower','bench'],utility:['basket','hooks','bench'],
  reception:['desk','chair','notice','bench'],waiting:['bench','bench','notice'],landing:[],staff:['locker','bench','hooks'],meeting:['table','chair','chair','chair','board'],office:['desk','chair','desk','chair','files','light'],records:['desk','chair','files','files'],break:['table','chair','couch','cold'],server:['fuse','parts','light'],archive:['files','files','desk']
 }
 const essential:Partial<Record<RoomKind,FixtureKind[]>>={bedroom:['cot'],living:['couch'],kitchen:['sink','table'],dining:['table'],study:['desk'],bath:['sink'],utility:['basket'],reception:['desk'],waiting:['bench'],staff:['locker'],meeting:['table'],office:['desk'],records:['desk'],break:['table'],server:['fuse'],archive:['files']}
 for(const z of f.zones.slice(1)){
  const kind=z.kind as RoomKind,a=width(z.bounds)*depth(z.bounds);if(kind==='landing')continue
  const kit=[...(native[kind]??modules[kind].objects)],must:FixtureKind[]=z.label==='Гостевая зона'?[]:z.label==='Уборочная'?['sink']:essential[kind]??[]
  if(z.label==='Прихожая')kit.splice(0,kit.length,'hooks','bench')
  if(kind==='bath'&&f.program.kind==='office')kit.splice(0,kit.length,'sink','bench','locker')
  if(z.label==='Уборочная')kit.splice(0,kit.length,'sink','basket','shelf')
  if(z.label==='Гостевая зона')kit.splice(0,kit.length,'bench','table','chair','hooks','radio')
  if(z.label==='Семейная зона отдыха')kit.splice(0,kit.length,'couch','shelf','radio','table')
  if(kind==='bedroom'&&stream(d.seed,'architecture-bedroom',z.id)()>.5)kit[2]='locker'
  if(kind==='office'&&a<22)kit.splice(2,2)
  if((kind==='office'||kind==='meeting')&&a>31)kit.push('chair')
  const prior=f.fixtures.filter(v=>v.room===z.id),made:FixtureKind[]=prior.map(v=>v.kind)
  for(const [i,name] of kit.entries()){
   if(prior.some(v=>v.binding&&v.kind===name)&&kit.indexOf(name)===i)continue
   const start=Math.floor(stream(d.seed,'architecture-furnish',z.id,i)()*4)
   const obj=decorate(d,f,z,name,'slot/'+i,(start+f.attempt)%4);if(obj)made.push(name)
  }
  if(z.label==='Гостевая зона'&&!made.some(v=>v==='chair'||v==='bench'||v==='couch'))return 'Нет места для сидения гостевой зоны'
  if(z.label!=='Прихожая'&&must.some(v=>!made.includes(v)))return 'Нет обязательного назначения '+z.label
  if(!made.length&&kind!=='utility')return 'Пустая функциональная комната '+z.label
 }
}
