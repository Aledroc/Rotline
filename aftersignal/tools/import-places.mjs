import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {readFileSync,writeFileSync} from 'node:fs'

function read(file,digest,fields){
 if(createHash('sha256').update(readFileSync(file)).digest('hex')!==digest)throw Error('Неверная версия '+file)
 const geo=execFileSync('ogr2ogr',['-f','GeoJSON','/vsistdout/','/vsizip/'+resolve(file),'-select',fields],
  {encoding:'utf8',maxBuffer:16*1024*1024})
 return JSON.parse(geo).features
}
const places=read(process.argv[2],'9022c3be867be79c44bd6fc6ff4dcc210e85ffee13b033bf4d1d87d83c9ee6b4',
 'NAME,NAME_RU,NAMEASCII,ADM0NAME,ADM1NAME,ISO_A2,POP_MAX,LATITUDE,LONGITUDE')
const riverData=read(process.argv[3],'c607d9d7e7702827a7996fff6dc17b87a338c5ed3b52d12c402e0c9669cc7b56','name_ru,name')
const segments=[]
for(const {properties,geometry} of riverData){
 const name=properties.name_ru||properties.name
 if(!name||!geometry)continue
 for(const line of geometry.type==='MultiLineString'?geometry.coordinates:[geometry.coordinates]){
  for(let i=1;i<line.length;i++)segments.push({a:line[i-1],b:line[i],name})
 }
}
// Used only to distinguish homonyms on the globe. This approximation never enters the game map.
function river(lat,lon){
 const scale=Math.cos(lat*Math.PI/180)
 const x=v=>(((v-lon+540)%360)-180)*scale
 let best=Infinity,match=''
 for(const {a,b,name} of segments){
  const u=x(a[0]),v=a[1]-lat,dx=x(b[0])-u,dy=b[1]-a[1]
  if(Math.abs(dx)>180*scale)continue
  const t=Math.max(0,Math.min(1,-(u*dx+v*dy)/(dx*dx+dy*dy||1)))
  const d=(u+t*dx)**2+(v+t*dy)**2
  if(d<best){best=d;match=name}
 }
 return match
}
const rows=places.sort((a,b)=>b.properties.POP_MAX-a.properties.POP_MAX).map(({properties:p})=>[
 p.NAME_RU||p.NAME,p.NAMEASCII,/^[A-Z]{2}$/.test(p.ISO_A2)?p.ISO_A2:p.ADM0NAME,p.ADM1NAME||'',
 river(p.LATITUDE,p.LONGITUDE),+p.LATITUDE.toFixed(4),+p.LONGITUDE.toFixed(4)])
writeFileSync('geo/places.json','[\n'+rows.map(row=>JSON.stringify(row)).join(',\n')+'\n]\n')
console.log(rows.length,'городов,',segments.length,'отрезков рек')
