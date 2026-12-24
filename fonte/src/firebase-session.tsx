import { community } from './cloud-social'
import {useMemo} from 'react'
import { FavoriteSport, favorite } from './favorite-sport'
import {useEffect, useState, type ReactNode, type FormEvent} from 'react'
import {initializeApp} from '@firebase/app'
import {getAuth, onAuthStateChanged, signOut, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  sendEmailVerification, sendPasswordResetEmail, type User} from '@firebase/auth'
import {collection, doc, initializeFirestore, onSnapshot, setDoc, writeBatch, persistentLocalCache, persistentMultipleTabManager} from '@firebase/firestore'
import {Link, Navigate, useLocation} from 'react-router-dom'
import {Brand} from './brand'
import {ProfileFields, profileValues} from './auth'
import {ageOn} from './athlete-progress-data'
import {day, initialState, type State} from './model'
import {SportProvider} from './store'
import config from './firebase-web.json'

const app = initializeApp(config)
const auth = getAuth(app)
auth.languageCode = 'pt-BR'
const db = initializeFirestore(app, {
  localCache: persistentLocalCache({tabManager:persistentMultipleTabManager()}),
  experimentalAutoDetectLongPolling:true
})

function Card({children}:{children:ReactNode}) {
  return <main className="auth-layout"><Brand/><section className="panel roomy stack">{children}</section></main>
}

function pendingBirthday(uid:string,date?:string|null){
  const key='sportlife-registration-date-'+uid
  try{
    if(date===null)sessionStorage.removeItem(key)
    else if(date!==undefined)sessionStorage.setItem(key,date)
    else return sessionStorage.getItem(key)||''
  }catch{}
  return ''
}

function Login({user}:{user:User|null}) {
  const [mode,setMode]=useState<'login'|'register'|'reset'>('login')
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  async function run(action:()=>Promise<void>) {
    setBusy(true)
    setNotice('')
    try { await action() }
    catch (e) {
      const code=(e as {code?:string}).code
      setNotice(code==='auth/network-request-failed' ? 'Confira sua conexão e tente novamente.' :
        code==='auth/too-many-requests' ? 'Aguarde alguns minutos antes de tentar novamente.' :
        code==='auth/invalid-credential' ? 'Confira o e-mail e a senha.' :
        'Não foi possível concluir. Confira os dados ou tente recuperar a senha.')
    } finally { setBusy(false) }
  }
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data=new FormData(event.currentTarget)
    const email=String(data.get('email')).trim()
    const password=String(data.get('password'))
    void run(async()=>{
      if(mode==='register'){
        const birth=String(data.get('birth')||'')
        if(ageOn(birth,day())===undefined){setNotice('Informe uma data de nascimento válida.');return}
        const result=await createUserWithEmailAndPassword(auth,email,password)
        pendingBirthday(result.user.uid,birth)
        await sendEmailVerification(result.user)
      } else if(mode==='reset'){
        await sendPasswordResetEmail(auth,email)
        setNotice('Se houver uma conta com esse e-mail, você receberá as instruções para trocar a senha.')
      } else await signInWithEmailAndPassword(auth,email,password)
    })
  }
  const title={login:'Entrar',register:'Criar conta',reset:'Recuperar senha'}[mode]
  if(user) return <Card><h1>Confirme seu e-mail</h1><p>Abra o link enviado para {user.email} e volte aqui.</p>
    <button className="button primary" disabled={busy} onClick={()=>run(async()=>{
      await user.reload()
      if (!user.emailVerified) return setNotice('A confirmação ainda está pendente.')
      await user.getIdToken(true)
      location.reload()
    })}>Já confirmei</button>
    <button className="button secondary" disabled={busy} onClick={()=>run(async()=>{await sendEmailVerification(user);setNotice('Link enviado.')})}>Reenviar link</button>
    <button className="text-button" onClick={()=>{pendingBirthday(user.uid,null);void signOut(auth)}}>Sair</button><p role="status">{notice}</p></Card>
  return <Card><h1>{title}</h1><form className="auth-form stack" onSubmit={submit}>
    <label>E-mail<input type="email" name="email" autoComplete="email" required/></label>
    {mode!=='reset' && <label>Senha<input name="password" type="password" required minLength={mode==='register'?15:1} autoComplete={mode==='login'?'current-password':'new-password'}/>
      {mode==='register' && <small>Use pelo menos 15 caracteres.</small>}</label>}
    {mode==='register'&&<label>Data de nascimento<input required name="birth" type="date" max={day()}/></label>}
    <button className="button primary" disabled={busy}>{busy?'Aguarde…':title}</button></form>
    {notice && <p role="status">{notice}</p>}
    {mode==='login' ? <><button className="button secondary" onClick={()=>{setMode('register');setNotice('')}}>Criar conta</button>
      <button className="text-button" onClick={()=>{setMode('reset');setNotice('')}}>Esqueci minha senha</button></> :
      <button className="text-button" onClick={()=>{setMode('login');setNotice('')}}>Voltar ao login</button>}</Card>
}

