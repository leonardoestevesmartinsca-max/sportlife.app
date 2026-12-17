import { randomUUID } from 'node:crypto'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import { serviceDatabase } from '../db.mjs'
import { validateDeployment } from '../http-security.mjs'
import { adminTx, appendAudit, roleNames } from './security.mjs'
import { issueStaffInvite, staffEmail, staffName } from './staff.mjs'

const {values} = parseArgs({options:{
  email:{type:'string'}, name:{type:'string'}, role:{type:'string'}, 'migrate-id':{type:'string'},
}})
const input = z.object({
  email:staffEmail, name:staffName, role:z.enum(roleNames), 'migrate-id':z.string().uuid().optional(),
}).safeParse(values)

if (!process.stdout.isTTY) throw new Error('Abra um terminal privado para receber o link de uso único.')
if (!input.success) throw new Error('Informe --email, --name e --role. Para reaproveitar uma identidade histórica, use --migrate-id com o UUID anterior.')

const origin = process.env.ADMIN_ORIGIN
if (!origin) throw new Error('Defina ADMIN_ORIGIN.')
const production = process.env.NODE_ENV === 'production' || (process.env.ADMIN_ENVIRONMENT ?? 'desenvolvimento') !== 'desenvolvimento'
validateDeployment({origin,secure:origin.startsWith('https://'),host:'127.0.0.1',production})

const database = serviceDatabase({production})
try {
  const result = await adminTx(database,async db => {
    const {email,name,role,'migrate-id':previousId} = input.data
    const invite = await issueStaffInvite(db,{email,name,role,previousId})
    await appendAudit(db,{adminRequestId:randomUUID()},{
      action:'admins.account.provision',
      target:invite.id,
      after:{role,previous_id:previousId,expires_at:invite.expires_at},
      reason:'Convite emitido pelo operador do banco.',
    })
    return invite
  })
  console.log('Abra o link para criar a senha administrativa e cadastrar o MFA. Envie por um canal privado.')
  console.log(new URL('/#invite='+result.token,origin).href)
} finally {
  await database.terminate()
}
