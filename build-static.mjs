import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { athleteCsp, cspMeta } from '../backend/http-security.mjs'

const index = readFileSync('dist/index.html','utf8').replace('<head>',`<head>\n    ${cspMeta(athleteCsp)}`)
writeFileSync('dist/index.html',index)

const pages = [
  'workout','history','records','wellness','goals','medals','community','clubs','challenges','profile',
  'settings','notifications','subscription','recipes','meal-plans','shopping-list','training-plans',
  'schedule','stretching','saved','login','register','verify-email','reset-password','onboarding','account','delete-account','account/wellness','account/workout',
  'clubs/club1','clubs/club2','clubs/club3', ...Array.from({length:6},(_,i)=>`history/demo-${i}`),
]
for (const route of pages) {
  mkdirSync(`dist/${route}`,{recursive:true})
  copyFileSync('dist/index.html',`dist/${route}/index.html`)
}
copyFileSync('dist/index.html','dist/404.html')
const staticAssets = readdirSync('dist/assets', {withFileTypes:true})
  .filter(entry => entry.isFile() && /^[\w.-]+\.(js|mjs|css|woff2|png|webp|svg)$/.test(entry.name))
  .map(entry => '/assets/'+entry.name).sort()
writeFileSync('dist/precache.json',JSON.stringify(staticAssets))

const worker = readFileSync('dist/sw.js','utf8')
const releaseMarker = '__SPORTLIFE_WEB_RELEASE__'
if (!worker.includes(releaseMarker)) throw new Error('Marcador do cache da PWA ausente.')
const release = createHash('sha256').update(index).update(worker).update(JSON.stringify(staticAssets))
for (const path of staticAssets) release.update(readFileSync(`dist${path}`))
writeFileSync('dist/sw.js',worker.replace(releaseMarker,release.digest('hex').slice(0,16)))

const archive = spawnSync('tar', [
  '-czf','dist/sportlife-fonte.tar.gz','--exclude=src/admin','--',
  'src','public','backend/http-security.mjs','scripts/build-static.mjs','scripts/build-portable.mjs',
  'package.json','package-lock.json','tsconfig.json','vite.config.js','index.html',
  'docs/fontes.md','docs/licenca-inter.txt','docs/marca.md',
], {stdio:'inherit'})
if (archive.status !== 0) throw archive.error ?? new Error('Falha ao empacotar o código-fonte com tar.')
