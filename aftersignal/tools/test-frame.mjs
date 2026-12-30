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
await playtest({world,port:15367},async({open,restart})=>{
 const a=await open('trace-a',ids[0]),b=await open('trace-b',ids[1],{profile:false})
 const {page}=a
 page.setDefaultTimeout(5000)
 await Promise.all([a,b].map(v=>v.page.evaluate(()=>{
  performance.clearMeasures()
  let last=performance.now()
  performance.mark('startWalk')
  function frame(){
   const end=performance.now()
   performance.measure('rotline.raf',{start:last,end})
   last=end
   if(!performance.getEntriesByName('stopWalk').length)requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
 })))
 await Promise.all([a,b].map(async(v,i)=>{
  for(let n=0;n<6;n++){
   const key=(n+i)%2?'a':'d'
   await v.page.keyboard.down(key)
   await v.page.waitForTimeout(410)
   await v.page.keyboard.up(key)
   await v.page.waitForTimeout(70)
  }
 }))
 const report=v=>v.page.evaluate(()=>{
  performance.mark('stopWalk')
  const start=performance.getEntriesByName('startWalk')[0].startTime
  return ['raf','snapshot','parse','apply','draw','ack','hero','peer'].map(metric=>{
  const values=performance.getEntriesByName('rotline.'+metric).filter(e=>e.startTime>=start).map(e=>e.duration).sort((a,b)=>a-b)
  const p=q=>values[Math.ceil(values.length*q)-1]?.toFixed(2)
  return {metric,n:values.length,p50:p(.5),p95:p(.95),p99:p(.99),max:p(1),over50:values.filter(x=>x>50).length}
  })
 })
 const [stats,control]=await Promise.all([report(a),report(b)])
 console.log('Без профилирования',control[0])
 assert.ok(control[0].n>1)
 for(const row of control.slice(1))assert.equal(row.n,0,row.metric)
 assert.equal(b.world.inputAck,undefined)
 console.table(stats)
 for(const row of stats)assert.ok(row.n>=2,row.metric)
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
 const total=loose(a)
 await page.locator('#kitMagCount').fill('8')
 await page.getByRole('button',{name:'Снарядить магазин',exact:true}).click()
 await a.wait(()=>loaded(a)>=2,'два патрона')
 await page.keyboard.press('Escape')
 await a.wait(()=>a.receipts.length>0,'отмена')
 const result=a.receipts.at(-1)
 assert.ok(result.moved>=2&&result.moved<8)
 assert.equal(result.code,'INTERRUPTED')
 await Promise.all([a.page.close(),b.page.close()])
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
})
