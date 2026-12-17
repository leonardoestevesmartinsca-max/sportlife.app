// Read service for the Firebase-authenticated PWA. Only send fields intended for display.
import {registerClubs} from './pages-clubs.mjs'
import {registerPodium} from './pages-podium.mjs'
import express from 'express'
import {rateLimit} from 'express-rate-limit'
import {Firestore,FieldPath,Timestamp} from '@google-cloud/firestore'
import {createRemoteJWKSet,jwtVerify} from 'jose'
import {pathToFileURL} from 'node:url'
const keys=createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'))
const fold=value=>value.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR').trim()
export function pagesApi({db,verify,origin}) {
  const app=express()
  app.disable('x-powered-by')
  app.use((req,res,next)=>{
    res.set({'Cache-Control':'private, no-store','Vary':'Origin'})
    if(req.headers.origin && req.headers.origin!==origin)return res.sendStatus(403)
    res.set({'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'GET, POST, OPTIONS'})
    if(req.method==='OPTIONS')return res.sendStatus(204)
    next()
  },rateLimit({windowMs:60000,limit:180,standardHeaders:true,legacyHeaders:false}))
  app.use(async(req,res,next)=>{
    try{
      const token=await verify((req.get('Authorization')||'').replace(/^Bearer /,''))
      if(!token.email_verified || !token.sub || token.sub.includes('/'))return res.sendStatus(403)
      req.uid=token.sub
      next()
    }catch{return res.sendStatus(401)}
  },rateLimit({windowMs:60000,limit:60,keyGenerator:req=>req.uid}))
  const profileRef=id=>db.collection('sportlife_directory').doc(id)
  async function profile(id,viewer){
    const snap=await profileRef(id).get(), data=snap.data()
    if(!data || (viewer!==id && data.private!==false))return null
    if(viewer!==id){
      const blocks=await db.getAll(profileRef(viewer).collection('blocks').doc(id),profileRef(id).collection('blocks').doc(viewer))
      if(blocks.some(d=>d.exists))return null
      const other=(await profileRef(viewer).get()).data()
      if(data.blockedNames?.includes(other?.name)||other?.blockedNames?.includes(data.name))return null
    }
    return {id,name:data.name,handle:id}
  }
  app.use(express.json({limit:'4kb'}))
  const guarded=handler=>(req,res,next)=>Promise.resolve(handler(req,res)).catch(next)
  const routes={
    get:(path,handler)=>app.get(path,guarded(handler)),
    post:(path,handler)=>app.post(path,guarded(handler))
  }
  registerClubs(routes,db,profile)
  registerPodium(routes,db,profile)
  routes.get('/athletes',async(req,res)=>{
    const q=fold(String(req.query.q||'')).slice(0,64)
    if(q.length<2)return res.json([])
    const docs=await db.collection('sportlife_directory').where('private','==',false).where('terms','array-contains',q).limit(30).get()
    res.json((await Promise.all(docs.docs.map(d=>profile(d.id,req.uid)))).filter(Boolean).slice(0,15))
  })
  routes.get('/athletes/:id',async(req,res)=>{
    if(!/^[\w-]{1,128}$/.test(req.params.id))return res.sendStatus(400)
    const row=await profile(req.params.id,req.uid)
    if(!row)return res.sendStatus(404)
    res.json(row)
  })
  routes.get('/feed',async(req,res)=>{
    // Query both streams by the same (timestamp, document ID) cursor.
    const t=String(req.query.t||''), key=String(req.query.key||'')
    if(t && (!/^\d{1,12}:\d{1,9}$/.test(t)||!/^[\w-]{1,220}$/.test(key)))return res.sendStatus(400)
    const cursor=t?t.split(':').map(Number):null
    const groups=await Promise.all(['sportlife_messages','sportlife_feed'].map(async path=>{
      let q=db.collection(path).orderBy('published','desc').orderBy(FieldPath.documentId(),'desc')
      if(cursor)q=q.startAfter(new Timestamp(cursor[0],cursor[1]),key)
      return (await q.limit(16).get()).docs
    }))
    const all=groups.flat().sort((a,b)=>b.get('published').seconds-a.get('published').seconds||b.get('published').nanoseconds-a.get('published').nanoseconds||(b.id>a.id?1:b.id<a.id?-1:0))
    const page=all.slice(0,15), last=page.at(-1), memo=new Map()
    const rows=[]
    for(const d of page){
      const p=d.data()
      if(!memo.has(p.athlete))memo.set(p.athlete,await profile(p.athlete,req.uid))
      const author=memo.get(p.athlete)
      if(!author)continue
      rows.push({id:d.id,author,date:p.published.toDate(),text:p.caption||'',image:p.image||'',sport:p.sport,seconds:p.seconds,distance:p.distance,trace:p.trace})
    }
    res.json({rows,next:all.length>15?{t:last.get('published').seconds+':'+last.get('published').nanoseconds,key:last.id}:null})
  })
  app.use((error,req,res,next)=>{res.status(error.status===403?403:503).json({error:'Serviço indisponível.'})})
  return app
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const project=process.env.FIREBASE_PROJECT_ID
  if(!project||!process.env.APP_ORIGIN)throw Error('Configure FIREBASE_PROJECT_ID e APP_ORIGIN.')
  const db=new Firestore({projectId:project})
  pagesApi({db,origin:process.env.APP_ORIGIN,verify:async token=>(await jwtVerify(token,keys,{algorithms:['RS256'],audience:project,issuer:'https://securetoken.google.com/'+project})).payload}).listen(Number(process.env.PORT||8789))
}
