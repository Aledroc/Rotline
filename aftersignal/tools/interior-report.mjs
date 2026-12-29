import {writeFileSync} from 'node:fs'
import {buildScene} from '../worldgen/loader.ts'
import {TRAINING} from '../worldgen/catalog.ts'
import {roleName} from '../worldgen/roles.ts'
import {layoutMap,prepareBuilding} from '../interiors/layout.ts'
import {local,world,depth,width} from '../interiors/geometry.ts'
import {interiorPath} from '../interiors/navigation.ts'

const [out,key=TRAINING,requested]=process.argv.slice(2)
if(!out||!out.endsWith('.html'))throw Error('Укажите отдельный выходной HTML в каталоге диагностики')
const scene=buildScene(key),rows=[]
const {groups,context}=layoutMap(scene)
const names=new Set(scene.map.places.map(s=>scene.plans.get(s.plan)?.building))
for(const [id,plans] of groups){
 if(requested?!plans.some(p=>p.id===requested||id===requested):!names.has(id))continue
 for(const {plan:p,floor:f,errors} of prepareBuilding(plans,context)){
  const name=roleName(f?.program.kind??p.kind)+' · этаж '+(p.level+1)+' · '+p.id
  if(!f){rows.push({name,errors});continue}
  const start=f.goals.find(q=>q.type==='entry'||q.type==='landing')
  const way=(g,cart)=>interiorPath(f,world(f.frame,start.local,f.level),world(f.frame,g.local,f.level),cart)
   ?.map(q=>local(f.frame,q))
  const stops=f.goals.map(q=>{
   const chair=f.fixtures.find(v=>v.id===q.id)
   const z=f.zones.find(r=>r.id===chair?.room)
   const label=[z?.label,chair?.name??q.type,q.id.slice(f.id.length)].filter(Boolean).join(' · ')
   return {label,stand:q.local,path:way(q,false),cart:q.cart?way(q,true):undefined}
  })
  rows.push({name,id:f.id,errors,stops,outline:f.outline,plan:f.program,
   walls:[...p.walls.map(e=>({kind:e.kind,a:local(f.frame,e.a),b:local(f.frame,e.b)})),
    ...f.walls.map(e=>({kind:e.kind,a:e.local.a,b:e.local.b,key:e.key}))],
   rooms:f.zones,objects:f.fixtures.map(o=>({bounds:o.bounds,approach:o.approach,kind:o.kind,front:o.front,
    name:o.name,key:o.key,story:o.story})),width:width(f.outline.bounds),depth:depth(f.outline.bounds),
   attempt:f.attempt,unplaced:f.unplaced})
 }
}
if(!rows.length)throw Error('Нет подходящего плана')
function render(){
 const $=id=>document.getElementById(id)
 const c=$('layer').getContext('2d')
 for(const v of rows)$('floor').add(new Option(v.name))
 const draw=()=>{
  const f=rows[$('floor').selectedIndex],g=f.stops?.[$('goal').selectedIndex]
  c.clearRect(0,0,1200,820)
  $('log').textContent=f.errors.map(e=>[e.attempt+1,e.cause,e.at].filter(Boolean).join('   ')).join('\n')||'С первой попытки'
  if(!f.outline){$('stats').textContent='Этаж недоступен';return}
  $('stats').textContent=[f.plan.entrance,f.plan.variant,'попытка '+(f.attempt+1),f.rooms.length+' зон',
   f.objects.length+' объектов','не размещено '+f.unplaced.length].join('   /   ')
  const b=f.outline.bounds,k=Math.min(1130/f.width,744/f.depth)
  const pt=({x,y})=>[600+(x-(b.left+b.right)/2)*k,412-(y-(b.top+b.bottom)/2)*k]
  function rectangle(r,tone,outline){
   const [x,y]=pt({x:r.left,y:r.top}),w=(r.right-r.left)*k,h=(r.top-r.bottom)*k
   c.fillStyle=tone;c.fillRect(x,y,w,h)
   if(outline){c.strokeStyle=outline;c.lineWidth=1.5;c.strokeRect(x,y,w,h)}
  }
  c.save()
  c.beginPath()
  for(const ring of f.outline.shape){
   c.moveTo(...pt({x:ring[0][0],y:ring[0][1]}))
   for(const [x,y] of ring)c.lineTo(...pt({x,y}))
   c.closePath()
  }
  c.fillStyle='#283c40';c.fill('evenodd');c.clip('evenodd')
  for(const r of f.rooms.slice(1))rectangle(r.bounds,'#35504b')
  for(const v of f.objects){
   rectangle(v.bounds,v.key?'#ff8b67':v.kind==='steps'?'#ffbe5e':'#8ba69a')
   if($('approach').checked)rectangle(v.approach,'#58eab427','#6bccb0')
  }
  c.restore()
  function line(color,weight,path){
   c.beginPath();for(const p of path)c.lineTo(...pt(p))
   c.strokeStyle=color;c.lineWidth=weight;c.stroke()
  }
  for(const s of f.walls){
   const door=s.kind==='door'||s.kind==='arch'
   line(door?s.key?'#ff745a':'#ffd070':['window','glass'].includes(s.kind)?'#6ac1e4':'#c6cabd',
    door?4:s.kind==='inside'?2:3,[s.a,s.b])
  }
  c.font='600 15px Arial';c.textAlign='center'
  for(const z of f.rooms.slice(1)){
   const r=z.bounds,[x,y]=pt({x:(r.left+r.right)/2,y:(r.top+r.bottom)/2})
   c.fillStyle='#f8efd5';c.fillText(z.label,x,y,Math.max(1,(r.right-r.left)*k-6))
  }
  const route=$('cart').checked?g?.cart:g?.path
  const length=route?.slice(1).reduce((a,p,i)=>a+Math.hypot(p.x-route[i].x,p.y-route[i].y),0)
  $('route').textContent=!g?'':(route?'Маршрут '+length.toFixed(2)+' м':'Нет пути к точке для этого режима')
  if(route){
   line('#12242a',7,route);line('#ffe271',3,route)
   for(const q of [route[0],route.at(-1)]){
    c.fillStyle='#ffe271';c.beginPath();c.arc(...pt(q),6,0,7);c.fill()
   }
  }
 }
 $('floor').onchange=()=>{
  const f=rows[$('floor').selectedIndex]
  $('goal').replaceChildren()
  for(const q of f.stops??[])$('goal').add(new Option(q.label+(q.cart?'  •  тележка':'')))
  $('goal').selectedIndex=$('goal').options.length-1
  $('cart').checked=false
  draw()
 }
 for(const id of ['goal','approach','cart'])$(id).onchange=draw
 $('floor').onchange()
}
const html=`<!doctype html><html lang="ru"><meta charset="utf-8"><title>Rotline · Диагностика помещений</title>
<style>body{margin:22px auto;padding:0 20px;max-width:1300px;background:#0b1c20;color:#d4dfd4;font:16px/1.45 Arial}
h1{font-size:23px;color:#ffcb83}section{display:flex;gap:12px;flex-wrap:wrap;align-items:center}
select{max-width:100%;font:16px Arial;color:inherit;background:#203438;border:1px solid #6f9e94;padding:9px}
canvas{background:#152529;max-width:100%;max-height:68vh;display:block;margin:auto}
#stats{color:#8edbc3}#route{color:#ffcb83}pre{white-space:pre-wrap}</style>
<h1>После сигнала / Этажи и доступность</h1>
<section><select id="floor" aria-label="Этаж"></select><select id="goal" aria-label="Цель"></select>
<label><input id="approach" type="checkbox" checked> Подходы 0,8 × 0,8 м</label>
<label><input id="cart" type="checkbox"> Тележка</label></section>
<p id="stats"></p><canvas id="layer" width="1200" height="820"></canvas>
<p id="route"></p><p>Зелёный квадрат — подход, оранжевый — запор, голубая линия — стекло. Перед закрытой дверью нужно действие. Тележка проверяется для обозначенных целей.</p>
<details open><summary>Предыдущие попытки</summary><pre id="log"></pre></details>
<script>const rows=${JSON.stringify(rows).replaceAll('<','\\u003c')};(${render.toString()})();</script></html>`
writeFileSync(out,html)
console.log(key,rows.length,'этажей, целей',rows.reduce((n,r)=>n+(r.stops?.length??0),0))
