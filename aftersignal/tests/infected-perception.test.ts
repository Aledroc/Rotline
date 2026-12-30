import assert from 'node:assert/strict'
import test from 'node:test'
import {detect} from '../infected/perception.ts'
import {worldFrame} from '../inventory/public.ts'
import {restore} from '../persistence.ts'
import {scene,ward} from './ward.ts'
import type {Mob} from '../sim.ts'

test('Зрение · сектор, накопление, ночь и последняя видимая позиция',()=>{
 const {w,p}=ward(1)
 Object.assign(p,{x:930,y:910})
 const z:Mob={x:925,y:910,hp:100,cool:0,sight:{yaw:Math.PI,progress:{}}}
 w.mobs=[z]
 for(let i=0;i<60;i++)assert.equal(detect(w,z),undefined)
 z.sight!.yaw=0
 assert.equal(detect(w,z),undefined)
 for(let i=0;i<60&&!z.sight!.last;i++){w.t++;detect(w,z)}
 assert.deepEqual(z.sight!.last,{x:930,y:910,level:0,until:w.t+200})
 Object.assign(p,{x:940,y:910})
 z.sight!.yaw=Math.PI
 for(let i=0;i<60;i++){w.t++;assert.equal(detect(w,z),undefined)}
 assert.equal(z.sight!.progress.p,undefined)
 assert.equal(z.sight!.last?.x,930)
 assert.equal(JSON.parse(worldFrame(w,'p')).mobs[0].sight,undefined)
 const next=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.deepEqual(next.mobs[0].sight,z.sight)
 w.t=120*50
 z.sight={yaw:0,progress:{}}
 Object.assign(p,{x:935,y:910})
 for(let i=0;i<60;i++)assert.equal(detect(w,z),undefined)
})

test('Зрение · перегородка перекрывает обнаружение',()=>{
 const {w,p}=ward(1)
 Object.assign(p,{x:1101,y:999})
 const z:Mob={x:1101,y:996,hp:100,cool:0,sight:{yaw:Math.PI/2,progress:{}}}
 w.mobs=[z]
 for(let i=0;i<80;i++){w.t++;assert.equal(detect(w,z),undefined)}
 assert.equal(z.sight!.last,undefined)
})
