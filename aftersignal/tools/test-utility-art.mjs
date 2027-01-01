import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {vector} from './draw-items.mjs'
import {catalog} from '../inventory/catalog.ts'
const ids=['power_16','camp_08','camp_09'],meta=JSON.parse(readFileSync('assets/svg/items.json')),registry=JSON.parse(readFileSync('assets.json')),seen=new Set(),sizes=[]
const hash=v=>createHash('sha256').update(v).digest('hex')
for(const id of ids)for(const pose of ['icon','floor']){
 const path=meta.sprites[id][pose],raw=readFileSync(path,'utf8');assert.equal(raw,vector(catalog.get(id),pose)+'\n');assert.equal(registry[path].sha256,hash(raw));assert.equal(registry[path].rights,'original');assert.equal(registry[path].source,'tools/draw-items.mjs')
 for(const part of ['shape','material','function','grip'])assert.ok(raw.includes(`id="${id}_${pose}_${part}"`));assert.ok(!/https?:\/\/(?!www\.w3\.org\/2000\/svg)/.test(raw))
 const image=await loadImage(Buffer.from(raw));assert.equal(image.width,128);assert.equal(image.height,128);const canvas=createCanvas(128,128),c=canvas.getContext('2d');c.drawImage(image,0,0);const rgba=c.getImageData(0,0,128,128).data;let pixels=0,margin=128
 for(let n=3;n<rgba.length;n+=4)if(rgba[n]>=10){pixels++;const x=(n>>2)%128,y=Math.floor((n>>2)/128);margin=Math.min(margin,x,y,127-x,127-y)}
 assert.ok(pixels>700&&margin>=3,`${id} ${pose} visible unclipped ${pixels}/${margin}`);const digest=hash(rgba);assert.ok(!seen.has(digest),'unique real raster');seen.add(digest);sizes.push({id,pose,pixels,margin})
}
assert.equal(seen.size,6);assert.equal(hash(readFileSync(meta.sprites.power_05.icon)),'01f98e8fe4f5c6ed31f323a3e2502474930a5cacef38120727b0dbb483ff714d');assert.equal(hash(readFileSync(meta.sprites.power_05.floor)),'274236f4a1847a0a8a7e7fafe6281104430ab3b6a933476a8550fddd20a3c55a')
console.log('ROTLINE_UTILITY_ART '+JSON.stringify({uniqueNativeRasters:seen.size,reserveBlockExact:true,originalRegistry:true,sizes}))
