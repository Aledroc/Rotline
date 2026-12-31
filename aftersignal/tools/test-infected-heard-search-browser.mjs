import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {heardSearchFixture} from '../tests/heard-search-fixture.ts'
import {playtest} from './playtest.mjs'
const {world,id,source,bodies,seq}=heardSearchFixture(randomUUID()),uids=bodies.map(m=>m.uid)
const metre=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
await playtest({world,port:5371,production:true,viewport:{width:1600,height:900}},async({open,read})=>{
 const view=await open('heard-investigation',id),page=view.page
 const mobs=()=>view.world?.mobs.filter(m=>uids.includes(m.uid))??[]
 const coach=page.locator('#trainingSkip');if(await coach.isVisible())await coach.click()
 await page.mouse.move(800,450);await page.mouse.wheel(0,-100);await page.keyboard.press('x')
 await view.wait(()=>mobs().length===2,'two actual distinct infected')
 await view.shot('heard-search-approach')
 await view.wait(()=>mobs().every(m=>metre(m,source)<.95),'both approach the same actual audible place',10000)
 await view.shot('heard-search-arrival')
 const arrived=mobs().map(m=>({...m}))
 await view.wait(()=>mobs().some((m,i)=>metre(m,arrived[i])>1.5&&metre(m,source)<2.5),'physical movement around the reached sound place',10000)
 await view.shot('heard-search-investigating')
 await view.wait(()=>read().mobs.filter(m=>uids.includes(m.uid)).every(m=>m.sight?.investigatedSeq===seq&&m.sight?.soundSearch?.seq===seq),'private bounded sound search saved by actual server',11000)
 const save=read(),states=save.mobs.filter(m=>uids.includes(m.uid)).map(m=>m.sight.soundSearch)
 assert.equal(states.length,2);assert.notDeepEqual(states[0].points,states[1].points)
 assert.ok(mobs().every(m=>!('sight' in m)&&!('heard' in m)&&!('soundSearch' in m)))
 assert.ok(save.mobs.filter(m=>uids.includes(m.uid)).every(m=>!m.sight.last),'no unobserved player acquisition')
 // A final ordinary game snapshot after the episode: both bodies remain
 // separate and near the heard place, not retargeting an unseen survivor.
 await view.wait(()=>read().t>=Math.max(...states.map(s=>s.until)),'finite investigation has elapsed',20000)
 assert.ok(read().mobs.filter(m=>uids.includes(m.uid)).every(m=>!m.sight.soundSearch&&metre(m,source)<2.6))
 await view.shot('heard-search-finished')
 console.log('Real Chromium: two persisted members reached one seeded in-world cue, then checked different accessible points. Search ended; no hidden source/AI fields in frames, no observed player pursuit.')
})
