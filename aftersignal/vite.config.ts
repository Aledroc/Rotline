import {itemSheets} from './tools/item-sheets.mjs'
import {defineConfig} from 'vite'

export default defineConfig({
 plugins:[itemSheets()],
 build:{target:'es2023',license:{fileName:'THIRD-PARTY-NOTICES.md'}}
})
