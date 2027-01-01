import test from 'node:test'
import assert from 'node:assert/strict'
import {fieldCameraZoom,fieldZoomDuration} from '../hud/field-camera-zoom.ts'
test('wheel animates only at actual paint timestamps and advertises the larger view immediately',()=>{
 const z=fieldCameraZoom(21)
 assert(z.wheel(100,0));assert.equal(z.shown,21);assert.equal(z.target,19);assert.equal(z.conservative,19)
 let last=z.shown
 for(const ms of [16,35,67,103]){
  const p=z.paint(ms);assert(p.changed&&!p.settled);assert(p.zoom<last&&p.zoom>19);last=p.zoom
 }
 const end=z.paint(fieldZoomDuration);assert.deepEqual(end,{zoom:19,changed:true,settled:true});assert(!z.active)
 assert.deepEqual(z.paint(300),{zoom:19,changed:false,settled:false})
 assert(z.wheel(-100,320));assert.equal(z.conservative,19,'zoom-in keeps currently displayed larger view');assert(z.paint(360).zoom>19);assert.equal(z.paint(470).zoom,21)
})
test('same direction accumulates, reverse retargets from rendered frame, cancel never snaps',()=>{
 const z=fieldCameraZoom()
 assert(z.wheel(100,0));z.paint(30)
 assert(z.wheel(100,31));assert.equal(z.target,17)
 const middle=z.paint(58).zoom;assert(middle>17&&middle<21)
 assert(z.wheel(-100,59));assert.equal(z.shown,middle);assert.equal(z.target,middle+2);assert.equal(z.conservative,middle)
 const after=z.paint(90).zoom;assert(after>middle&&after<middle+2)
 z.cancel();assert.equal(z.target,after);assert(!z.active);assert.deepEqual(z.paint(500),{zoom:after,changed:false,settled:false})
})
test('bounded extreme wheel, invalid event and missed paint settle without extra transition',()=>{
 const z=fieldCameraZoom()
 for(let i=0;i<30;i++)z.wheel(100,i)
 assert.equal(z.target,11);assert.equal(z.shown,21);assert(!z.wheel(100,31));assert.equal(z.conservative,11)
 assert.equal(z.paint(NaN).zoom,21);assert.equal(z.paint(500).zoom,11)
 for(let i=0;i<30;i++)z.wheel(-100,510+i)
 assert.equal(z.target,35);assert.equal(z.conservative,11)
 assert.equal(z.paint(900).zoom,35);assert(!z.wheel(-100,910));assert(!z.wheel(NaN,920));assert(!z.wheel(0,930))
})
