import {regions} from './regions.ts'
import {geoOrthographic,geoPath,geoGraticule10,geoDistance,geoContains} from 'd3-geo'
import {countries,locationKey} from './earth.ts'
export function globe(){
 const $=(id:string)=>document.getElementById(id)!
 const dialog=$('earth') as HTMLDialogElement,canvas=$('planet') as HTMLCanvasElement
 const c=canvas.getContext('2d')!,search=$('search') as HTMLInputElement
 const cities:Record<string,[number,number]>={
 Москва:[37.62,55.75],Казань:[49.12,55.79],Новосибирск:[82.92,55.03],Екатеринбург:[60.6,56.84],Минск:[27.56,53.9],Киев:[30.52,50.45],Алматы:[76.93,43.24],Париж:[2.35,48.86],Берлин:[13.4,52.52],Лондон:[-.13,51.51],Мадрид:[-3.7,40.42],Пекин:[116.4,39.9],Дели:[77.21,28.61],Каир:[31.24,30.04],Мехико:[-99.13,19.43],Чикаго:[-87.65,41.88],Бразилиа:[-47.88,-15.79],Канберра:[149.13,-35.28],Токио:[139.69,35.69],Краснодар:[38.98,45.04],Омск:[73.37,54.99],Самара:[50.15,53.2],Уфа:[55.97,54.74],Воронеж:[39.2,51.67],Пермь:[56.25,58],Тюмень:[65.53,57.15],'Санкт-Петербург':[30.35,59.93]}
 for(const name in cities)($('cities') as HTMLDataListElement).append(new Option(name,name))
 let region=localStorage.getItem('district')||'',pending='',point:[number,number]=cities.Москва
 if(region){const coords=regions[region]?region.slice(4):region;const [lat,lon]=coords.split(',').map(Number);if(locationKey(lat,lon)===coords)point=[lon,lat];else region=''}
 let lon=point[0],lat=point[1],scale=275
 const projection=geoOrthographic().translate([300,300]).precision(.5)
 const path=geoPath(projection,c)
 function draw(){
 projection.rotate([-lon,-lat]).scale(scale)
 c.clearRect(0,0,600,600)
 c.beginPath();path({type:'Sphere'});c.fillStyle='#153647';c.fill()
 c.strokeStyle='#45616a';c.lineWidth=.6;c.beginPath();path(geoGraticule10());c.stroke()
 c.beginPath();path(countries);c.fillStyle='#496d60';c.fill();c.strokeStyle='#91ac92';c.stroke()
 c.font='bold 14px Arial'
 for(const [name,q] of Object.entries(cities)){
 if(geoDistance([lon,lat],q)>1.5)continue
 const [x,y]=projection(q)!
 c.fillStyle='#f6ddb0';c.fillRect(x-2,y-2,4,4)
 if(scale>1200||['Москва','Пекин','Каир','Мехико','Канберра'].includes(name)){
 c.lineWidth=3;c.strokeStyle='#152a2c';c.strokeText(name,x+8,y-7);c.fillText(name,x+8,y-7)
 }}
 if(geoDistance([lon,lat],point)<Math.PI/2){
 const [x,y]=projection(point)!
 c.strokeStyle=pending?'#ffb463':'#fa7866';c.lineWidth=3;c.strokeRect(x-9,y-9,18,18)
 }
 }
 function select(q:[number,number]){
 point=q;pending=locationKey(q[1],q[0])
 const osm='osm-'+pending
 if(regions[osm])pending=osm
 $('synthetic').hidden=!regions[pending]
 const city=regions[pending]?.name||Object.keys(cities).find(k=>geoDistance(cities[k],q)<.0008)
 const country=countries.features.find(f=>geoContains(f,q))?.properties?.name
 $('place').textContent=pending?[city,country,regions[pending]?'Улицы OSM':pending].filter(Boolean).join(' · '):'Выберите сушу. Береговая линия упрощена.'
 ;($('accept') as HTMLButtonElement).disabled=!pending
 draw()
 }
 function commit(key:string){
 region=key;localStorage.setItem('district',key)
 $('choose').textContent=key?'◎  '+(regions[key]?.name||key)+'  ·  Сменить район':'◎  Выбрать место на Земле'
 $('info').textContent=(regions[key]?'Улицы OSM · игровые дома':key?'Дома смоделированы':'Учебный район')+' · 1–4 игрока'
 dialog.close()
 }
 for(const [key,r] of Object.entries(regions)){
 const [a,b]=key.slice(4).split(',').map(Number)
 cities[r.name]=[b,a]
 ;($('cities') as HTMLDataListElement).append(new Option(r.name,r.name))
 const button=document.createElement('button')
 button.textContent=r.name
 button.onclick=()=>{search.value=r.name;find()}
 $('real').append(button)
 }
 $('choose').onclick=()=>{dialog.showModal();select(point)}
 $('synthetic').onclick=()=>{if(regions[pending])commit(pending.slice(4))}
 $('accept').onclick=()=>commit(pending)
 $('tutorial').onclick=()=>commit('')
 $('cancel').onclick=()=>dialog.close()
 function find(){
 const value=search.value.trim()
 const name=Object.keys(cities).find(k=>k.toLowerCase()===value.toLowerCase())
 const [a,b]=value.split(/[,\s]+/).map(Number)
 if(!name&&(!Number.isFinite(a+b)||Math.abs(a)>90||Math.abs(b)>180)){
 $('place').textContent='Выберите город из списка или введите широту и долготу'
 ;($('accept') as HTMLButtonElement).disabled=true;return}
 ;[lon,lat]=name?cities[name]:[b,a];scale=950;select([lon,lat])
 }
 search.onchange=find
 search.onkeydown=e=>{if(e.key==='Enter')find()}
 $('find').onclick=find
 let drag:number[]=[]
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,lon,lat]}
 canvas.onpointermove=e=>{
 if(!drag.length)return
 const factor=34377/(canvas.clientWidth*scale)
 lon=drag[2]-(e.clientX-drag[0])*factor
 lat=Math.max(-90,Math.min(90,drag[3]+(e.clientY-drag[1])*factor));draw()
 }
 canvas.onpointerup=e=>{
 const r=canvas.getBoundingClientRect()
 if(drag.length&&Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<5){
 const x=(e.clientX-r.left)*600/r.width,y=(e.clientY-r.top)*600/r.height
 if(Math.hypot(x-300,y-300)<=scale)select(projection.invert!([x,y])!)
 }
 drag=[]
 }
 canvas.onpointercancel=()=>{drag=[]}
 canvas.onwheel=e=>{e.preventDefault();scale=Math.min(30000,Math.max(260,scale*Math.exp(-e.deltaY*.0015)));draw()}
 commit(region)
 return ()=>region
}
