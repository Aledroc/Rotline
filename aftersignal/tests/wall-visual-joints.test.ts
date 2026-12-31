import test from 'node:test'
import assert from 'node:assert/strict'
import {buildScene} from '../worldgen/loader.ts'
import {OSM} from '../worldgen/catalog.ts'
import {floorOf} from '../interiors/layout.ts'
import {wallRenderStrips,wallCutHeight} from '../district-cut.ts'
import {distance} from '../worldgen/spatial.ts'
import {axis,segmentDistance2} from '../worldgen/shape.ts'
const cross=(a:{x:number,y:number},b:{x:number,y:number})=>a.x*b.y-a.y*b.x
const sub=(a:{x:number,y:number},b:{x:number,y:number})=>({x:a.x-b.x,y:a.y-b.y})
const dot=(a:{x:number,y:number},b:{x:number,y:number})=>a.x*b.x+a.y*b.y
test('Actual Vaduz hospital and police: attached walls stop at facade (no overshoot), separated panes and depth slices retain source geometry',()=>{
 const sc=buildScene(OSM[0].map.id)
 for(const kind of ['hospital','police']){
  const p=sc.map.plans.find(p=>p.level===0&&p.uses.some(u=>u.kind===kind&&u.source!=='building'))!,f=floorOf(sc,p)!
  const facade=f.facade??p.walls,walls=f.walls.filter(w=>!w.facadeJamb)
  for(const wall of walls){
   assert.ok(distance(wall.a,wall.b)>.024)
   const a=wall.a,u=sub(wall.b,a)
   if(wall.kind==='inside'){const unit=axis(wall.a,wall.b),length=distance(wall.a,wall.b)
    for(const e of facade){if(Math.abs(cross(unit,axis(e.a,e.b)))>.08)continue;const one=sub(e.a,a),two=sub(e.b,a);if(Math.max(Math.abs(cross(one,unit)),Math.abs(cross(two,unit)))>.72)continue
     const x=dot(one,unit),y=dot(two,unit),span=Math.min(length,Math.max(x,y))-Math.max(0,Math.min(x,y));assert.ok(span<.08,'double rear wall '+wall.id+' '+e.id)
    }
   }
   for(const b of facade){const v=sub(b.b,b.a),den=cross(u,v);if(Math.abs(den)<1e-9)continue
    const t=cross(sub(b.a,a),v)/den,s=cross(sub(b.a,a),u)/den
    assert.ok(!(t>.001&&t<.999&&s>.001&&s<.999),'partition overshot shell '+wall.id+' '+b.id)
   }
   const strips=wallRenderStrips(wall);assert.deepEqual(strips[0].a,wall.a);assert.deepEqual(strips.at(-1)!.b,wall.b)
   assert.ok(Math.abs(strips.reduce((n,s)=>n+distance(s.a,s.b),0)-distance(wall.a,wall.b))<1e-6)
   assert.ok(strips.every(s=>s.id===wall.id&&s.kind===wall.kind))
   if(wall.kind==='door'||wall.kind==='glass')assert.equal(strips.length,1)
   for(const s of strips)assert.equal(wallCutHeight(p,s,f.zones[0].centre,q=>q.x+q.y,true),wallCutHeight(p,wall,f.zones[0].centre,q=>q.x+q.y,true))
  }
  for(const e of facade.filter(e=>e.kind==='window')){
   assert.ok(distance(e.a,e.b)>=.63-.001,'no tiny pane')
   for(const w of walls.filter(v=>v.kind==='inside'))assert.ok(segmentDistance2(w.a,w.b,e.a,e.b)>=.145**2-1e-8,'no partition in opening')
  }
 }
})
