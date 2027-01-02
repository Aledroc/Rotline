import {geoOrthographic,geoPath,geoGraticule10,geoDistance,geoContains} from 'd3-geo'
import {countries,locationKey,legacyLocationKey,nearestLand} from './earth.ts'
import {regions} from './regions.ts'
import {OSM,known,identify,TRAINING,terrainNames,provisional} from './worldgen/catalog.ts'
import {citiesList,findPlaces,caption,coordinates,type LonLat} from './worldgen/places.ts'
import {paintPreview,previewPoint,clampPreviewCentre,panPreview} from './cartography.ts'
import {chooseLanding,landingKey,readLanding,type LandingPreview,type LandingTarget} from './worldgen/landing.ts'
import type {XY} from './worldgen/spatial.ts'
import {previewRequests} from './worldgen/preview-request.ts'
import {cityMap} from './hud/city-map.ts'
import {cityValid,type CityView} from './worldgen/city-tiles.ts'
import {cityAutoZoom} from './worldgen/city-auto.ts'
import {projector} from './worldgen/geo.ts'
import {previewPollMs,previewTotalMs} from './worldgen/preview-jobs.ts'
import {newId} from './uuid.ts'

const keyPoint=(key:string):LonLat|undefined=>{
 if(key===TRAINING)return
 const spot=identify(key)
 if(spot&&(spot.mapped||locationKey(spot.lat,spot.lon)+'~'+spot.terrain===key))return [spot.lon,spot.lat]
 const value=Object.hasOwn(regions,key)?key.slice(4):key
 const p=coordinates(value)
 if(p&&(locationKey(p[1],p[0])===value||legacyLocationKey(p[1],p[0])===value))return p
}

