import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { build } from 'vite'
import { cspMeta, portableCsp } from '../backend/http-security.mjs'

const [output] = process.argv.slice(2)
const directory = mkdtempSync(join(tmpdir(), 'sportlife-portable-'))
try {
  // The web build loads MapLibre on demand. The file:// edition still embeds its entire module graph.
  await build({build:{outDir:directory,emptyOutDir:true,rolldownOptions:{output:{codeSplitting:false}}}})
  writeFileSync(output, portableHtml(directory))
} finally {
  rmSync(directory,{recursive:true,force:true})
}

function portableHtml(directory) {
  const index = readFileSync(resolve(directory, 'index.html'), 'utf8')
  const asset = url => readFileSync(resolve(directory, url.replace(/^\//, '')))
  const getEntry = (pattern, label) => {
    const entry = index.match(pattern)?.[1]
    if (!entry) throw new Error(`Entrada ausente: ${label}`)
    return entry
  }
  const script = getEntry(/<script\b[^>]*\bsrc="([^"]+)"/, 'JavaScript')
  const stylesheet = getEntry(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"/, 'CSS')
  const types = {woff2:'font/woff2',png:'image/png',webp:'image/webp',svg:'image/svg+xml',mjs:'text/javascript'}
  const inlineAsset = url => {
    const kind = url.split('.').at(-1)
    if (!types[kind]) throw new Error(`Ativo portátil desconhecido: ${url}`)
    return `data:${types[kind]};base64,${asset(url).toString('base64')}`
  }
  const css = asset(stylesheet).toString('utf8').replace(/url\((["']?)(\/assets\/[^)'"]+)\1\)/g, (_, _quote, url) => `url("${inlineAsset(url)}")`)
  const js = asset(script).toString('utf8')
    .replaceAll('/assets/route.webp', inlineAsset('/assets/route.webp'))
    .replace(/\/assets\/maplibre-gl-worker-[\w-]+\.mjs/g, inlineAsset)
    .replace(/<\/script/gi, '<\\/script')
  return index
    .replace('<head>', () => `<head>\n    ${cspMeta(portableCsp(js))}`)
    .replace(/<link rel="manifest"[^>]*>/, '')
    .replace(/\/assets\/(?:logo\.svg|favicon-\d+\.png|app-icon-180\.png)/g, inlineAsset)
    .replace(/<script[^>]*\bsrc="[^"]+"[^>]*><\/script>/, '')
    .replace(/<link\b[^>]*\brel="stylesheet"[^>]*>/, () => `<style>${css}</style>`)
    .replace('</body>', () => `<script type="module">${js}</script></body>`)
}