// Each record has its own path so edits to different activities never replace one another.
function entries(state:State) {
  const result=new Map<string,string>()
  for(const [name,value] of Object.entries(state)) {
    const rows=Array.isArray(value)?value:[value]
    for(const row of rows){
      const identity=name==='saved' && typeof row==='object' && 'type' in row ? row.type+'-'+row.id :
        typeof row==='object' && 'id' in row ? row.id :
        typeof row==='object' && 'day' in row ? row.day : row
      const id=Array.isArray(value)?encodeURIComponent(String(identity)).replace(/[!'()*.~]/g,c=>'%'+c.charCodeAt(0).toString(16)):'value'
      const json=JSON.stringify(row)
      const parts=json.match(/[\s\S]{1,140000}/gu) || []
      for(let index=0;index<parts.length;index++)
        result.set(name+'_'+id+'_'+String(index).padStart(5,'0'),parts[index])
    }
  }
  return result
}

function decode(values:Map<string,string>) {
  const state=initialState(false)
  const rows=new Map<string,string>()
  for(const [key,content] of [...values].sort(([a],[b])=>a<b?-1:1)){
    const id=key.slice(0,key.lastIndexOf('_'))
    rows.set(id,(rows.get(id)??'')+content)
  }
  for(const [id,content] of rows){
    const key=id.split('_')[0] as keyof State
    if(!Object.hasOwn(state,key)) continue
    const row=JSON.parse(content)
    const target=state[key]
    if(Array.isArray(target)) (target as unknown[]).push(row)
    else Object.assign(state,{[key]:row})
  }
  state.workouts.sort((a,b)=>b.date.localeCompare(a.date))
  return state
}

function PrivateData({user,children}:{user:User;children:ReactNode}) {
  const [registering,setRegistering]=useState(false)
  const [registrationError,setRegistrationError]=useState('')
  const {pathname}=useLocation()
  const social=useMemo(()=>community(db,user.uid),[user.uid])
  const [state,setState]=useState<State>()
  const [problem,setProblem]=useState(false)
  const [pending,setPending]=useState(false)
  const syncKey='sportlife-sync:'+user.uid
  const [synced,setSynced]=useState(()=>{try{return localStorage.getItem(syncKey)||''}catch{return ''}})
  const [offline,setOffline]=useState(false)
  const ref=collection(db,'sportlife_private_v1',user.uid,'entries')
  useEffect(()=>{
    const values=new Map<string,string>()
    return onSnapshot(ref,{includeMetadataChanges:true},snapshot=>{
      for(const change of snapshot.docChanges()){
        if(change.type==='removed') values.delete(change.doc.id)
        else values.set(change.doc.id,change.doc.data().content)
      }
      if(!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites){
        const time=new Date().toISOString();setSynced(time)
        try{localStorage.setItem(syncKey,time)}catch{}
      }
      setOffline(snapshot.metadata.fromCache)
      setPending(snapshot.metadata.hasPendingWrites)
      if(snapshot.metadata.fromCache && !values.has('settings_value_00000')) return
      const unconfirmedProfile=snapshot.docs.some(d=>d.id.startsWith('settings_value_')&&d.metadata.hasPendingWrites)
      if(unconfirmedProfile){setState(current=>current?.settings.registered?decode(values):current);return}
      try {setState(decode(values))} catch {setProblem(true)}
    },()=>setProblem(true))
  },[user.uid])
  const directory=doc(db,'sportlife_directory',user.uid)
  function directoryData(s:State) {
    const name=s.settings.name.slice(0,80)
    const keys=[name.normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase(),user.uid.toLowerCase()]
    const terms=[...new Set(keys.flatMap(k=>Array.from({length:Math.max(0,k.length-1)},(_,i)=>k.slice(0,i+2))))]
    return {name,...s.settings.region,private:s.settings.private!==false,terms,blockedNames:s.blocked}
  }
  function updateFeedAuthor(s:State) {
    const {name,private:isPrivate}=directoryData(s)
    return setDoc(doc(db,'feedAuthors',user.uid),{name,private:isPrivate})
  }
  const ready=Boolean(state?.settings.registered)
  useEffect(()=>{
    if(ready&&state)void setDoc(directory,directoryData(state))
      .then(()=>{void updateFeedAuthor(state).catch(()=>{})}).catch(()=>setProblem(true))
  },[user.uid,ready])
  function save(before:State,after:State,workoutId?:string,confirm=false,birth?:string){
    const prior=entries(before)
    const next=entries(after)
    const batch=writeBatch(db)
    if(birth)batch.set(doc(db,'sportlife_profile_birthdays',user.uid),{date:birth})
    const profileChanged=after.settings.name!==before.settings.name||after.settings.private!==before.settings.private
    if(profileChanged||after.blocked!==before.blocked||after.settings.region!==before.settings.region)
      batch.set(directory,directoryData(after))
    for(const p of before.posts)if(p.mine&&!p.club&&!after.posts.some(x=>x.id===p.id))
      batch.delete(doc(db,'sportlife_messages',user.uid+'_'+p.id))
    // A recovered pending workout can already be present in the local Firestore cache.
    // Retry its chunks and wait for the server, even if the local diff is empty.
    for(const [key,content] of next) if(prior.get(key)!==content || (workoutId && key.startsWith('workouts_'+workoutId+'_')))
      batch.set(doc(ref,key),{content})
    for(const key of prior.keys()) if(!next.has(key)) batch.delete(doc(ref,key))
    const result=batch.commit()
    if(profileChanged)void result.then(()=>updateFeedAuthor(after)).catch(()=>{})
    if(workoutId||confirm) return result
    void result.catch(()=>setProblem(true))
  }
  const exit=<button className="button secondary" onClick={()=>{pendingBirthday(user.uid,null);void signOut(auth)}}>Sair da conta</button>
  if(problem) return <Card><h1>Falha na sincronização</h1><p>Confira sua conexão e tente novamente. A última alteração pode não ter sido salva.</p><button className="button primary" onClick={()=>location.reload()}>Recarregar</button>{exit}</Card>
  if(!state) return <Card><p role="status">{offline?'Aguardando conexão com o Firebase…':'Carregando seus dados…'}</p>{exit}</Card>
  if(!state.settings.registered||registering) return <Card><h1>Complete seu perfil</h1><form className="stack" onSubmit={e=>{
    e.preventDefault()
    const data=new FormData(e.currentTarget)
    const details={...profileValues(data),favoriteSport:favorite(data.get('favoriteSport'))}
    const birth=String(data.get('birth')||'')
    if(!details.name||registering)return
    if(ageOn(birth,day(0,state.settings.zone))===undefined){setRegistrationError('Informe uma data de nascimento válida.');return}
    setRegistering(true);setRegistrationError('')
    void save(state,{...state,settings:{...state.settings,...details,registered:true,profileWeightKg:details.weight_kg}},undefined,true,birth)?.then(()=>pendingBirthday(user.uid,null)).catch(()=>setRegistrationError('Não foi possível salvar o perfil. Confira a conexão e tente novamente.')).finally(()=>setRegistering(false))
  }}><ProfileFields required/><FavoriteSport/><label>Data de nascimento<input name="birth" type="date" required max={day(0,state.settings.zone)} defaultValue={pendingBirthday(user.uid)}/></label>{registrationError&&<p role="alert">{registrationError}</p>}<button className="button primary" disabled={pending||registering}>{registering?"Salvando…":"Salvar perfil"}</button></form>{exit}</Card>
  if(pathname==='/account') return <Card><h1>Minha conta</h1><p>{user.email}</p><Link className="button primary" to="/settings">Editar perfil</Link><Link className="button secondary" to="/">Início</Link>{exit}</Card>
  if(pathname.startsWith('/account/') || ['/login','/register','/reset-password','/verify-email','/onboarding','/delete-account','/api/staff-panel/view'].includes(pathname)) return <Navigate to="/" replace/>
  return <SportProvider cloud={{uid:user.uid,state,save,community:social,email:user.email||undefined,signOut:()=>signOut(auth)}}>
    {(offline||pending) && <div className="offline" role="status">{offline?'Sem conexão com o Firebase. Alterações aguardam sincronização.':'Sincronizando…'}{offline&&synced&&' Última sincronização em '+new Date(synced).toLocaleString('pt-BR')+'.'}</div>}
    {children}
  </SportProvider>
}

export default function FirebaseSession({children}:{children:ReactNode}) {
  const [user,setUser]=useState<User|null>()
  useEffect(()=>onAuthStateChanged(auth,setUser),[])
  if(user===undefined) return <Card><p role="status">Verificando sua conta…</p></Card>
  return user?.emailVerified ? <PrivateData key={user.uid} user={user}>{children}</PrivateData> : <Login user={user}/>
}
