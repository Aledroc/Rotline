import test from 'node:test'
import {grant} from './inventory/actors.ts'
import {leavePack} from './inventory/state.ts'
import assert from 'node:assert/strict'
import {fresh,hero,tick,action,visible,interaction,dist,door,type Point} from './sim.ts'
import data from './data.json' with {type:'json'}
test('Уникальные определения и ссылки',()=>{
 const ids=new Set(data.items.map(i=>i.id))
 assert.equal(ids.size,data.items.length)
 for(const s of data.sites)for(const g of s.guaranteed)assert.ok(ids.has(g.def)&&g.count>0)
})
test('Закрытая дверь блокирует обзор, предмет не дублируется',()=>{
 const w=fresh(),a=w.players.a=hero('mechanic'),b=w.players.b=hero('medic')
 a.y=b.y=912
 assert.ok(!visible(w,a,w.sites[0]))
 interaction(w,'a')!.run()
 assert.ok(visible(w,a,w.sites[0]))
 a.y=b.y=920
 for(const id of ['a','b'])action(w,id,'KeyE',a)
 assert.equal((a.bag.signal_01||0)+(b.bag.signal_01||0),1)
})
for(const coop of [false,true])test('Зелёная лампа '+(coop?'вдвоём':'соло'),()=>{
 const w=fresh(),first=w.players.a=hero('mechanic');let p=first,id='a'
 if(coop)w.players.b=hero('medic')
 function go(x:number,y:number){
 for(let i=0;i<600;i++){
 if(dist(p,{x,y})<.32)return
 const d={x:x-p.x,y:y-p.y,run:true,slow:false}
 if(w.mobs.some(z=>dist(z,p)<2.35))action(w,id,'hit',d)
 tick(w,new Map([[id,d]]))
 }
 assert.fail(JSON.stringify({x,y,p}))
 }
 const use=()=>action(w,id,'KeyE',p)
 function visit(i:number){
 const s=w.sites[i]
 go(s.x,s.y-7.5);if(!s.open)use()
 go(s.x,s.y);use();if(i===4&&!coop){go(1093,996);use();go(1090,996)}go(s.x,s.y-8)
 }
 use();go(900,920);use();go(900,911)
 go(919,921);go(966,934);visit(2)
 go(920,923);go(912,928);use();assert.ok(w.fixed);use()
 go(921,921);go(1009,955);use();visit(3)
 go(1009,955);use();go(1090,985);use();visit(4)
 go(1090,985);use();go(1009,955);go(919,921);go(900,910);use()
 go(900,920);use()
 action(w,id,'Digit1',p);action(w,id,'Digit2',p)
 if(coop){
 use();assert.equal(w.sent,false)
 p=w.players.b;id='b'
 go(900,910);go(919,921);go(979,933);go(1009,955);go(1090,985);go(1090,996);go(1093,996);use()
 assert.equal(p.bag.clinic_12,1)
 go(1090,996);go(1090,985);go(1009,955);go(979,933);go(919,921);go(900,910);go(900,920)
 }
 use();use()
 assert.ok(w.sent&&w.power&&w.stored&&!w.spoiled)
 assert.equal(p.bag.clinic_12,0)
 assert.equal(w.dead.length,0)
 console.log(w.t,'тиков',p.hp,'HP')
})


test('Холод и расход энергии зависят от переключателей',()=>{
 const w=fresh()
 Object.assign(w,{power:true,charge:600,caseTaken:true,stored:true,fridge:true,radio:true})
 for(let i=0;i<3000;i++)tick(w,new Map())
 assert.ok(Math.abs(w.charge-(600-56/.9))<1e-6)
 assert.equal(w.cold,18000)
 w.fridge=false
 for(let i=0;i<18000;i++)tick(w,new Map())
 assert.ok(w.spoiled)
})
import {district,checkLots,clear} from './sim.ts'
test('1000 районов без пересечений, доступ к входам и машине',()=>{
 for(let j=0;j<1000;j++){
 const key='55.'+j+',37.62',w=district(key)
 assert.deepEqual(w.sites,district(key).sites)
 assert.ok(clear(w,w.sites[1],true))
 for(const [i,s] of w.sites.entries()){
 if(i===1)continue
 s.open=true
 for(let d=0;d<=14;d++)assert.ok(clear(w,{x:s.x,y:s.y-d}))
 }
 }
 const w=fresh()
 Object.assign(w.sites[2],{x:901,y:920})
 assert.throws(()=>checkLots(w))
})

