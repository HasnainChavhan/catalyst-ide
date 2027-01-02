import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

// Emit one cache namespace per production build, including Vite worker bundles.
const files = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png',
  ...readdirSync('dist/assets').filter(name => !name.endsWith('.map')).sort().map(name=>'/assets/'+name)]
const hash = createHash('sha256')
for(const path of files) hash.update(readFileSync('dist'+(path==='/'?'/index.html':path)))
const sw = readFileSync('scripts/offline.template','utf8')
writeFileSync('dist/sw.js',sw.replace('RELEASE_FILES',JSON.stringify(files))
  .replace('RELEASE_ID',hash.digest('hex').slice(0,16)))
