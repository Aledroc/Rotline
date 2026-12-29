import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {stream} from '../worldgen/spatial.ts'
import {buildScene} from '../worldgen/loader.ts'
import {OSM} from '../worldgen/catalog.ts'

const raw=JSON.parse(readFileSync('geo/report.json','utf8'))
const out=process.argv[2]
if(!out)throw Error('Укажите отдельный выходной HTML-файл в папке диагностики')
const data=OSM.flatMap(r=>[r.map,r.fill]).map(header=>{
 const {issues,reasons,choices}=raw[header.id]
 const {map}=buildScene(header.id)
 const details=issues.map(issue=>{
  const plan=map.plans.find(p=>p.id===issue.id||p.id.startsWith(issue.id+'/'))
  const winner=map.plans.find(p=>p.id===issue.by)
  return {...issue,plan:plan?.shape,winner:winner?.shape}
 })
 const trials=Object.entries(choices).map(([id,line])=>{
  const log=[...line].map((digit,i)=>{
   const random=stream(header.seed,'footprint',id,i)
   const shift=i?[random(),random()].map(v=>Math.round((v-.5)*1500)/100):[0,0]
   return [i+1,shift[0],shift[1],Math.round((1-i*.034)*1000)/10,reasons[parseInt(digit,36)]||'Принято']
  })
  return {id,log,plan:map.plans.find(p=>p.id.startsWith(id+'@'))?.shape}
 })
 return {header,details,trials}
})
function render(){
 const $=id=>document.getElementById(id)
 const c=$('layer').getContext('2d')
 for(const d of data)$('region').add(new Option(d.header.name+' · '+d.header.mode,$('region').length))
 function refresh(){
  const {details,trials} = data[$('region').selectedIndex]
  const list=$('mode').selectedIndex?trials:details
  $('entry').replaceChildren()
  for(const [i,t] of list.entries())$('entry').add(new Option(t.id+' · '+(t.cause||t.log.at(-1)[4]),i))
  $('summary').textContent=details.length+' замечаний · '+trials.length+' участков'
  $('entry').onchange=()=>{
   c.fillStyle='#122329';c.fillRect(0,0,700,600)
   const t=list[$('entry').selectedIndex]
   if(!t){$('log').textContent='Нет записей в этом режиме';return}
   $('log').textContent=t.log?'№   ΔX%   ΔY%   Масштаб%    Решение\n'+t.log.map(v=>v.join('   ')).join('\n'):
    [t.id,t.cause,t.by&&'Владелец · '+t.by,t.area&&'Площадь · '+t.area.toFixed(3)+' м²'].filter(Boolean).join('\n')
   const polygons=[[t.winner,'#657c80'],[t.plan,'#71c6a9'],...(t.conflict||[]).map(shape=>[shape,'#f96953'])].filter(v=>v[0])
   if(!polygons.length){c.fillStyle='#c1d9cb';c.font='18px Arial';c.fillText('Нет опубликованной геометрии',24,42);return}
   const points=polygons.flatMap(([p])=>p.flat())
   const X=points.map(p=>p[0]),Y=points.map(p=>p[1])
   const left=Math.min(...X),bottom=Math.min(...Y),right=Math.max(...X),top=Math.max(...Y)
   const k=Math.min(620/(right-left||1),520/(top-bottom||1))
   for(const [p,colour] of polygons){
    c.fillStyle=colour;c.strokeStyle='#e2d9be';c.lineWidth=1;c.beginPath()
    for(const ring of p){
     for(const [i,[x,y]] of ring.entries())c[i?'lineTo':'moveTo'](350+(x-(right+left)/2)*k,300-(y-(top+bottom)/2)*k)
     c.closePath()
    }
    c.fill('evenodd');c.stroke()
   }
  }
  $('entry').onchange()
 }
 $('region').onchange=$('mode').onchange=refresh
 refresh()
}
const html='<!doctype html><html lang="ru"><meta charset="utf-8"><title>Rotline · проверка геометрии</title>'+
 '<style>body{background:#0b171c;color:#deeadf;font:16px Arial;max-width:1180px;margin:32px auto}select{font:inherit;max-width:100%;margin:8px 0;padding:10px;background:#1b3336;color:#ffca91}main{display:flex;flex-wrap:wrap;gap:24px}a{color:#8fddc3}pre{white-space:pre-wrap;max-width:450px;line-height:1.55}canvas{max-width:100%;height:auto}</style>'+
 '<h1>Проверка генерации района</h1><select id="region" aria-label="Район"></select> <select id="mode" aria-label="Режим"><option>Диагностика</option><option>Попытки размещения</option></select> <select id="entry" aria-label="Объект"></select><p id="summary"></p>'+
 '<main><canvas id="layer" width="700" height="600"></canvas><pre id="log"></pre></main><p>Красный — вычтенная площадь. Зелёный — итоговый контур. Серый — приоритетный корпус.</p>'+
 '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors · ODbL 1.0</a><script>const data='+
 JSON.stringify(data).replaceAll('<','\\u003c')+';('+render.toString()+')()</script></html>'
writeFileSync(resolve(out),html,{flag:'wx'})
console.log('Готово',resolve(out),data.map(d=>[d.header.id,d.details.length,d.trials.length]))
