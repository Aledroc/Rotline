// One explicit player download only. Never prefetch while browsing.
const host='https://tiles.openfreemap.org/planet'
const n=2**14
const tileY=(lat:number)=>Math.floor(n*(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2)
export async function vectorTiles(bounds:number[][]){
 const cells=new Map<string,{x:number,y:number}>()
 for(const [south,west,north,east] of bounds){
  if(south< -85.05||north>85.05)throw Error('Эта широта вне векторной карты')
  for(let y=tileY(north);y<=tileY(south);y++)
   for(let x=Math.floor(n*(west+180)/360);x<=Math.min(n-1,Math.floor(n*(east+180)/360));x++){
    cells.set(x+','+y,{x,y})
    if(cells.size>64)throw Error('Слишком большой район для одного запроса')
   }
 }
 const controller=new AbortController()
 const timer=setTimeout(()=>controller.abort(),12000)
 let total=0
 async function read(url:string,limit:number){
  const res=await fetch(url,{signal:controller.signal,redirect:'error',headers:{'User-Agent':'Rotline/1.0 (+https://github.com/Aledroc/Rotline)'}})
  if(res.status!==200||!res.body)throw Error('OpenFreeMap · HTTP '+res.status)
  const parts:Uint8Array[]=[]
  for await(const part of res.body){
   total+=part.length;limit-=part.length
   if(total>48000000||limit<0)throw Error('Превышен размер пакета карты')
   parts.push(part)
  }
  return Buffer.concat(parts)
 }
 try{
  const meta=JSON.parse((await read(host,512000)).toString())
  const url=meta.tiles?.[0]
  if(typeof url!=='string'||!url.startsWith(host+'/')||!url.endsWith('/{z}/{x}/{y}.pbf')||meta.maxzoom!==14)throw Error('Изменилась схема OpenFreeMap')
  const version=url.slice(host.length+1,-'/{z}/{x}/{y}.pbf'.length)
  if(!/^\d{8}_\d{6}_pt$/.test(version))throw Error('Неизвестный выпуск OpenFreeMap')
  const date=new Date(Date.UTC(+version.slice(0,4),+version.slice(4,6)-1,+version.slice(6,8),+version.slice(9,11),+version.slice(11,13),+version.slice(13,15))).toISOString()
  const tiles=Array.from(cells.values(),c=>({...c,bytes:new Uint8Array(0) as Uint8Array}))
  let cursor=0
  async function lane(){
   while(cursor<tiles.length){
    const t=tiles[cursor++]
    t.bytes=await read(host+'/'+version+'/14/'+t.x+'/'+t.y+'.pbf',8000000)
   }
  }
  await Promise.all(Array.from({length:4},lane))
  return {tiles,date}
 }finally{clearTimeout(timer);controller.abort()}
}
