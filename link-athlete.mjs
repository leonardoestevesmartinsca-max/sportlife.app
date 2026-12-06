import { randomUUID } from 'node:crypto'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import { serviceDatabase } from '../db.mjs'
import { adminTx, appendAudit } from './security.mjs'
import { staffEmail } from './staff.mjs'

const {values} = parseArgs({options:{
  'staff-email':{type:'string'},
  'athlete-id':{type:'string'},
  revoke:{type:'boolean',default:false},
}})
const input = z.object({'staff-email':staffEmail,'athlete-id':z.string().uuid(),revoke:z.boolean()}).safeParse(values)
if (!input.success) throw new Error('Informe --staff-email e --athlete-id. Use --revoke para desfazer o vínculo.')

const production = process.env.NODE_ENV === 'production' || (process.env.ADMIN_ENVIRONMENT ?? 'desenvolvimento') !== 'desenvolvimento'
const database = serviceDatabase({production})

try {
  const { 'staff-email':email, 'athlete-id':athleteId, revoke } = input.data
  await adminTx(database,async db => {
    const {rows:[staff]} = await db.execute(
      "staffByEmail",[email],
    )
    if (!staff || (!revoke && !staff.active)) throw new Error('Ative a conta administrativa antes de vincular.')
    if (revoke) {
      const removed = await db.execute(
        "panelLinkDelete",[athleteId,staff.id],
      )
      if (!removed.rowCount) throw new Error('Nenhum vínculo encontrado para estas contas.')
    } else {
      const athlete = await db.execute("grantAccount",[athleteId])
      if (!athlete.rowCount) throw new Error('A conta de atleta informada é indisponível.')
      const inserted = await db.execute("panelLinkCreate",[athleteId,staff.id])
      if (!inserted.rowCount) throw new Error('Uma das contas já está vinculada. Confira o vínculo antes de substituí-lo.')
    }
    await appendAudit(db,{adminRequestId:randomUUID()},{
      action:revoke?'admins.panel_access.revoke':'admins.panel_access.grant',
      target:staff.id,
      ...(revoke?{before:{athlete_id:athleteId}}:{after:{athlete_id:athleteId}}),
      reason:'Vínculo gerenciado pelo operador do banco.',
    })
  })
  console.log(input.data.revoke?'Acesso pelo app removido.':'Acesso pelo app vinculado à conta de atleta.')
} finally {
  await database.terminate()
}
