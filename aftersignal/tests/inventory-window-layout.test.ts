import test from 'node:test'
import assert from 'node:assert/strict'
import {clampWindowPosition,parseWindowLayout} from '../inventory/window-layout.ts'
test('window layout validates local stored coordinates and independent pins',()=>{
 assert.deepEqual(parseWindowLayout('{"version":1,"positions":[{"x":0.2,"y":0.4},{"x":-1,"y":2}],"pins":[true,"true"]}'),{version:1,positions:[{x:.2,y:.4},null],pins:[true,false]})
 assert.deepEqual(parseWindowLayout('broken'),{version:1,positions:[null,null],pins:[false,false]})
})
test('restored anchor is clamped for changed viewport and taller panes',()=>{
 assert.deepEqual(clampWindowPosition(700,500,350,315,800,600),{x:450,y:285})
 assert.deepEqual(clampWindowPosition(-2,-30,600,700,400,320),{x:0,y:0})
})