test('Усталость, восстановление после паузы и запрет спринта',()=>{
 const w=fresh(),p=w.players.a=hero('mechanic')
 w.mobs=[]
 Object.assign(p,{y:906,energy:20})
 const d={x:1,y:0,run:true,slow:false},inputs=new Map([['a',d]])
 tick(w,inputs)
 assert.ok(p.winded)
 const x=p.x
 tick(w,inputs)
 assert.ok(Math.abs(p.x-x-.18)<1e-6)
 d.x=0
 const energy=p.energy
 for(let i=0;i<20;i++)tick(w,inputs)
 assert.equal(p.energy,energy)
 for(let i=0;i<24;i++)tick(w,inputs)
 assert.ok(!p.winded)
})
test('Игровой час, припасы и урон от истощения',()=>{
 const w=fresh(),p=w.players.a=hero('medic')
 w.mobs=[]
 const inputs=new Map([['a',{x:0,y:0,run:false,slow:false}]])
 const hour=()=>{for(let i=0;i<3000;i++)tick(w,inputs)}
 hour()
 assert.ok(Math.abs(p.water-97)<1e-6&&Math.abs(p.food-98)<1e-6)
 p.water=p.food=0
 hour()
 assert.equal(p.hp,94)
 for(const key of ['KeyV','KeyB','KeyV','KeyB'])action(w,'a',key,p)
 assert.deepEqual([p.water,p.food,p.bag.drink_01,p.bag.pantry_07],[20,15,0,0])
 p.online=false
 hour()
 assert.equal(p.water,20)
})

test('COM-02 • стена блокирует дуло, через окно можно стрелять, но нельзя пройти или ударить',()=>{
 const w=fresh(),p=w.players.a=hero('medic'),aim={x:0,y:-1}
 p.chamber=true;p.ammo=2;p.x=902;p.y=914.4
 action(w,'a','hit',aim)
 assert.equal(p.ammo,2);assert.equal(w.events.length,0)
 p.x=906.45;p.y=914.55
 action(w,'a','hit',{x:1,y:-1})
 assert.equal(p.ammo,2);assert.equal(w.events.length,0)
 p.x=904;p.y=914.4
 const z={x:904,y:913.6,hp:3,cool:0,strike:undefined}
 w.mobs=[z]
 assert.ok(visible(w,p,z)&&!clear(w,{x:904,y:914}))
 p.ammo=0;action(w,'a','hit',aim)
 assert.equal(z.hp,3)
 p.cool=0;p.chamber=true;p.ammo=2;action(w,'a','hit',aim)
 assert.equal(p.ammo,1);assert.equal(w.mobs.length,0)
})
test('BASE-01 • 72 Вт на 7,5 игровых часов',()=>{
 const w=fresh(),p=w.players.a=hero('mechanic')
 p.y=920;w.power=true;w.charge=600
 for(const key of ['Digit1','Digit2','Digit3'])action(w,'a',key,p)
 const inputs=new Map()
 for(let i=1;i<22500;i++)tick(w,inputs)
 assert.ok(w.charge>0)
 tick(w,inputs);assert.equal(w.charge,0)
})

