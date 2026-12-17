import { execFileSync, spawnSync } from 'node:child_process'
import { lstatSync, readFileSync } from 'node:fs'

const lock = JSON.parse(readFileSync('package-lock.json','utf8'))
const issues = []
for (const [path, info] of Object.entries(lock.packages ?? {})) {
  if (path === '') continue
  try {
    const remote = new URL(info.resolved)
    if (remote.origin !== 'https://registry.npmjs.org' || remote.username || remote.password || !/^sha512-[A-Za-z0-9+/=]+$/.test(info.integrity)) {
      issues.push(`Integridade ou origem não suportada no lockfile (${path})`)
    }
  } catch { issues.push(`Origem ausente ou inválida no lockfile (${path})`) }
}

const signatures = [
  ['chave privada', /-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/],
  ['identificador de acesso AWS', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ['token GitHub', /\b(?:gh[pousr]_[A-Za-z0-9]{35,}|github_pat_[A-Za-z0-9_]{45,})\b/],
  ['chave Stripe de produção', /\bsk_live_[A-Za-z0-9]{20,}\b/],
  ['segredo OAuth do Google', /\bGOCSPX-[A-Za-z0-9_-]{20,}/],
  ['chave de envio Resend', /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{20,}\b/],
]
const files = execFileSync('git',['ls-files','-z','--cached','--others','--exclude-standard'],{encoding:'utf8'})
  .split('\0').filter(Boolean)
for (const file of new Set(files)) {
  if (file === 'scripts/security/source-check.mjs') continue
  if (/(?:^|\/)\.env(?:\.|$)/.test(file) && file !== '.env.example') {
    issues.push(`Arquivo de ambiente rastreado (${file})`)
    continue
  }
  if (!/\.(?:[cm]?js|jsx|tsx?|json|html|ya?ml|md|sql|txt)$/.test(file)) continue
  let content
  try {
    const info = lstatSync(file)
    if (!info.isFile() || info.size > 2 * 1024 * 1024) continue
    content = readFileSync(file,'utf8')
  } catch (error) { if (error.code === 'ENOENT') continue; throw error }
  for (const [kind, pattern] of signatures) {
    if (pattern.test(content)) issues.push(`Possível ${kind} em ${file}`)
  }
  if (file.startsWith('backend/') && file.endsWith('.mjs')) {
    const check = spawnSync(process.execPath,['--check',file],{stdio:'ignore'})
    if (check.status !== 0) issues.push(`Sintaxe do backend inválida (${file})`)
  }
}
if (issues.length) {
  console.error(issues.join('\n'))
  process.exitCode = 1
} else console.log('Lockfile, assinaturas de segredos e sintaxe do backend verificados.')
