import {FieldValue} from '@google-cloud/firestore'
import {z} from 'zod'
const validId=z.string().regex(/^[\w-]{1,128}$/)
const change=z.discriminatedUnion('action',[
 z.object({action:z.enum(['approve','refuse','promote','demote']),target:validId}),
 z.object({action:z.literal('event'),target:validId,title:z.string().trim().min(1).max(75),day:z.iso.date(),time:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),place:z.string().trim().min(1).max(100)}),
 z.object({action:z.literal('rsvp'),target:validId,answer:z.enum(['Vou','Talvez','Não vou'])})
])
const denied=()=>Object.assign(Error(),{status:403})
export function registerClubs(app,db,profile){
  app.get('/events',async(req,res)=>{
    const snap=await db.collection('sportlife_general_events').orderBy('day').limit(100).get()
    res.json(snap.docs.map(d=>({title:d.get('title'),day:d.get('day'),time:d.get('time'),place:d.get('place')})))
  })
  app.get('/clubs/:id',async(req,res)=>{
    if(!validId.safeParse(req.params.id).success)return res.sendStatus(400)
    const club=db.collection('sportlife_clubs').doc(req.params.id)
    const [head,me]=await db.getAll(club,club.collection('members').doc(req.uid))
    if(!me.exists)return res.sendStatus(403)
    const role=head.get('owner')===req.uid?'owner':me.get('role')||'member'
    const [members,events,requests]=await Promise.all([club.collection('members').get(),club.collection('events').orderBy('day').get(),role==='member'?null:club.collection('requests').get()])
    res.json({role,members:await Promise.all(members.docs.map(async d=>({id:d.id,name:(await profile(d.id,req.uid))?.name||'Atleta '+d.id.slice(0,6),role:head.get('owner')===d.id?'owner':d.get('role')||'member'}))),
      requests:requests?.docs.map(d=>d.id)||[],events:await Promise.all(events.docs.map(async d=>({...d.data(),id:d.id,answer:(await d.ref.collection('rsvp').doc(req.uid).get()).get('answer')})))})
  })
  app.post('/clubs/:id',async(req,res)=>{
    const data=change.safeParse(req.body)
    if(!data.success||!validId.safeParse(req.params.id).success)return res.sendStatus(400)
    const {action,target}=data.data,club=db.collection('sportlife_clubs').doc(req.params.id)
    await db.runTransaction(async tx=>{
      const meRef=club.collection('members').doc(req.uid),who=club.collection('members').doc(target)
      const [head,me]=await tx.getAll(club,meRef)
      if(!me.exists||!head.exists)throw denied()
      const owner=head.get('owner')
      if(action!=='rsvp'&&req.uid!==owner&&me.get('role')!=='admin')throw denied()
      if(action==='approve'||action==='refuse'){
        const pending=club.collection('requests').doc(target)
        const [request,member]=await tx.getAll(pending,who)
        if(!request.exists)return
        if(action==='approve'&&!member.exists){tx.create(who,{since:FieldValue.serverTimestamp()});tx.update(club,{count:FieldValue.increment(1),lastMember:target})}
        tx.delete(pending)
      }else if(action==='promote'||action==='demote'){
        if(target===owner||target===req.uid||!(await tx.get(who)).exists)throw denied()
        tx.update(who,{role:action==='promote'?'admin':'member'})
      }else if(action==='event'){
        const ref=club.collection('events').doc(target)
        if((await tx.get(ref)).exists)return
        const {title,time,day,place}=data.data
        tx.create(ref,{title,time,day,place,author:req.uid})
      }else{
        const ref=club.collection('events').doc(target)
        if(!(await tx.get(ref)).exists)throw denied()
        tx.set(ref.collection('rsvp').doc(req.uid),{answer:data.data.answer})
      }
      tx.create(club.collection('audit').doc(),{actor:req.uid,action,target,date:FieldValue.serverTimestamp()})
    })
    res.sendStatus(204)
  })
}
