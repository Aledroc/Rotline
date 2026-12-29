import {readFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const registry=JSON.parse(readFileSync('assets.json'))
function check(path,bytes){
 const record=registry[path]
 if(!record?.source||!record.rights)throw Error(path+' — отсутствует запись о правах')
 if(path.endsWith('.svg')){
 const svg=bytes.toString()
 if(/<(?:image|script|foreignObject)\b|<!ENTITY|@import|href\s*=\s*["'](?!#)|url\(\s*(?!#)/i.test(svg))throw Error(path+' — внешняя ссылка или вставка SVG')
 if(!/viewBox=/.test(svg))throw Error(path+' — нет viewBox')
 }
 if(createHash('sha256').update(bytes).digest('hex')!==record.sha256)throw Error(path+' — изменена зарегистрированная версия')
}
function scan(dir=''){
 for(const file of readdirSync(dir||'.',{withFileTypes:true})){
 const path=dir+file.name
 if(file.isDirectory()){
 if(!['node_modules','.git','dist'].includes(file.name))scan(path+'/')
 }else if(/\.(svg|png|jpg|jpeg|gif|webp|wav|mp3|ogg|woff2?|ttf|glb|mp4)$/i.test(path)&&! /^(menu|power|game|loot|globe|district[0-3])\.png$/.test(path))check(path,readFileSync(path))
 }
}
scan()
for(const path of Object.keys(registry))check(path,readFileSync(path))
assert.throws(()=>check('missing.png',Buffer.alloc(0)),/missing.png.*правах/)
assert.throws(()=>check('cover.svg','<image href="https://example.org/a"/>'),/cover.svg.*внешняя/)
console.log('LIC-01 • реестр и отрицательные проверки пройдены')