test('Один двор • войти, закрыться, обыскать ящик, выстрелить из окна и выйти',()=>{
 const w=fresh(),p=w.players.a=hero('mechanic')
 const use=()=>action(w,'a','KeyE',p)
 function walk(x:number,y:number,n:number){
 const input=new Map([['a',{x,y,slow:false,run:false}]])
 for(let i=0;i<n;i++)tick(w,input)
 }
 use();walk(0,1,3);use()
 assert.ok(!w.sites[0].open)
 walk(0,1,25);use()
 assert.equal(p.bag.signal_01,1)
 walk(1,0,22);walk(0,-1,25)
 w.mobs=[{...w.mobs[0],x:904,y:912,hp:3,cool:0}]
 for(const key of ['ranged_01','ammo_08','ammo_01'])grant(w,'a',key)
 assert.equal(p.bag.ammo_01,1)
 action(w,'a','KeyR',p);walk(0,0,41)
 action(w,'a','hit',{x:0,y:-1})
 assert.equal(w.mobs.length,0)
 walk(-1,0,22);use();walk(0,-1,20)
 assert.ok(p.y<913&&p.hp>0&&!w.dead.length)
})

import {injure} from './sim.ts'
test('Травмы • броня, кровотечение и расход ровно одного бинта',()=>{
 const w=fresh(),p=w.players.a=hero('medic')
 const idle=new Map([['a',{x:0,y:0,run:false,slow:false}]])
 injure(p,1,30,true,[{protection:.5,durability:.8}],.25)
 assert.equal(p.hp,79)
 for(let i=0;i<200;i++)tick(w,idle)
 assert.ok(Math.abs(p.hp-77.2)<1e-8)
 action(w,'a','KeyH',p);action(w,'a','KeyH',p)
 assert.equal(p.bag.med_01,2)
 assert.ok(p.body[1].bandaged)
 injure(p,6,10,false)
 for(let i=0;i<900;i++)tick(w,idle)
 assert.ok(Math.abs(p.hp-69)<1e-8)
 assert.equal(p.body[6].loss,0)
})

import {resolveBuildings,intersection} from './geometry.ts'
import lots from './lots.json' with {type:'json'}
test('GEO-01 • конфликт 24 м², стабильное вычитание с учётом этажа',()=>{
 const result=resolveBuildings(lots)
 assert.deepEqual(result,resolveBuildings([...lots].reverse()))
 assert.equal(result[1].area,144)
 assert.equal(intersection(result[0].parts[0],result[1].parts[0]),null)
 assert.equal(resolveBuildings([lots[0],{...lots[1],floor:1}])[1].area,168)
})
test('GEO-02 • общая стена и открытый двор',()=>{
 const court={left:4,right:8,bottom:3,top:8}
 const [a,b]=resolveBuildings([{...lots[0],courts:[court]},{...lots[1],bounds:{...lots[1].bounds,left:20}}])
 assert.equal(a.area,220);assert.equal(b.area,144)
 assert.ok(a.parts.every(p=>!intersection(p,court)))
 assert.equal(Math.max(...a.parts.map(p=>p.right)),b.parts[0].left)
})

test('AI-02 • выход из сектора, уход на дистанцию и один контакт за замах',()=>{
 for(const mode of ['escape','side','stay']){
 const w=fresh(),p=w.players.a=hero('mechanic')
 p.x=930;p.y=910
 w.mobs=[{...w.mobs[0],x:929.3,y:910}]
 tick(w,new Map());assert.equal(p.hp,100)
 assert.ok(w.mobs[0].strike)
 if(mode==='side')p.x=928.6
 for(let j=0;j<20;j++){
 tick(w,new Map([['a',{x:mode==='escape'?1:0,y:0,run:true,slow:false}]]))
 if(j<8)assert.equal(p.hp,100)
 }
 if(mode!=='stay')assert.equal(p.hp,100)
 assert.equal(p.body.reduce((n,b)=>n+b.trauma,0),mode==='stay'?12:0)
 }
})

import {locker} from './sim.ts'
test('LOOT-01 • 100 000 полноразмерных участков и учебные гарантии',()=>{
 let found=0
 for(let i=0;i<100000;i++){
 const seed=i+'|police',items=locker(seed)
 if(items.includes('ranged_01'))found++
 assert.ok(items.filter(id=>id==='ranged_01').length<=1)
 assert.ok(!locker(seed,true).includes('ranged_01'))
 }
 console.log('Находки оружия',found,'из 100000')
 assert.ok(Math.abs(found-29120)<=600)
})

