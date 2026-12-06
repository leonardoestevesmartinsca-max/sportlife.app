import { describe, expect, it } from 'vitest'
import { inRollout, maskEmail } from '../backend/admin/domain.mjs'
import { currentAccountStatus } from '../backend/identity.mjs'
import { allows, roleNames } from '../backend/admin/security.mjs'

describe('SportLife Admin',()=>{
  it('restringe permissões que não foram concedidas explicitamente',()=>{
    expect(allows('unknown','identity:self:read')).toBe(false)
    expect(roleNames.every(role=>allows(role,'dashboard:overview:read'))).toBe(true)
    expect(allows('support','users:account:suspend')).toBe(false)
    expect(allows('moderator','moderation:post:decide')).toBe(true)
    expect(allows('analyst','users:account:read')).toBe(false)
    expect(rolesAllowed('admins:account:create')).toEqual(['super_admin'])
  })
  it('mantém a mesma decisão de disponibilidade para uma conta',()=>{
    expect(inRollout('a','manual_workout',0)).toBe(false)
    expect(inRollout('a','manual_workout',100)).toBe(true)
    const seen=Array.from({length:100},()=>inRollout('a','manual_workout',25))
    expect(new Set(seen).size).toBe(1)
  })
  it('trata o vencimento da suspensão e mascara e-mail',()=>{
    const until=new Date('2026-11-24T15:00:00Z')
    expect(currentAccountStatus('suspended',until,new Date('2026-11-24T14:59:59Z'))).toBe('suspended')
    expect(currentAccountStatus('suspended',until,until)).toBe('active')
    expect(currentAccountStatus('blocked',null,until)).toBe('blocked')
    expect(maskEmail('maria@example.com')).toBe('m•••@example.com')
  })
})
function rolesAllowed(permission){return roleNames.filter(role=>allows(role,permission))}
