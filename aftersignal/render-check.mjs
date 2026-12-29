import {Window} from 'happy-dom'
import {createCanvas} from '@napi-rs/canvas'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {district,hero} from './sim.ts'
const window=new Window({settings:{disableJavaScriptEvaluation:true,disableJavaScriptFileLoading:true}})
const document=window.document
document.body.innerHTML=fs.readFileSync('index.html','utf8').split('<canvas>')[1].split('<script')[0].replace('</canvas>','<canvas></canvas>')
const $=id=>document.getElementById(id)
const planet=createCanvas(600,600),game=createCanvas(1100,700)
$('planet').getContext=()=>planet.getContext('2d')
const canvas=document.querySelector('canvas')
canvas.getContext=()=>game.getContext('2d')
let socket
Object.assign(globalThis,{window,document,localStorage:window.localStorage,sessionStorage:{},location:{search:''},innerWidth:1100,innerHeight:700,onkeydown:null,onkeyup:null,onblur:null,Option:function(){return document.createElement('option')},WebSocket:class{constructor(url){this.url=url;socket=this}},AudioContext:class{resume(){} createOscillator(){return {frequency:{},connect:v=>v,start(){}}}createGain(){return {gain:{setTargetAtTime(){}},connect(){}}}}})
await import('./client.ts')
$('choose').click()
fs.writeFileSync('globe.png',planet.toBuffer('image/png'))
$('search').value='0, 0';$('find').click();assert.ok($('accept').disabled)
$('search').value='Казань';$('find').click();$('accept').click();$('enter').click()
assert.equal(localStorage.district,'55.79,49.12')
assert.ok(socket.url.includes('55.79%2C49.12'))
const w=district(localStorage.district)
w.players[sessionStorage.player]=hero('mechanic')
for(let i=0;i<5;i++)canvas.onwheel({deltaY:1})
for(let i=0;i<4;i++){
 socket.onmessage({data:JSON.stringify(w)})
 fs.writeFileSync('district'+i+'.png',game.toBuffer('image/png'))
 onkeydown({code:'KeyX'})
}
const {injure}=await import('./sim.ts')
injure(w.players[sessionStorage.player],1,12,true)
socket.onmessage({data:JSON.stringify(w)})
assert.match($('task').textContent,/Кровотечение/)
onkeydown({code:'Tab',preventDefault(){}})
socket.onmessage({data:JSON.stringify(w)})
assert.match($('bag').textContent,/Торс · Разрез/)
const {spawnHero}=await import('./sim.ts')
for(const button of $('real').children){
 $('choose').click();button.click();$('accept').click()
 const key=localStorage.district
 assert.match(key,/^osm-/)
 const area=district(key)
 area.players[sessionStorage.player]=spawnHero(area,'medic')
 socket.onmessage({data:JSON.stringify(area)})
 onkeydown({code:'KeyM'})
 socket.onmessage({data:JSON.stringify(area)})
 if(process.env.MAP_OUT)fs.writeFileSync(process.env.MAP_OUT+'/'+key+'.png',game.toBuffer('image/png'))
 onkeydown({code:'KeyM'})
 Object.assign(area,{sent:true,power:true,radio:true,charge:500})
 socket.onmessage({data:JSON.stringify(area)})
 assert.match($('task').textContent,/ПЕРВЫЙ КОНВОЙ/)
}
await window.close()