import {regions,layout,hitsRoad,roadDistance} from './regions.ts'
import {spawnHero} from './sim.ts'
for(const [key,r] of Object.entries(regions))test('OSM • '+r.name+' • порядок импорта, дорога и доступность всех входов',()=>{
 const w=district(key)
 assert.deepEqual(layout(r),layout({...r,roads:[...r.roads].reverse(),buildings:[...r.buildings].reverse()}))
 const van=w.sites[1]
 assert.ok(clear(w,van,true)&&roadDistance(key,Math.round(van.x),Math.round(van.y))<5.5)
 const p=spawnHero(w,'mechanic')
 assert.ok(clear(w,p)&&w.mobs.every(z=>clear(w,z)))
 for(const [i,s] of w.sites.entries()){
 if(i===1)continue
 assert.ok(!r.roads.some(seg=>hitsRoad(s.x,s.y,seg)))
 s.open=true
 }
 for(const car of [false,true]){
 const start=car?van:p
 const queue=[[Math.round(start.x),Math.round(start.y)]],seen=new Set<number>()
 for(let i=0;i<queue.length;i++){
 const [x,y]=queue[i],id=x*2048+y
 if(seen.has(id)||!clear(w,{x,y},car))continue
 seen.add(id)
 for(const [a,b] of [[1,0],[0,1],[-1,0],[0,-1]]){
 if(!seen.has((x+a)*2048+y+b)&&clear(w,{x:x+a/2,y:y+b/2},car))queue.push([x+a,y+b])
 }
 }
 for(const [i,s] of w.sites.entries()){
 const y=Math.round(s.y)-(car&&i!==1?9:0)
 assert.ok(seen.has(Math.round(s.x)*2048+y),s.id+' car='+car)
 }
 }
})

import {hour,dropCargo} from './campaign.ts'
for(const key of ['',...Object.keys(regions)])test('QUEST-02 • срыв, спасение груза и повторный рейс '+key,()=>{
 const w=district(key),p=w.players.a=spawnHero(w,'mechanic')
 Object.assign(w,{sent:true,spoiled:!!key,stored:true,power:true,charge:600,radio:true,fridge:true,fixed:true})
 w.sites.forEach(s=>{s.empty=true;s.open=true})
 const c=w.campaign
 const at=(i:number)=>{p.x=w.sites[i].x;p.y=w.sites[i].y}
 const use=(key='KeyE')=>action(w,'a',key,p)
 const wait=(n:number)=>{for(let j=0;j<n;j++)tick(w,new Map())}
 w.mobs=[]
 at(0);use();assert.ok(c.antenna)
 if(key){at(4);use();assert.ok(c.aid)}
 at(2);use();use();use();assert.equal(c.supplies,3)
 at(0);wait(hour);use('Digit2');wait(1);assert.equal(c.uptime,0)
 use('Digit2');wait(4*hour-1);use('Digit4');assert.equal(c.scheduled,0)
 wait(1);use('Digit4');wait(hour/4);use();assert.equal(c.carrier,'a')
 at(3);wait(2*hour);assert.ok(c.cargo);assert.equal(c.carrier,'')
 use();assert.equal(c.carrier,'a')
 dropCargo(w,'a');use()
 // Пройти от участка до мастерской реальными командами движения.
 const cell=(x:number,y:number)=>Math.round(x)*2048+Math.round(y)
 const start=cell(p.x,p.y),goal=cell(w.sites[2].x,w.sites[2].y)
 const queue=[start],parent=new Map([[start,start]])
 for(let j=0;j<queue.length&&!parent.has(goal);j++){
 const n=queue[j],x=Math.floor(n/2048),y=n%2048
 for(const [dx,dy] of [[0,1],[0,-1],[1,0],[-1,0]]){
 const next=cell(x+dx,y+dy)
 if(parent.has(next)||!clear(w,{x:x+dx,y:y+dy})||!clear(w,{x:x+dx/2,y:y+dy/2}))continue
 queue.push(next);parent.set(next,n)
 }
 }
 assert.ok(parent.has(goal))
 const path=[]
 for(let n=goal;n!==start;n=parent.get(n)!)path.push(n)
 for(const n of path.reverse()){
 const target={x:Math.floor(n/2048),y:n%2048}
 for(let step=0;step<24&&dist(p,target)>.12;step++){
 tick(w,new Map([['a',{x:target.x-p.x,y:target.y-p.y,slow:false,run:false}]]))
 }
 assert.ok(dist(p,target)<=.12)
 }
 use();use()
 assert.equal(c.partial,1);assert.equal(p.bag.med_01,1);assert.ok(!c.won)
 at(0);use('Digit5');wait(hour);use();assert.equal(c.carrier,'a')
 at(2);use();assert.ok(c.won);assert.equal(c.attempts,2)
})

