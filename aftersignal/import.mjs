import {readFileSync,writeFileSync} from 'node:fs'
import {validate} from './inventory/schema.ts'
const raw=readFileSync('../AfterSignal_Data.json','utf8')
const data=JSON.parse(raw)
validate(data)
writeFileSync('data.json',raw)
console.log(data.catalog.length,'определений,',data.items.length,'подробных строк,',data.sites.length,'мест')
