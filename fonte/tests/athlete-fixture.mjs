import { transaction } from '../backend/db.mjs'
import { passwordDigest } from '../backend/identity.mjs'

export async function seedAthlete(pool, email, password) {
  const passwordHash = await passwordDigest(password)
  return transaction(pool, 'auth', async db => {
    const {rows:[account]} = await db.query(
      'INSERT INTO sportlife.accounts(email,password_digest) VALUES($1,$2) RETURNING id',
      [email,passwordHash],
    )
    await db.query("INSERT INTO sportlife.profiles(user_id,display_name,onboarded) VALUES($1,'Atleta de teste',true)", [account.id])
    return account.id
  })
}