import {bed,stepRoom} from './sim.ts'
test('Сон • согласие, прерывание, 4 часа и остановка пустого мира',()=>{
 const w=fresh()
 const idle={x:0,y:0,run:false,slow:false}
 const inputs=new Map([['a',idle],['b',idle]])
 for(const id of inputs.keys())w.players[id]=Object.assign(hero('medic'),bed(w),{alertness:30})
 action(w,'a','KeyT',idle)
 stepRoom(w,inputs);assert.equal(w.t,1)
 action(w,'b','KeyT',idle)
 stepRoom(w,inputs);assert.equal(w.t,21)
 action(w,'a','KeyT',idle);stepRoom(w,inputs)
 assert.equal(w.t,22)
 action(w,'b','KeyT',idle)
 for(const id of inputs.keys())action(w,id,'KeyT',idle)
 const before=structuredClone(w)
 for(let j=0;j<600;j++)stepRoom(w,inputs)
 assert.equal(w.t,12022)
 assert.equal(w.players.a.wake,0)
 assert.ok(Math.abs(w.players.a.alertness-before.players.a.alertness-44)<1e-6)
 for(let j=0;j<12000;j++)tick(before,inputs)
 assert.deepEqual(w,before)
 stepRoom(w,new Map());assert.deepEqual(w,before)
 action(w,'a','KeyT',idle);action(w,'b','KeyT',idle)
 w.power=true;w.radio=true;w.charge=.001
 stepRoom(w,inputs);assert.equal(w.players.b.wake,0);assert.equal(w.t,12023)
})

test('COM-01 • Искра, голова и торс, союзник на линии огня',()=>{
 for(const head of [true,false]){
 const w=fresh(),p=w.players.a=hero('mechanic')
 p.x=930;p.y=910;p.chamber=true;p.ammo=12
 const aim={x:1,y:0}
 w.mobs=[{...w.mobs[0],x:936,y:910}]
 const ally=w.players.b=hero('medic')
 ally.x=933;ally.y=910
 action(w,'a','hit',aim,head,undefined,()=>.5)
 assert.equal(ally.hp,100);assert.equal(w.mobs[0].hp,100)
 ally.y=912
 const count=head?3:5
 for(let j=1;j<=count;j++){
 p.cool=0;action(w,'a','hit',aim,head,undefined,()=>.5)
 assert.equal(w.mobs.length,j<count?1:0)
 if(head&&j===2)assert.ok(Math.abs(w.mobs[0].hp-26.4)<1e-8)
 }
 }
})

import {beginReload,advanceReload,interrupt,stripWeapon} from './reload.ts'
test('COM-03 • шесть отмен с пустым и полным патронником',()=>{
 for(const t of [440,460,1010,1340,1360,1690])for(const chamber of [false,true]){
 const p=hero('mechanic')
 Object.assign(p,{ammo:chamber?4:0,inserted:true,chamber})
 Object.assign(p.bag,{ranged_01:1,ammo_01:12,ammo_08:1})
 beginReload(p);advanceReload(p,t);interrupt(p)
 assert.equal(p.ammo+Math.max(0,p.hand)+p.bag.ammo_01,chamber?16:12)
 assert.equal(Number(p.inserted)+Number(p.hand>=0)+p.bag.ammo_08,2)
 assert.equal(p.hand>=0,t>=450&&t<750||t>=1000&&t<1350)
 assert.equal(p.inserted,t<450||t>=1350)
 assert.equal(p.chamber,chamber||t>=1680)
 beginReload(p);advanceReload(p,2050)
 assert.ok(p.inserted&&p.chamber&&!p.reloading)
 stripWeapon(p);assert.equal(p.bag.ammo_01,chamber?16:12);assert.equal(p.bag.ammo_08,2)
 }
})