export function globe(){
 const $=(id:string)=>document.getElementById(id)!
 const selectBox=(id:string)=>$(id) as HTMLSelectElement
 const mode=selectBox('mode'),terrain=selectBox('terrain'),pins=selectBox('pinlist')
 const dialog=$('earth') as HTMLDialogElement,canvas=$('planet') as HTMLCanvasElement
 const c=canvas.getContext('2d')!,search=$('search') as HTMLInputElement
 const accept=$('accept') as HTMLButtonElement,notice=$('notice')
 const nativeHelp='Колесо — масштаб до дома, перетаскивание — перемещение. За краем — соседний район. На карте ← → выбирают здание, Home возвращает обычный старт.'
 const help='Вращайте глобус мышью. Колесо меняет масштаб. Выберите точку на суше или найдите её по названию.'
 const option=(name:string,key:string)=>{
  const opt=document.createElement('option')
  opt.textContent=name;opt.value=key
  return opt
 }
 for(const name of new Set(citiesList.map(p=>p.name)))$('cities').append(option(name,name))
 for(const value of provisional)terrain.append(option('Модель · '+terrainNames[value],value))
 let region=localStorage.getItem('district')||'',pending=''
 if(region!==TRAINING&&!keyPoint(region))region=''
 let point:LonLat=keyPoint(region)??[37.62,55.75]
 let [lon,lat]=point,scale=275,quarter=0,zoom=1
 let overview:LandingPreview|undefined,chosenLanding:LandingTarget|undefined
 let centre:XY={x:1024,y:1024}
 const projection=geoOrthographic().translate([300,300]).precision(.5)
 const path=geoPath(projection,c)
 const grid=geoGraticule10()
 let lastCity:CityView|undefined,automatic=''
 let adjacent:{key:string,point:LonLat,zoom:number,quarter:number,cityZoom:number}|undefined
 const failedAuto=new Set<string>()
 let entering='',downloadKey=''
 const fast=$('fastSpawn') as HTMLButtonElement
 function launch(){
  if(!pending||!dialog.open||accept.disabled)return
  entering=''
  dialog.dataset.enter='1'
  dialog.addEventListener('close',()=>{delete dialog.dataset.enter;$('enter').click()},{once:true})
  accept.click()
 }
 fast.onclick=()=>{
  if(!pending||!dialog.open)return
  if(!accept.disabled){launch();return}
  if(entering){entering='';fast.textContent='Войти по карте OSM →';return}
  entering=pending;fast.textContent='Отменить вход после загрузки'
  if(previewTimer!==undefined){clearTimeout(previewTimer);previewTimer=undefined}
  void preview(pending,true)
 }
 const nativeCityKey=(q:LonLat)=>{const k=locationKey(q[1],q[0]);if(!k)return ''
  for(const [lat,lon] of [[48.505,44.4741],[48.712,44.498]]){
   if(Math.abs(q[1]-lat)>.01||Math.abs(q[0]-lon)>.015)continue
   const p=projector({lat,lon}).project({lat:q[1],lon:q[0]})
   if(Math.max(Math.abs(p.x-1024),Math.abs(p.y-1024))<=950)return 'osm-'+lat+','+lon+'~map'
  }
  return 'osm-'+k+'~map'}
 const city=cityMap(q=>{city.marker(q);select(q,'',true,true)},()=>{point=city.view().point;[lon,lat]=point;scale=950;lastCity=undefined;city.hide();canvas.hidden=false;clear();draw()},cityMoved,citySettled)
 function cityMoved(v:CityView){
  if(adjacent&&(nativeCityKey(v.point)!==adjacent.key||v.zoom!==adjacent.cityZoom))adjacent=undefined
  if(!pending)return
  const key=nativeCityKey(v.point)
  if(key===pending&&locationKey(point[1],point[0])===locationKey(v.point[1],v.point[0])&&(!automatic||v.zoom>=cityAutoZoom))return
  // An old selected/importing world must not replace the viewport after the
  // user has moved to a different centre. Existing request abort/sequence.
  clear(true);city.marker();$('place').textContent='Карта города';$('details').textContent='Выберите точку или приблизьте карту: район 2 × 2 км загрузится автоматически после остановки.';$('zoomDistrict').textContent='Загрузить район в центре карты'
 }
 function citySettled(v:CityView){
  if(!dialog.open||!city.shown()||v.zoom<cityAutoZoom)return
  const key=nativeCityKey(v.point)
  if(!key){$('details').textContent='Центр обзорной карты не подтверждён как суша. Переместите карту или выберите точку на суше.';return}
  if(key===pending||failedAuto.has(key))return
  select(v.point,'',true,true)
  if(pending===key)automatic=key
 }
 function draw(){
  if(city.shown())return
  if(overview){paintPreview(c,overview,quarter,zoom,centre,chosenLanding);return}
  projection.rotate([-lon,-lat]).scale(scale)
  c.clearRect(0,0,600,600)
  const ocean=c.createRadialGradient(216,150,0,300,300,scale)
  ocean.addColorStop(0,'#1b4755');ocean.addColorStop(1,'#0b2637')
  c.beginPath();path({type:'Sphere'});c.fillStyle=ocean;c.fill();c.strokeStyle='#66adab';c.lineWidth=1.5;c.stroke()
  c.strokeStyle='#4b6d7333';c.lineWidth=1;c.beginPath();path(grid);c.stroke()
  c.beginPath();path(countries);c.fillStyle='#476e60';c.fill();c.strokeStyle='#94ae92';c.lineWidth=.85;c.stroke()
  const labels:number[][]=[]
  c.font='bold 14px Arial'
  for(const [i,town] of citiesList.entries()){
   const q=town.point
   if(geoDistance([lon,lat],q)>1.5)continue
   const [x,y]=projection(q)!
   if(x<0||y<0||x>600||y>600)continue
   if(scale>1200||i<80){c.fillStyle='#f6ddb0';c.fillRect(x-1.6,y-1.6,3.2,3.2)}
   if(scale<780&&i>38||x<24||y<26||x>515||y>570||
    labels.some(([u,v])=>Math.abs(u-x)<105&&Math.abs(v-y)<34))continue
   labels.push([x,y])
   c.fillStyle='#f6ddb0';c.lineWidth=3;c.strokeStyle='#152a2c'
   c.strokeText(town.name,x+7,y-7);c.fillText(town.name,x+7,y-7)
  }
  if(geoDistance([lon,lat],point)<Math.PI/2){
   const [x,y]=projection(point)!
   c.strokeStyle=pending?'#ffb463':'#fa7866';c.lineWidth=3;c.strokeRect(x-9,y-9,18,18)
   c.strokeStyle='#102120';c.lineWidth=1;c.strokeRect(x-11,y-11,22,22)
  }
 }
 function setPreview(view?:LandingPreview){
  overview=view
  if(view&&city.shown()){lastCity=city.view();city.hide()}
  canvas.hidden=city.shown();dialog.classList.toggle('cityBrowsing',city.shown())
  canvas.tabIndex=view?.landings.length?0:-1
  $('browseCity').hidden=!!view||city.shown()
  $('previewButtons').hidden=!view
  $('backEarth').textContent=view?.header.kind==='osm'?'К карте города':'К глобусу'
  $('zoomDistrict').hidden=!!view||!pending&&!city.shown()
  $('mapHelp').textContent=view?nativeHelp:city.shown()?'Перемещайтесь по городу мышью или пальцем. При достаточном приближении район 2 × 2 км загрузится автоматически после остановки. Нажмите точку или Enter для немедленного выбора.':help;
  $('landingStatus').hidden=!view
  const link=$('osmSourceLink') as HTMLAnchorElement;link.hidden=!view||view.header.kind!=='osm'||!!view.header.testFixture
  if(view&&view.header.kind==='osm'&&!view.header.testFixture)link.href='https://www.openstreetmap.org/#map=15/'+view.header.lat+'/'+view.header.lon
  canvas.style.cursor=view?'crosshair':'grab'
  draw()
 }
 let request=0
 const cache=new Map<string,LandingPreview>()
 let previewTimer:number|undefined
 const previews=previewRequests()
 function cancelPreview(){if(previewTimer!==undefined){clearTimeout(previewTimer);previewTimer=undefined}previews.cancel()}
 function landingStatus(){
  const status=$('landingStatus'),v=chosenLanding
  const source={tag:'этажность OSM',height:'оценка по высоте',default:'этажность неизвестна',mixed:'смешанные сведения',snapshot:'этажи в снимке',model:'модель'}
  status.textContent=v?'Точка высадки · '+v.label+' · '+v.levels+' эт. ('+source[v.levelSource]+') · '+(overview?.header.testFixture?'ТЕСТОВАЯ карта':overview?.header.vector&&!v.id.startsWith('game/')?'OpenFreeMap · контур OSM':overview?.header.kind==='osm'&&!v.id.startsWith('game/')?'Снимок OSM':'Игровая модель'):'Выберите здание или войдите с обычной точки.'
 }
 function loadedPreview(data:LandingPreview){
  failedAuto.delete(data.header.id);automatic=''
  if(data.header.kind==='osm'&&identify(pending)?.dynamic){
   $('fastSpawn').textContent='Войти в район OSM →'
   const h=data.header
   $('details').textContent=[h.vector?'OpenFreeMap · упрощённые контуры OSM · '+h.date.slice(0,10):h.testFixture?'ТЕСТОВАЯ карта, не география города':'Снимок OSM '+h.date+' · география района',h.modeled?'Контуров OSM — '+(h.count-h.modeled)+' · игровой лагерь — '+h.modeled+' здания':'Контуров '+h.count+' · назначения известны у '+h.coverage+'%','Интерьеры, население и игровой сценарий смоделированы.'].join('\n')
   accept.disabled=false;accept.textContent='Выбрать район →';$('queue').hidden=true
  }
  const next=adjacent?.key===data.header.id?adjacent:undefined;adjacent=undefined
  if(next){
   // Recentre on the exact released geographic point, not just its rounded
   // district key. Old saved/committed locations are untouched until accept.
   chosenLanding=undefined;zoom=next.zoom;quarter=next.quarter
   centre=clampPreviewCentre(projector(data.header).project({lat:next.point[1],lon:next.point[0]}),zoom)
  }else{
   const previous=readLanding(localStorage,pending)
   chosenLanding=data.landings.find(v=>v.id===previous?.id)
   zoom=chosenLanding?16:1
   centre=clampPreviewCentre(chosenLanding?.near??{x:1024,y:1024},zoom)
  }
  if(data.header.kind==='osm'&&identify(pending)?.dynamic&&!next&&(!chosenLanding||point[1]!==data.header.lat||point[0]!==data.header.lon)){
   const target=projector(data.header).project({lat:point[1],lon:point[0]})
   chosenLanding=chooseLanding(data,target)
   if(chosenLanding?.id.startsWith('game/'))chosenLanding=undefined
   let nearest=chosenLanding?0:150
   for(const v of data.landings){
    if(v.id.startsWith('game/'))continue
    const d=Math.hypot(target.x-v.near.x,target.y-v.near.y)
    if(d<nearest){chosenLanding=v;nearest=d}
   }
   if(chosenLanding){centre={...chosenLanding.near};zoom=4}
  }
  if(entering===pending&&dialog.open){launch();return}
  setPreview(data);landingStatus()
 }
 function queuePreview(key:string){if(previewTimer!==undefined)window.clearTimeout(previewTimer);previewTimer=window.setTimeout(()=>{previewTimer=undefined;if(pending===key)void preview(key)},220)}
 async function preview(key:string,explicit=false,original=false){
  if(!dialog.open||pending!==key)return
  const loaded=cache.get(key)
  if(loaded){cancelPreview();loadedPreview(loaded);return}
  const dynamic=!!identify(key)?.dynamic
  const work=previews.begin(key,dynamic?previewTotalMs:undefined)
  if(!work)return
  const seq=++request
  $('zoomDistrict').hidden=true
  if(dynamic){
   recovery(false)
   accept.disabled=true;accept.textContent='Загрузка OSM…'
   $('details').textContent='Запрашиваем дороги и здания OpenStreetMap для района 2 × 2 км.'
  }
  $('mapHelp').textContent='Загружаем контуры и дороги…'
  // Opt in only for dynamic real districts. The legacy direct GET still
  // works for operators and local known maps. Short 202 polls never start
  // another import for the same selected key/ticket.
  let url='/region-preview?region='+encodeURIComponent(key)+(dynamic?(original?'&preview=':'&area=check&preview=')+newId():'')
  let released=false
  const release=()=>{if(dynamic&&!released){released=true;void fetch(url,{method:'DELETE',keepalive:true,cache:'no-store'}).catch(()=>{})}}
  if(dynamic)work.signal.addEventListener('abort',release,{once:true})
  const pause=(ms:number)=>new Promise<void>((resolve,reject)=>{
   if(work.signal.aborted){reject(new DOMException('Отменено','AbortError'));return}
   const abort=()=>{clearTimeout(timer);reject(new DOMException('Отменено','AbortError'))}
   const timer=setTimeout(()=>{work.signal.removeEventListener('abort',abort);resolve()},ms)
   work.signal.addEventListener('abort',abort,{once:true})
  })
  let downloading=!original&&explicit&&downloadKey===key
  const reportDownload=()=>{$('details').textContent='Сервер загружает район OpenFreeMap и готовит вход. Контуры OSM упрощены.'}
  if(downloading)reportDownload()
  let alternate=false
  try{
   for(;;){
    const readUrl=downloading?url.replace('&area=check&','&area=download&'):url
    const res=await fetch(readUrl,{signal:work.signal,headers:{Accept:'application/json',...(downloading?{'X-Rotline-Area':'download'}:{})},...(dynamic?{cache:'no-store'}:{})})
    if(res.status===405&&!alternate){alternate=true;url='/api'+url;continue}
    if(res.status===405)throw Error('Оба адреса карты отклонили GET (405). Проверьте версию игрового сервера и маршруты прокси.')
    if(!res.ok){const body=await res.json().catch(()=>({}));throw Error(typeof body.error==='string'?body.error:'Предпросмотр недоступен · HTTP '+res.status) }
    const body=await res.json().catch(()=>{
     if(work.signal.aborted)throw work.signal.reason
     if(!alternate)return undefined
     throw Error(res.headers.get('content-type')?.includes('html')?'Вместо карты сервер вернул страницу HTML. Проверьте адрес игрового сервера.':'Сервер вернул неполные данные карты. Повторите вход.')
    })
    // Some hosts serve the SPA shell on unrecognised routes. Retry once
    // with the same ticket and method, never upgrade a browse to a download.
    if(body===undefined){alternate=true;url='/api'+url;continue}
    if(dynamic&&res.status===202){
     const state=body
     if(state?.status!=='queued'&&state?.status!=='building')throw Error('Сервер вернул неизвестный статус подготовки OSM.')
     if(seq!==request||pending!==key||!previews.current(work)||work.signal.aborted)return
     const waiting=state.status==='queued'
     $('mapHelp').textContent=waiting?'Район в очереди · сервер ещё не начал этот запрос.':'Сервер готовит район · ожидаем дороги и здания выбранной точки.'
     $('details').textContent=waiting?'Другой район уже загружается. Этот район 2 × 2 км начнётся автоматически, когда освободится очередь.':'Сервер получает или собирает реальные данные OpenStreetMap для района 2 × 2 км.'
     await pause(Math.max(1000,Math.min(3000,Number(state.retryMs)||previewPollMs)));continue
    }
    const data:LandingPreview=body
    if(data&&typeof data==='object'&&'download' in data&&data.download===true&&!downloading){
     if(seq!==request||pending!==key||!dialog.open||work.signal.aborted)return
     if(entering===key||explicit){
      downloading=true
      reportDownload()
      continue
     }
     $('details').textContent='OpenFreeMap · район 2 × 2 км. Упрощённые контуры OSM сохранятся на сервере.'
     $('mapHelp').textContent='Можно войти сразу или сначала выбрать здание.'
     downloadKey=key
     fast.textContent='Скачать район и войти →'
     accept.textContent='Выбрать район →'
     $('zoomDistrict').hidden=false
     $('zoomDistrict').textContent='Скачать карту и выбрать дом'
     return
    }
    if(data?.header?.id!==key||dynamic&&data.header.kind!=='osm'||!Array.isArray(data.landings))throw Error('Ответ не соответствует выбранному району.')
    if(seq===request&&pending===key&&previews.current(work)&&!work.signal.aborted){cache.set(key,data);if(cache.size>3)cache.delete(cache.keys().next().value!);loadedPreview(data)}
    break
   }
  }catch(error){if(seq===request&&pending===key&&previews.current(work)){
   entering='';fast.textContent='Повторить и войти по OSM →'
   $('zoomDistrict').hidden=false
   $('zoomDistrict').textContent=city.shown()?'Загрузить район в центре карты':'Повторить загрузку'
   $('mapHelp').textContent=work.timedOut?'Сервер слишком долго готовит район. Повторите загрузку или выберите готовый снимок.':error instanceof Error?error.message:'Предпросмотр недоступен.'
   if(identify(key)?.dynamic){
    accept.disabled=true;accept.textContent='Выбрать район →'
    $('details').textContent='Карта OSM недоступна. '+$('mapHelp').textContent
    $('details').textContent+=downloading?'\nМожно запросить исходные данные через Overpass.':'\nПовторите вход в выбранной точке.'
    $('retryDistrict').textContent=downloading?'Запросить исходные данные OSM':'Повторить загрузку OSM'
    recovery(true)
   }
  if(automatic===key){failedAuto.add(key);while(failedAuto.size>8)failedAuto.delete(failedAuto.values().next().value!);automatic=''}
  }}finally{work.signal.removeEventListener('abort',release);release();previews.finish(work)}
 }
 function display(key:string){
  if(key===TRAINING)return 'Зелёная лампа'
  if(!key)return 'Учебный архив'
  const q=keyPoint(key)
  const spot=identify(key)
  const name=known(key)?.name||regions[key]?.name||(q&&citiesList.find(p=>geoDistance(p.point,q)<.00015)?.name)
  return [name||(q&&[q[1],q[0]].join(', ')),!spot?'Архив':spot.mapped?key.endsWith('~fill')?'OSM + модель':'OSM':terrainNames[spot.terrain]].join(' · ')
 }
 let saved:string[]=[]
 try{
  const list=JSON.parse(localStorage.getItem('pins')||'[]')
  if(Array.isArray(list))saved=list.filter(k=>typeof k==='string'&&keyPoint(k)).slice(0,50)
 }catch{saved=[]} // Ignore a malformed bookmark list without touching saved worlds.
 function pinList(){
  pins.replaceChildren(option('Сохранённые точки · '+saved.length,''),...saved.map(k=>option(display(k),k)))
  pins.hidden=!saved.length
  $('pin').textContent=saved.includes(pending)?'Убрать точку':'Сохранить'
 }
 function recovery(visible:boolean){
  $('retryDistrict').hidden=!visible
  const snapshots=$('real')
  if(visible)$('retryDistrict').after(snapshots)
  else $('pinlist').before(snapshots)
 }
 function clear(keepCity=false){
  downloadKey=''
  request++;cancelPreview();automatic=''
  if(!keepCity){city.hide();lastCity=undefined;adjacent=undefined}
  $('zoomDistrict').textContent=keepCity?'Загрузить выбранный район 2 × 2 км':'Приблизить район до домов'
  recovery(false);accept.textContent='Выбрать район →'
  entering='';fast.hidden=true
  pending='';notice.textContent='';$('details').textContent=''
  $('choices').replaceChildren()
  $('shore').hidden=mode.hidden=terrain.hidden=$('pointTools').hidden=accept.disabled=true
  setPreview()
 }
 function select(q:LonLat,intent='',showDistrict=true,keepCity=false){
  clear(keepCity)
  if(keepCity)city.marker(q)
  point=q;quarter=0;zoom=1;chosenLanding=undefined;centre={x:1024,y:1024}
  const coords=locationKey(q[1],q[0])
  if(!coords){
   adjacent=undefined
   $('place').textContent='На этой точке вода'
   $('details').textContent='Береговая линия упрощена. Выберите другую точку или подтвердите переход на сушу.'
   const coast=nearestLand(q[1],q[0])
   if(coast){
    const button=$('shore')
    button.hidden=false
    button.textContent='К ближайшему берегу · ≈ '+coast.km.toLocaleString('ru')+' км'
    button.onclick=()=>focus(coordinates(coast.key)!)
   }
   draw();return
  }
  const exact=OSM.find(r=>r.map.seed==='osm-'+coords)
  const intentSpot=identify(intent)
  const mapped=!intentSpot||intentSpot.mapped
  if(!intent||!intentSpot){
   mode.value='map'
   terrain.value=Math.abs(q[1])>=66.5?'polar':citiesList.some(p=>geoDistance(p.point,q)<.0018)?'city':'rural'
  }else if(intentSpot.mapped)mode.value=known(intent)?.mode??'map'
  else terrain.value=intentSpot.terrain
  pending=mapped?(exact?exact[mode.value==='fill'?'fill':'map'].id:intentSpot?intent:nativeCityKey(q)):coords+'~'+terrain.value
  if(adjacent&&adjacent.key!==pending)adjacent=undefined
  const header=known(pending),dynamic=!!identify(pending)?.dynamic
  const town=citiesList.find(p=>geoDistance(p.point,q)<.00015)
  const country=town?.country||countries.features.find(f=>geoContains(f,q))?.properties?.name
  $('place').textContent=[header?.name||town?.name||coords,country].filter(Boolean).join(' · ')
  mode.hidden=terrain.hidden=$('queue').hidden=true
  $('pointTools').hidden=false;accept.disabled=dynamic
  if(header){
   $('details').textContent=[
    'Снимок '+header.date+' · '+terrainNames[header.terrain]+' · дороги OSM',
    'Контуров '+header.count+' · назначение известно у '+header.coverage+'% · мед. объектов '+header.medical,
    header.modeled?'Смоделировано ещё '+header.modeled+' зданий.':'Пустые участки сохранены.',
    (header.medical?'':'Медпункт вымышлен. ')+'Входы и обстановка игровые.'
   ].join('\n')
  }else if(dynamic){
   $('details').textContent='Реальная карта OpenStreetMap · район 2 × 2 км. Загрузка по запросу. Вход после готовности карты.'
  }else{
   const remote=['island','forest','polar'].includes(terrain.value)
   $('details').textContent='Отдельная игровая модель.'+(remote?'\nПолевой старт без уличной сети.':'\nДома и дороги смоделированы.')+' Новое сохранение.'
  }
  fast.hidden=!mapped
  fast.textContent='Войти по карте OSM →'
  if(showDistrict)queuePreview(pending)
  $('zoomDistrict').hidden=false;pinList();draw()
 }
 function focus(q:LonLat,key=''){
  ;[lon,lat]=q;scale=950;select(q,key)
 }
 function browse(q:LonLat,name='',z=12){
  if(!cityValid(q)){clear();$('place').textContent='Обзорная городская карта недоступна на этой широте';$('details').textContent='Проекция плиток заканчивается у 85°. Выберите точку на глобусе или введите координаты для настоящего района.';draw();return}
  clear();point=q;[lon,lat]=q;scale=950
  city.show(q,z);setPreview();city.focus()
  $('place').textContent=name||'Карта города';$('details').textContent='Обзор OpenStreetMap для навигации. Приблизьтесь к району: после остановки сервер загрузит отдельную игровую область 2 × 2 км. Можно также нажать точку или выбрать центр вручную.'
  $('zoomDistrict').hidden=false;$('zoomDistrict').textContent='Загрузить район в центре карты';accept.disabled=true
 }
 function neighbouring(wanted:XY){
  if(overview?.header.kind!=='osm')return false
  const geo=projector(overview.header).unproject(wanted),q:LonLat=[geo.lon,geo.lat],key=nativeCityKey(q)
  if(!key||!cityValid(q)){
   $('mapHelp').textContent='За краем нет подтверждённой точки городской карты. Переместитесь к другому участку или откройте глобус.'
   return false
  }
  if(key===nativeCityKey([overview.header.lon,overview.header.lat]))return false
  const next={key,point:q,zoom,quarter,cityZoom:Math.max(cityAutoZoom,lastCity?.zoom??cityAutoZoom)}
  // Only a deliberate overscroll release can schedule from a fresh city
  // show. Back/resize and entering the preview never schedule another import.
  browse(q,'Соседний район',next.cityZoom);adjacent=next;failedAuto.delete(key)
  $('details').textContent='Загружаем соседний район 2 × 2 км. Точка прежнего мира сохранится до подтверждения нового.'
  city.settle();return true
 }
 function commit(key:string){
  const archive=localStorage.getItem('archivedDistrict')
  if(region&&!identify(region)&&region!==key)localStorage.setItem('archivedDistrict',region)
  const old=region&&!identify(region)?region:archive
  $('archive').hidden=!old||!keyPoint(old)||old===key
  if(old&&keyPoint(old)){
   $('archive').textContent='Вернуться · '+display(old)
   $('archive').onclick=()=>commit(old)
  }
  region=key;localStorage.setItem('district',key)
  localStorage.setItem('districtLabel',display(key))
  $('choose').textContent=key?'◎  '+display(key)+'  ·  Сменить район':'◎  Выбрать место на Земле'
  const landing=readLanding(localStorage,key);if(landing)$('choose').textContent+=' · '+landing.label
  const h=known(key)
  $('info').textContent=(h?'Снимок '+h.date+' · здания '+h.count:key===TRAINING?'Учебный район · два этажа':key?identify(key)?.dynamic?'Реальный район OSM':identify(key)?'Предварительная модель':'Архивный район':'Учебный район')+' · Совместный мир'
  if(dialog.open)dialog.close()
 }
 async function publish(operation:'store'|'queue'){
  const key=pending
  if(!key)return
  try{
   const res=await fetch('/world-point',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key,operation})})
   if(!res.ok)throw Error()
   const result=await res.json()
   if(pending!==key)return
   if(result.queued){notice.textContent='Точка добавлена в очередь импорта этого сервера.';return}
   let copied=false
   try{await navigator.clipboard.writeText(result.code);copied=true}catch{copied=false} // The selectable text is also the fallback when clipboard access is off.
   if(pending===key)notice.textContent=(copied?'Скопировано · ':'Код мира · ')+result.code+'\nКод показывает место на этом сервере.'
  }catch{if(pending===key)notice.textContent='Сервер отклонил запрос. Повторите позже.'}
 }
 function choose(p:typeof citiesList[number]){search.value=p.name;if(p.name==='Волгоград')focus([44.498,48.712]);else browse(p.point,p.name)}
 function find(){
  const value=search.value.trim()
  const coord=coordinates(value)
  if(coord){focus(coord);return}
  const towns=findPlaces(value)
  if(towns.length===1){choose(towns[0]);return}
  clear()
  if(towns.length){
   $('place').textContent='Уточните место'
   for(const p of towns){
    const button=document.createElement('button')
    button.textContent=caption(p);button.onclick=()=>choose(p)
    $('choices').append(button)
   }
  }else if(/^R\d+-[A-Z0-9]{7}-[A-Z0-9]{7}$/i.test(value)){
   const seq=++request
   $('place').textContent='Поиск по коду…'
   fetch('/world-point?code='+value.toUpperCase()).then(resp=>resp.json()).then(({key})=>{
    if(seq!==request)return
    if(!key||!keyPoint(key))throw Error()
    focus(keyPoint(key)!,key)
   }).catch(()=>{if(seq===request)$('place').textContent='Этот код мира на сервере не найден'})
  }else $('place').textContent='Укажите город, широту и долготу (55.75, 37.62) или код мира'
 }
 for(const area of OSM){
  const button=document.createElement('button')
  button.textContent=area.map.name
  button.onclick=()=>{
   search.value=area.map.name
   focus([area.map.lon,area.map.lat],area.map.id)
   accept.focus()
  }
  $('real').append(button)
 }
 for(const [name,q] of [['Краснодар',[38.98,45.04]],['Волгоград',[44.498,48.712]],['Волгоград · юг',[44.4741,48.505]]] as [string,LonLat][]){
  const button=document.createElement('button');button.textContent=name
  button.onclick=()=>{search.value=name;focus(q);canvas.focus()}
  $('real').append(button)
 }
 $('pin').onclick=()=>{
  if(!pending)return
  saved=saved.includes(pending)?saved.filter(k=>k!==pending):[pending,...saved].slice(0,50)
  localStorage.setItem('pins',JSON.stringify(saved))
  pinList()
 }
 pins.onchange=()=>{if(pins.value)focus(keyPoint(pins.value)!,pins.value)}
 $('copyCode').onclick=()=>publish('store')
 $('queue').onclick=()=>publish('queue')
 $('choose').onclick=()=>{
  dialog.showModal();dialog.scrollTop=0;search.value='';region=localStorage.getItem('district')||region
  point=keyPoint(region)??point
  ;[lon,lat]=point;select(point,region===TRAINING?'':region,!!identify(region)?.dynamic)
 }
 $('browseCity').onclick=()=>browse(point)
 $('backEarth').onclick=()=>{
  if(overview?.header.kind==='osm'){const prior=lastCity;const q:LonLat=prior?.point??[overview.header.lon,overview.header.lat];browse(q,'',prior?.zoom??15);return}
  request++;cancelPreview();setPreview()
 }
 $('retryDistrict').onclick=()=>{if(pending)void preview(pending,true,true)}
 $('zoomDistrict').onclick=()=>{if(previewTimer!==undefined)window.clearTimeout(previewTimer);if(pending)void preview(pending,true);else if(city.shown())city.selectCentre()}
 $('turnPreview').onclick=()=>{quarter=(quarter+1)%4;draw()}
 mode.onchange=()=>select(point,pending.split('~')[0]+'~'+mode.value)
 terrain.onchange=()=>select(point,pending.split('~')[0]+'~'+terrain.value)
 accept.onclick=()=>{if(pending){if(chosenLanding)localStorage.setItem(landingKey(pending),JSON.stringify({id:chosenLanding.id,label:chosenLanding.label}));else localStorage.removeItem(landingKey(pending));commit(pending)}}
 $('tutorial').onclick=()=>commit(TRAINING)
 $('legacyTutorial').onclick=()=>commit('')
 $('cancel').onclick=()=>dialog.close()
 search.oninput=()=>{
  // Invalidate both the displayed selection and any in-flight world code.
  if(pending||city.shown()||!$('shore').hidden||$('choices').childElementCount)clear()
  else request++
  $('place').textContent='Введите место и нажмите «Найти»'
 }
 search.onkeydown=e=>{
  if(e.key!=='Enter'||e.isComposing)return
  e.preventDefault()
  if(!e.repeat)find()
 }
 $('find').onclick=find
 canvas.setAttribute('aria-describedby','mapHelp landingStatus')
 canvas.onkeydown=e=>{
  if(!overview||e.altKey||e.ctrlKey||e.metaKey)return
  const list=overview.landings
  if(!list.length||!['ArrowLeft','ArrowRight','Home'].includes(e.key))return
  e.preventDefault()
  const step=e.key==='ArrowRight'?1:-1
  const index=chosenLanding?list.indexOf(chosenLanding):step===1?-1:0
  chosenLanding=e.key==='Home'?undefined:list[(index+step+list.length)%list.length]
  zoom=chosenLanding?16:1
  centre=clampPreviewCentre(chosenLanding?.near??{x:1024,y:1024},zoom)
  landingStatus()
  draw()
 }
 const canvasPoint=(e:{clientX:number,clientY:number})=>{const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left-canvas.clientLeft)*600/Math.max(1,canvas.clientWidth),y:(e.clientY-r.top-canvas.clientTop)*600/Math.max(1,canvas.clientHeight)}}
 type CanvasDrag={id:number,x:number,y:number,width:number,height:number,origin:XY,native:boolean,moved:boolean}
 let drag:CanvasDrag|undefined
 const restoreHelp=()=>{if(overview)$('mapHelp').textContent=nativeHelp}
 function cancelDrag(){drag=undefined;restoreHelp()}
 function dragPan(e:PointerEvent,d:CanvasDrag){
  return panPreview(d.origin,(e.clientX-d.x)*600/d.width,(e.clientY-d.y)*600/d.height,quarter,zoom)
 }
 canvas.onpointerdown=e=>{
  if(e.button!==0||drag||!e.isPrimary)return
  canvas.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,width:Math.max(1,canvas.clientWidth),height:Math.max(1,canvas.clientHeight),origin:overview?{...centre}:{x:lon,y:lat},native:!!overview,moved:false}
 }
 canvas.onpointermove=e=>{
  const d=drag;if(!d||d.id!==e.pointerId||d.native!==!!overview)return
  if(Math.hypot(e.clientX-d.x,e.clientY-d.y)>=5)d.moved=true
  if(overview){
   const pan=dragPan(e,d);centre=pan.centre
   const hint=overview.header.kind==='osm'&&pan.beyond?'Отпустите, чтобы автоматически загрузить соседний район.':nativeHelp
   if($('mapHelp').textContent!==hint)$('mapHelp').textContent=hint
   draw();return
  }
  const factor=34377/(d.width*scale)
  lon=((d.origin.x-(e.clientX-d.x)*factor)%360+540)%360-180
  lat=Math.max(-90,Math.min(90,d.origin.y+(e.clientY-d.y)*factor));draw()
 }
 canvas.onpointerup=e=>{
  const d=drag;if(!d||d.id!==e.pointerId)return
  drag=undefined
  if(d.native!==!!overview)return
  if(d.moved||Math.hypot(e.clientX-d.x,e.clientY-d.y)>=5){
   if(overview){
    const pan=dragPan(e,d);centre=pan.centre;restoreHelp()
    draw()
    if(pan.beyond)neighbouring(pan.wanted)
   }
   return
  }
  const {x,y}=canvasPoint(e)
  if(overview){
   const point=previewPoint(x,y,quarter,zoom,centre),target=chooseLanding(overview,point)
   if(target){chosenLanding=target;landingStatus();draw()}
   else {$('landingStatus').textContent='Нет доступного входа в выбранной точке. Приблизьте карту и выберите другое здание.'}
  }else if(Math.hypot(x-300,y-300)<=scale)select(projection.invert!([x,y])!)
 }
 canvas.onpointercancel=e=>{if(drag?.id===e.pointerId)cancelDrag()}
 canvas.onlostpointercapture=e=>{if(drag?.id===e.pointerId)cancelDrag()}
 canvas.onwheel=e=>{
  e.preventDefault();if(drag)cancelDrag()
  if(overview){
   const {x,y}=canvasPoint(e)
   const before=previewPoint(x,y,quarter,zoom,centre)
   zoom=Math.min(128,Math.max(1,zoom*Math.exp(-e.deltaY*.0015)))
   const after=previewPoint(x,y,quarter,zoom,centre)
   centre=clampPreviewCentre({x:centre.x+before.x-after.x,y:centre.y+before.y-after.y},zoom)
  }
  else {
   const next=Math.min(30000,Math.max(260,scale*Math.exp(-e.deltaY*.0015)))
   if(next>=12000&&e.deltaY<0){const {x,y}=canvasPoint(e),q=Math.hypot(x-300,y-300)<=scale?projection.invert!([x,y])!:[lon,lat] as LonLat
    if(cityValid(q)){browse(q,'',10);return}
   }
   scale=next
  }
  draw()
 }
 dialog.onclose=()=>{
  entering='';request++;cancelPreview();automatic='';failedAuto.clear();cache.clear();overview=undefined;adjacent=undefined;drag=undefined;city.hide();lastCity=undefined;canvas.hidden=false;dialog.classList.remove('cityBrowsing')
  c.clearRect(0,0,600,600)
 }
 commit(region)
 return ()=>region
}
