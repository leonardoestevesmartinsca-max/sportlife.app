import {bestContinuous,measure,validFix} from '../src/domain.mjs'
import {FieldPath} from '@google-cloud/firestore'
export function performanceSeconds(workout, metres){
  if(workout?.sport!=='Corrida'||!Array.isArray(workout.points)||workout.points.length<2||workout.points.length>20000)return null
  let prior,active=0
  const samples=[]
  for(const raw of workout.points){
    if(!Number.isSafeInteger(raw.ts)||!validFix(raw)||!Number.isSafeInteger(raw.segment)||raw.segment<0)return null
    if(prior){
      const delta=(raw.ts-prior.ts)/1000
      if(delta<=0||raw.segment<prior.segment)return null
      if(delta<=35 && prior.segment===raw.segment)active+=delta
    }
    samples.push({...raw,active});prior=raw
  }
  const result=measure('Corrida',samples)
  if(result.suspicious)return null
  const seconds=bestContinuous(result.sections,metres)
  return Number.isFinite(seconds)&&seconds>0?seconds:null
}
export function podium(rows,personal){
  const sorted=rows.sort((a,b)=>a.seconds-b.seconds||a.name.localeCompare(b.name,'pt-BR')||a.id.localeCompare(b.id))
  const seen=new Set(), winners=[]
  for(const row of sorted){
    if(!personal&&seen.has(row.athlete))continue
    seen.add(row.athlete)
    const prev=winners.at(-1)
    const place=prev?.seconds===row.seconds?prev.place:winners.length+1
    if(place>3)break
    winners.push({...row,place})
  }
  return winners
}
async function workouts(db,id,workoutId){
  const prefix='workouts_'+(workoutId?workoutId+'_':'')
  const ref=db.collection('sportlife_private_v1').doc(id).collection('entries')
  const docs=await ref.orderBy(FieldPath.documentId()).startAt(prefix).endAt(prefix+'\uf8ff').get()
  const rows=new Map()
  for(const d of docs.docs){
    const key=d.id.slice(0,-6)
    rows.set(key,(rows.get(key)||'')+d.get('content'))
  }
  return [...rows.values()].flatMap(s=>{try{return [JSON.parse(s)]}catch{return []}})
}
export function registerPodium(app,db,profile){
  app.get('/podium',async(req,res)=>{
    const scope=String(req.query.scope), metres=Number(req.query.metres)
    if(!['personal','world','country','state','city'].includes(scope)||![5000,10000].includes(metres))return res.sendStatus(400)
    const personal=scope==='personal',rows=[]
    const month=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date()).slice(0,7)
    function add(w,id,name){
      const seconds=performanceSeconds(w,metres)
      if(seconds!==null)rows.push({id:w.id,athlete:id,name,seconds})
    }
    if(personal){
      for(const w of await workouts(db,req.uid))add(w,req.uid,'Você')
    }else{
      const region=async id=>(await db.collection('sportlife_directory').doc(id).get()).data()||{}
      const mine=await region(req.uid), fields={world:[],country:['country'],state:['country','uf'],city:['country','uf','cityId']}[scope]
      if(fields.some(f=>!mine[f]))return res.status(422).json({error:'Escolha sua região em Configurações.'})
      const start=Date.parse(month+'-01T00:00:00-03:00')
      const entries=db.collection('sportlife_feed').where('completed','>=',start).where('completed','<=',Date.now())
      for await(const d of entries.stream()){
        const p=d.data()
        if(p.sport!=='Corrida')continue
        const person=await profile(p.athlete,req.uid)
        if(!person || (await region(p.athlete)).private!==false)continue
        const r=await region(p.athlete)
        if(fields.some(f=>mine[f]!==r[f]))continue
        const [w]=await workouts(db,p.athlete,p.workoutId)
        if(w&&w.id===p.workoutId&&Date.parse(w.savedAt||w.date)>=start&&Date.parse(w.savedAt||w.date)<=Date.now())add(w,p.athlete,person.name)
      }
    }
    res.json({period:personal?'Todo o histórico':month,rows:podium(rows,personal)})
  })
}