import {mission,missionAction} from './campaign.ts'
import {give,answer,target} from './sim.ts'

function convoyFixture(){
 const w=fresh()
 Object.assign(w,{sent:true,power:true,charge:500,radio:true,stored:true})
 w.campaign.antenna=true
 for(const s of w.sites){s.open=true;s.empty=true}
 const a=w.players.a=hero('mechanic'),b=w.players.b=hero('medic')
 a.bag={};b.bag={}
 const at=(p:Point,i:number)=>Object.assign(p,{x:w.sites[i].x,y:w.sites[i].y})
 at(a,0);at(b,2)
 const use=(id:string)=>action(w,id,'KeyE',w.players[id])
 return {w,a,b,at,use}
}

test('Снабжение • два пустых рюкзака не заменяют доставку, обмен переносит предмет',()=>{
 const {w,a,b,at,use}=convoyFixture()
 const stale=missionAction(w,'a')!
 use('a');stale.run()
 assert.equal(a.bag.drink_01,1)
 use('b')
 assert.equal(w.campaign.supplies,0)
 assert.match(target(w,'b').text,/напарника/)
 at(b,0);use('b')
 assert.equal(b.bag.drink_01,undefined)
 give(w,'a','drink_01')
 assert.ok(answer(w,'b',w.offers[0].serial,true))
 assert.equal(a.bag.drink_01,0)
 at(b,2);use('b');use('b')
 assert.equal(b.bag.drink_01,0)
 assert.equal(w.campaign.supplies,1)
 assert.equal(w.campaign.reserveUsed,false)
})

test('Снабжение • выход, рюкзак погибшего и расход последнего резерва',()=>{
 const {w,a,b,at,use}=convoyFixture()
 use('a');a.online=false
 w.sites[0].open=false
 assert.deepEqual(target(w,'b').p,door(w.sites[0]))
 w.sites[0].open=true
 at(b,0);use('b')
 assert.equal(b.bag.drink_01,1)
 assert.deepEqual(a.bag,{})
 leavePack(w,'b');b.bag={}
 assert.equal(w.dead[0].bag.drink_01,1)
 assert.match(target(w,'b').text,/сумки/)
 use('b');assert.equal(w.dead.length,0)
 b.water=50;action(w,'b','KeyV',b);use('b')
 assert.equal(b.bag.drink_01,0)
 assert.match(target(w,'b').text,/исчерпан/)
})

test('QUEST-01 • обыск до заказа, удаление исходного контейнера, одна сдача',()=>{
 const {w,a,at,use}=convoyFixture()
 w.sent=false
 w.sites.push({id:'house5',x:1100,y:920,empty:false,open:true})
 at(a,5);use('a')
 assert.equal(a.bag.drink_01,1)
 w.sites.pop()
 w.sent=true
 at(a,0);use('a')
 assert.equal(a.bag.drink_01,1)
 assert.equal(w.campaign.reserveUsed,false)
 at(a,2);use('a');use('a')
 assert.equal(a.bag.drink_01,0)
 assert.equal(w.campaign.supplies,1)
})

test('QUEST-02 • повторное подтверждение спасения не удваивает награду',()=>{
 const {w,a,b,at}=convoyFixture()
 at(a,2)
 Object.assign(w.campaign,{cargo:{x:b.x,y:b.y},carrier:'a'})
 assert.equal(mission(w,'b').label,'')
 const delivery=missionAction(w,'a')!
 delivery.run();delivery.run()
 assert.equal(w.campaign.partial,1)
 assert.equal(a.bag.med_01,1)
 assert.equal(w.campaign.cargo,null)
})
