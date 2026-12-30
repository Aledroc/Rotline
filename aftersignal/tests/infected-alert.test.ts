import assert from 'node:assert/strict'
import test from 'node:test'
import {alertGroup} from '../infected/alert.ts'
import {restore} from '../persistence.ts'
import {tick,type Mob} from '../sim.ts'
import {scene,ward} from './ward.ts'

test('Тревога группы · видевший цель заражённый сообщает о себе, а не о скрытом игроке',()=>{
 const {w,p,inputs}=ward(1)
 Object.assign(p,{x:930,y:910})
 const leader:Mob={x:925,y:910,hp:100,cool:0,populationGroup:'group',
  sight:{yaw:0,progress:{}}}
 const mate:Mob={x:923,y:910,hp:100,cool:0,populationGroup:'group',
  sight:{yaw:Math.PI,progress:{}}}
 const stranger:Mob={x:924,y:911,hp:100,cool:0,populationGroup:'other',
  sight:{yaw:Math.PI,progress:{}}}
 w.mobs=[leader,mate,stranger]
 for(let i=0;i<60&&!mate.heard;i++)tick(w,inputs)
 assert.ok(mate.heard)
 assert.ok(Math.abs(mate.heard.x-leader.x)<1)
 assert.notEqual(mate.heard.x,p.x)
 assert.ok((mate.sight!.progress.p??0)<1)
 assert.equal(stranger.heard,undefined)
 const next=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.deepEqual(next.mobs[1].heard,mate.heard)
 assert.equal(next.mobs[0].sight!.alertReady,leader.sight!.alertReady)
})

test('Тревога группы · стена и более свежий звук не игнорируются',()=>{
 const {w}=ward(0)
 const leader:Mob={x:1101,y:996,hp:100,cool:0,populationGroup:'group',sight:{yaw:0,progress:{}}}
 const behind:Mob={x:1101,y:999,hp:100,cool:0,populationGroup:'group'}
 const busy:Mob={x:1101,y:996.5,hp:100,cool:0,populationGroup:'group',heard:{x:1090,y:996,seq:4,until:100}}
 w.mobs=[leader,behind,busy];w.t=1
 alertGroup(w,leader)
 assert.equal(behind.heard,undefined)
 assert.equal(busy.heard!.x,1090)
 assert.equal(busy.heard!.seq,4)
})
