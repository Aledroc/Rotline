import {readFileSync} from 'node:fs'
import {resolveBuildings} from './geometry.ts'
console.log(JSON.stringify(resolveBuildings(JSON.parse(readFileSync(process.argv[2],'utf8'))),null,2))
