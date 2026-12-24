import { build } from 'vite'
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { athleteCsp, cspMeta } from '../backend/http-security.mjs'

const configured=process.env.VITE_SPORTLIFE_SOCIAL_ORIGIN
const apiOrigin=configured?new URL(configured).origin:''
if(apiOrigin && !apiOrigin.startsWith('https://'))throw Error('A API social precisa de HTTPS.')
const base = './'
const outDir = 'pages-dist'
await build({ base, mode: 'github-pages', build: {outDir, emptyOutDir: true} })
const shell = (await readFile(outDir + '/index.html', 'utf8')).replace('<head>', '<head><meta name="application-version" content="1.0.0">' + cspMeta(athleteCsp.replace("connect-src 'self'", "connect-src 'self' "+apiOrigin+" https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://www.googleapis.com https://firebaseinstallations.googleapis.com")))
await writeFile(outDir + '/index.html', shell)
await copyFile(outDir + '/index.html', outDir + '/404.html')
const manifest = JSON.parse(await readFile(outDir + '/manifest.webmanifest', 'utf8'))
Object.assign(manifest, {id:base, start_url:base, scope:base})
for (const icon of manifest.icons) icon.src = base + icon.src.substring(1)
await writeFile(outDir + '/manifest.webmanifest', JSON.stringify(manifest))
const files = ['index.html', 'manifest.webmanifest', ...(await readdir(outDir + '/assets',{withFileTypes:true})).filter(entry=>entry.isFile()).map(entry=>entry.name).sort().map(name => 'assets/' + name)]
const template = await readFile('scripts/github-pages-worker.js', 'utf8')
const hash = createHash('sha256').update(template)
for (const file of files) hash.update(await readFile(outDir + '/' + file))
await writeFile(outDir + '/sw.js', template
  .replace('__RELEASE__', hash.digest('hex').slice(0,16))
  .replace('/* FILES */ []', JSON.stringify(files)))
await writeFile(outDir + '/.nojekyll', '')

const routes = ['account','profile','schedule','workout','register','login','history','settings','wellness','community','clubs','goals','records','medals','subscription','notifications','challenges','saved','stretching','shopping-list','training-plans','meal-plans','recipes','onboarding','reset-password','verify-email']
for (const route of routes) {
  await mkdir(outDir + '/' + route, {recursive:true})
  const target = '../#/' + route
  await writeFile(outDir + '/' + route + '/index.html',
    '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=' + target + '"><title>SportLife</title><a href="' + target + '">Abrir SportLife</a></html>')
}
