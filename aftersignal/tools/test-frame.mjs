import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {playtest} from './playtest.mjs'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero} from '../sim.ts'
import {initialize} from '../inventory/state.ts'
import {grant,refresh} from '../inventory/actors.ts'
import {TRAINING} from '../worldgen/catalog.ts'

const world=district(TRAINING,buildScene(TRAINING)),ids=[randomUUID(),randomUUID()]
world.mobs=[]
for(const [i,id] of ids.entries())world.players[id]=spawnHero(world,i?'mechanic':'medic',i)
initialize(world)
const mag=grant(world,ids[0],'ammo_09')
grant(world,ids[0],'ammo_01',10)
refresh(world,ids[0])
const long=grant(world,ids[1],'ammo_10')
grant(world,ids[1],'ammo_05',12)
refresh(world,ids[1])
const ticks=[]
await playtest({world,port:15367,onTick:t=>ticks.push(t)},async({open,restart})=>{
 const a=await open('trace-a',ids[0]),b=await open('trace-b',ids[1],{profile:false})
 const {page}=a
 page.setDefaultTimeout(5000)
 const warmup=Number(process.env.FRAME_WARMUP_MS??0)
 const legs=Number(process.env.FRAME_LEGS??6)
 assert.ok(Number.isInteger(legs)&&legs>=6&&Number.isFinite(warmup)&&warmup>=0)
 await page.waitForTimeout(warmup)
 ticks.length=0
 const observers=await Promise.all([a,b].map(v=>v.page.evaluateHandle(()=>{
  performance.clearMeasures()
  const entries=[]
  const observer=new PerformanceObserver(list=>entries.push(...list.getEntries()))
  observer.observe({entryTypes:['measure']})
  let last=performance.now()
  performance.mark('startWalk')
  function frame(){
   const end=performance.now()
   performance.measure('rotline.raf',{start:last,end})
   last=end
   if(!performance.getEntriesByName('stopWalk').length)requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
  return {entries,observer}
 })))
 await Promise.all([a,b].map(async(v,i)=>{
  for(let n=0;n<legs;n++){
   const key=(n+i)%2?'a':'d'
   await v.page.keyboard.down(key)
   await v.page.waitForTimeout(410)
   await v.page.keyboard.up(key)
   await v.page.waitForTimeout(70)
  }
 }))
 const report=handle=>handle.evaluate(({entries,observer})=>{
  performance.mark('stopWalk')
  entries.push(...observer.takeRecords())
  observer.disconnect()
  const start=performance.getEntriesByName('startWalk')[0].startTime
  return ['raf','snapshot','parse','apply','scene','hud','draw','ack','hero','peer'].map(metric=>{
  const values=entries.filter(e=>e.name==='rotline.'+metric&&e.startTime>=start).map(e=>e.duration).sort((a,b)=>a-b)
  const p=q=>values[Math.ceil(values.length*q)-1]?.toFixed(2)
  return {metric,n:values.length,p50:p(.5),p95:p(.95),p99:p(.99),max:p(1),over50:values.filter(x=>x>50).length}
  })
 })
 const [stats,control]=await Promise.all(observers.map(report))
 await Promise.all(observers.map(handle=>handle.dispose()))
 console.table(['interval','simulation','save','dispatch','tick'].map(metric=>{
  const values=ticks.map(t=>t[metric]).filter(Number.isFinite).sort((a,b)=>a-b)
  assert.ok(values.length,metric)
  const p=q=>values[Math.ceil(values.length*q)-1].toFixed(2)
  const mean=values.reduce((sum,v)=>sum+v,0)/values.length
  return {metric,n:values.length,mean:mean.toFixed(2),p50:p(.5),p95:p(.95),p99:p(.99),max:p(1)}
 }))
 console.log('Без профилирования',control[0])
 assert.ok(control[0].n>1)
 for(const row of control.slice(1))assert.equal(row.n,0,row.metric)
 assert.equal(b.world.inputAck,undefined)
 console.table(stats)
 for(const row of stats)assert.ok(row.n>=2,row.metric)
 const count=metric=>stats.find(row=>row.metric===metric).n
 assert.ok(count('peer')>count('snapshot'))
 await page.waitForTimeout(300)
 await page.mouse.move(510,330)
 await page.mouse.down({button:'right'})
 await page.evaluate(()=>performance.clearMeasures())
 await page.mouse.move(790,370,{steps:48})
 await page.mouse.up({button:'right'})
 const aim=await page.evaluate(()=>({
  frames:performance.getEntriesByName('rotline.draw').length,
  snapshots:performance.getEntriesByName('rotline.snapshot').length
 }))
 console.log('Движение мыши при прицеливании',aim)
 assert.ok(aim.frames>aim.snapshots&&aim.snapshots>0)
 const inspect=async v=>{
  await v.page.keyboard.press('i')
  await v.page.locator('#kitList [data-id="'+mag.id+'"]').click({timeout:5000})
 }
 const loaded=v=>v.inventory.items.find(x=>x.id===mag.id)?.magRounds
 const loose=v=>v.inventory.items.filter(x=>x.definitionId==='ammo_01').reduce((n,x)=>n+x.count,0)
 await inspect(a)
 await b.page.keyboard.press('i')
 await b.page.locator('#kitList .line').first().waitFor()
 assert.ok(!b.inventory.items.some(x=>x.id===mag.id))
 const longMag=v=>v.inventory.items.find(x=>x.id===long.id)
 const reserve=v=>v.inventory.items.filter(x=>x.definitionId==='ammo_05').reduce((n,x)=>n+x.count,0)
 const before=longMag(b).rev,stock=reserve(b)
 await b.page.locator('#kitList [data-id="'+long.id+'"]').click({timeout:5000})
 await b.page.locator('#kitMagCount').fill('12')
 await b.page.getByRole('button',{name:'Снарядить магазин',exact:true}).click()
 const total=loose(a)
 await page.locator('#kitMagCount').fill('8')
 await page.getByRole('button',{name:'Снарядить магазин',exact:true}).click()
 await a.wait(()=>loaded(a)>=2,'два патрона')
 await page.keyboard.press('Escape')
 await a.wait(()=>a.receipts.length>0,'отмена')
 const result=a.receipts.at(-1)
 assert.ok(result.moved>=2&&result.moved<8)
 assert.equal(result.code,'INTERRUPTED')
 await b.wait(()=>longMag(b).magRounds>=2,'L20 в работе')
 const observed=longMag(b).magRounds
 assert.ok(b.inventory.work)
 await b.page.close()
 await a.wait((_,w)=>!w.players[ids[1]]?.online,'выход напарника')
 await a.page.close()
 await restart()
 const c=await open('trace-a',ids[0])
 await inspect(c)
 assert.equal(loaded(c),result.moved)
 assert.equal(loaded(c)+loose(c),total)
 await c.page.locator('#kitMagCount').fill('1')
 await c.page.getByRole('button',{name:'Снарядить магазин',exact:true}).click()
 await c.wait(()=>c.receipts.length>0&&loaded(c)===result.moved+1,'ещё один патрон')
 assert.equal(c.receipts.at(-1).code,'OK')
 assert.equal(loaded(c)+loose(c),total)
 console.log('C24',result.moved,'+ 1, осталось',loose(c))
 const d=await open('trace-b',ids[1])
 await d.page.keyboard.press('i')
 await d.wait(()=>d.inventory&&longMag(d),'возврат L20')
 const saved=longMag(d)
 assert.ok(saved.rev>before&&saved.magRounds>=observed&&saved.magRounds<12)
 assert.equal(saved.magRounds+reserve(d),stock)
 assert.ok(!d.inventory.work)
 const tick=d.world.t
 await d.wait((_,w)=>w.t>=tick+14,'проверка остановки L20')
 assert.equal(longMag(d).magRounds,saved.magRounds)
 assert.equal(reserve(d)+saved.magRounds,stock)
 console.log('L20 после обрыва',saved.magRounds,'остаток',reserve(d))
})
