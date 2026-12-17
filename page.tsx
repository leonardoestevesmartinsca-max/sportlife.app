import { useEffect,useRef,useState, type CSSProperties, type ReactNode } from 'react'
import { CalendarDays,Download,HeartPulse,LockKeyhole,Moon,Shield,Smile,Trash2,Zap,type LucideIcon } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { HydrationCard } from '../dashboard'
import { Heading,Modal,Select } from '../ui'
import { PremiumNotice, usePremiumAccess } from '../premium'
import { shortDate,workoutDay,type Checkin,type HealthPatch,type HealthPreferences } from '../model'
import { useSport } from '../store'
import { durationLabel,hasHealthConsent,healthConsentVersion,lowMoodStreak,moodLabels,readiness,wakeLabels } from '../wellness.mjs'
import { Pills } from './controls'
import { HealthEditor,type Mode } from './editor'
import { HealthHistory } from './history'
import { painLabel,SafetyAlert } from './pain'
import './style.css'

export type HealthData = {today:string;premium?:boolean;safetyMoodStreak?:number;consent:{granted:boolean;prior:boolean};prefs:HealthPreferences;records:Checkin[];
  water:{day:string;ml:number}[];todayWater:{id:string;ml:number}[];training:{day:string;metres:number}[]}
type HealthActions = {
  save:(day:string,patch:HealthPatch)=>Promise<void>
  consent:(accept:boolean)=>Promise<void>
  preferences:(prefs:HealthPreferences)=>Promise<void>
  exportRecords:()=>Promise<{version:number;records:Checkin[];exportedAt:string}>
  erase:()=>Promise<void>
  water:(ml:number)=>Promise<void>
  undoWater:()=>Promise<void>
}

function download(data:object,today:string){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'}))
  const anchor=document.createElement('a')
  anchor.href=url
  anchor.download=`sportlife-saude-${today}.json`
  anchor.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}

function ReadinessCard({score,action}:{score:ReturnType<typeof readiness>;action:()=>void}){
  const heading=score.level==='critical'?'Sinais de alerta':score.level==='high'?'Prontidão alta':score.level==='medium'?'Prontidão moderada':score.level==='low'?'Prontidão baixa':'Prontidão para o treino'
  const advice=score.level==='critical'?'Suspenda o treino e confira os sinais registrados.':
    score.alert==='persistent'?'Evite sobrecarregar a área afetada e procure avaliação profissional.':
    score.level==='high'?'Se estiver se sentindo bem, siga o treino planejado.':
    score.level==='medium'?'Considere reduzir a intensidade ou o volume do treino.':
    score.level==='low'?'Priorize o descanso. Se estiver sem dor ou sinais de alerta, prefira movimento leve.':
    'Registre sono, humor e dor para ver seu índice de hoje.'
  return <section className={`panel health-readiness ${score.level}`} aria-label={heading}>
    <div className="health-gauge" style={{'--score':`${score.value??0}%`} as CSSProperties}
      aria-label={score.value===null?'Sem pontuação':`Pontuação ${score.value} de 100`}>
      <div><strong>{score.value??'—'}</strong><small>{score.value===null?'HOJE':'DE 100'}</small></div>
    </div>
    <div className="health-readiness-copy"><span className="health-kicker"><Zap size={15}/> SAÚDE HOJE</span><h2>{heading}</h2><p>{advice}</p>
      <p className="health-note">Estimativa de bem-estar. Avalie seus sintomas antes de treinar.</p></div>
    {score.value===null&&score.level!=='critical'&&<button type="button" className="button secondary" onClick={action}>Fazer check-in</button>}
  </section>
}

function Tile({icon:Icon,title,color,value,detail,edit,enabled}:{icon:LucideIcon;title:string;color:string;value:string;detail:ReactNode;edit:()=>void;enabled:boolean}){
  const actionLabel = value === '—' ? 'Registrar' : 'Editar'
  return <section className="panel light-panel roomy health-tile"><div className="panel-heading"><div className="caption-icon">
    <span className={`icon-tile ${color}`}><Icon size={19}/></span><h2>{title}</h2>
    </div>{enabled&&<button className="text-button" aria-label={`${actionLabel} ${title.toLowerCase()}`} onClick={edit}>{actionLabel}</button>}</div>
    <p className="health-big">{value}</p><div className="muted health-tile-detail">{detail}</div>
  </section>
}

const tabs=['Hoje','Histórico','Meus dados'] as const
type Tab=typeof tabs[number]
type DialogType='consent'|'revoke'|'erase'|'target'
export function HealthPage({data,actions,storage,month,onMonth,loading=false,onMessage}:{data:HealthData;actions:HealthActions;
  storage:'local'|'conta';month:string;onMonth:(m:string)=>void;loading?:boolean;onMessage:(message:string)=>void}){
  const [params]=useSearchParams()
  const [tab,setTab]=useState<Tab>(params.get('tab')==='dados'?'Meus dados':'Hoje')
  const [period,setPeriod]=useState<'7 dias'|'30 dias'|'Mensal'>('7 dias')
  const [editor,setEditor]=useState<{mode:Mode;day:string}>()
  const [dialog,setDialog]=useState<DialogType>()
  const [pending,setPending]=useState<Mode>()
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const handled=useRef(false)
  const access=usePremiumAccess()
  const hasPremium=access==='premium' && (storage==='local' || data.premium===true)
  const noticeAccess=access==='premium'?'free':access
  const {today,consent,prefs}=data
  const records=consent.granted?data.records:[]
  const current=records.find(row=>row.day===today)
  const water=data.water.find(row=>row.day===today)?.ml??0
  const score=readiness(records,today,prefs,water)
  const streak=data.safetyMoodStreak??lowMoodStreak(records,today)

  function open(mode:Mode){
    setTab('Hoje')
    if(!consent.granted){setPending(mode);setDialog('consent');return}
    setEditor({mode,day:today})
  }
  useEffect(()=>{
    if(!handled.current&&params.get('checkin')==='1'){handled.current=true;open('wizard')}
  },[params,today])
  useEffect(()=>{if(!consent.granted)setEditor(undefined)},[consent.granted])

  async function run(operation:()=>Promise<void>,message?:string){
    setBusy(true);setError('')
    try {await operation();if(message)onMessage(message);return true}
    catch(issue){setError(issue instanceof Error?issue.message:'Tente novamente.');return false}
    finally{setBusy(false)}
  }
  function changeDialog(value:DialogType|undefined){setDialog(value);setError('')}
  function closeDialog(){if(!busy){changeDialog(undefined);setPending(undefined)}}
  function accept(){
    const next=pending
    void run(()=>actions.consent(true),'Consentimento registrado.').then(ok=>{
      if(ok){setDialog(undefined);setPending(undefined);if(next)setEditor({mode:next,day:today})}
    })
  }
  function finalizePrivacy(){
    const revoke=dialog==='revoke'
    void run(()=>revoke?actions.consent(false):actions.erase(),revoke?'Consentimento revogado.':'Registros de saúde excluídos.').then(ok=>{if(ok)setDialog(undefined)})
  }
  async function saveCheckin(day:string,patch:HealthPatch,bodyModel:string){
    if(bodyModel!==prefs.bodyModel)await actions.preferences({...prefs,bodyModel})
    await actions.save(day,patch)
    onMessage(Object.keys(patch).length===3?'Check-in concluído.':'Registro de hoje atualizado.')
  }

  return <div className="health-page">
    <Heading title="Saúde" subtitle="Acompanhe seu sono, humor, dor e hidratação." action={<button className="button primary glow-primary" type="button" onClick={()=>open('wizard')}><Zap size={19}/>Check-in</button>}/>
    <div className="health-tabline"><Pills choices={tabs} value={tab} select={setTab} label="Seções de Saúde"/><span className="health-date"><CalendarDays size={16}/>{shortDate(today)}</span></div>
    {error&&!dialog&&<p className="info danger" role="alert">{error}</p>}
    {tab==='Hoje'&&<div className="health-stack">
      {hasPremium ? <ReadinessCard score={score} action={()=>open('wizard')}/>
        : <PremiumNotice title="Prontidão para o treino" access={noticeAccess}/>}
      <SafetyAlert level={score.alert} pain={current?.pain}/>
      {consent.granted&&streak>=3&&<aside className="info health-alert"><HeartPulse size={19}/><div><strong>Você pode conversar com alguém</strong>
        <p>Você registrou humor baixo por {streak} dias seguidos. Se quiser conversar, procure alguém de confiança ou entre em contato com o CVV gratuitamente.</p>
        <div className="actions"><a className="text-button" href="tel:+55188?oai_link_source=model_response_hotline">Ligar para 188</a><a className="text-button" href="https://www.cvv.org.br/?oai_link_source=model_response_hotline">cvv.org.br</a></div>
      </div></aside>}
      {!consent.granted&&<div className="panel roomy health-consent-short"><div className="caption-icon"><span className="icon-tile rose"><LockKeyhole size={19}/></span><div><h2>Dados de saúde protegidos</h2><p>Seu consentimento é necessário para registrar sono, humor e dor.</p></div></div>
        <button className="button secondary" onClick={()=>changeDialog('consent')}>Revisar consentimento</button></div>}
      <div className="health-today-grid">
        <Tile icon={Moon} color="violet" title="Sono" value={current?.sleep?durationLabel(current.sleep.minutes):'—'} enabled={consent.granted} edit={()=>open('sleep')}
          detail={current?.sleep?<><p>{current.sleep.bed}–{current.sleep.wake} · meta {durationLabel(prefs.sleepGoal)}</p>{current.sleep.rested&&<p>Ao acordar: {wakeLabels[current.sleep.rested-1]}</p>}
            {Boolean(current.sleep.tags.length)&&<p>{current.sleep.tags.join(' · ')}</p>}</>:`Meta pessoal de ${durationLabel(prefs.sleepGoal)}`}/>
        <Tile icon={Smile} color="green" title="Humor" value={current?.mood?moodLabels[current.mood.rating-1]:'—'} enabled={consent.granted} edit={()=>open('mood')}
          detail={current?.mood?`${current.mood.rating}/5${current.mood.tags.length?' · '+current.mood.tags.join(' · '):''}`:'Sem registro de humor hoje.'}/>
        <Tile icon={HeartPulse} color="rose" title="Dor" value={current?.pain?painLabel(current.pain.intensity):'—'} enabled={consent.granted} edit={()=>open('pain')}
          detail={current?.pain?<p>{current.pain.region? `${current.pain.region} · ` : ''}{current.pain.intensity}/10
            {current.pain.flags.length? ` · ${current.pain.flags.length} ${current.pain.flags.length===1?'sinal':'sinais'} de alerta` : ''}</p>:'Registre a intensidade e a região da dor.'}/>
      </div>
      <HydrationCard expanded total={water} target={prefs.waterGoal}
        add={ml=>void run(()=>actions.water(ml))} undo={()=>void run(actions.undoWater)}
        saveTarget={waterGoal=>void run(()=>actions.preferences({...prefs,waterGoal}),'Meta de hidratação atualizada.')}/>
    </div>}
    {tab==='Histórico' && (hasPremium ? <HealthHistory today={today} month={month} setMonth={onMonth} period={period} setPeriod={setPeriod} records={records}
      water={data.water} training={data.training} goal={prefs.sleepGoal} loading={loading} hasConsent={consent.granted}/>
      : <PremiumNotice title="Histórico completo de saúde" access={noticeAccess}/>)}
    {tab==='Meus dados'&&<div className="health-history-grid">
      <section className="panel roomy"><div className="caption-icon"><span className="icon-tile rose"><Shield size={20}/></span><div><h2>Consentimento</h2>
        <p>{consent.granted?'Ativo':consent.prior?'Atualização disponível':'Ainda não autorizado'}</p></div></div>
        <p className="muted">{storage==='local' && import.meta.env.MODE!=='github-pages'?'A demonstração guarda seus registros neste navegador.':'Os registros ficam na sua conta e são protegidos no servidor.'} A comunidade e outros atletas não têm acesso a eles.</p>
        <div className="actions">{!consent.granted&&<button className="button secondary" onClick={()=>changeDialog('consent')}>Revisar consentimento</button>}
          {consent.prior&&<button className="button secondary" onClick={()=>changeDialog('revoke')}>Revogar consentimento</button>}</div>
      </section>
      <section className="panel roomy"><div className="caption-icon"><span className="icon-tile violet"><Moon size={19}/></span><div><h2>Preferências</h2><p>Meta de sono e ilustração do mapa</p></div></div>
        <p className="muted">Meta de sono atual · {durationLabel(prefs.sleepGoal)}</p>
        <button className="button secondary" onClick={()=>changeDialog('target')}>Editar preferências</button>
      </section>
      <section className="panel roomy health-privacy"><div className="caption-icon"><span className="icon-tile blue"><Download size={19}/></span><div><h2>Exportar ou excluir registros</h2><p>Sono, humor e dor</p></div></div>
        <div className="actions"><button className="button secondary" disabled={busy} onClick={()=>void run(async()=>download(await actions.exportRecords(),today))}><Download size={16}/>Baixar JSON</button>
          <button className="button secondary" disabled={busy} onClick={()=>changeDialog('erase')}><Trash2 size={16}/>Excluir registros</button></div>
      </section>
    </div>}
    {editor&&consent.granted&&<HealthEditor key={editor.day+editor.mode} {...editor} current={records.find(row=>row.day===editor.day)}
      prefs={prefs} close={()=>setEditor(undefined)} save={saveCheckin}/>}
    {dialog&&<Modal title={dialog==='target'?'Preferências de saúde':dialog==='consent'?'Consentimento de saúde':dialog==='revoke'?'Revogar consentimento?':'Excluir registros de saúde?'} close={closeDialog}>
      {dialog==='target'?<form className="health-stack" onSubmit={e=>{
        e.preventDefault()
        const f=new FormData(e.currentTarget),sleepGoal=Math.round(Number(f.get('hours'))*60)
        void run(()=>actions.preferences({...prefs,sleepGoal,bodyModel:String(f.get('model'))}),'Preferências atualizadas.').then(ok=>{if(ok)setDialog(undefined)})
      }}><label>Minha meta de sono (horas)<input name="hours" type="number" inputMode="decimal" min={1} max={16} step={.25} defaultValue={prefs.sleepGoal/60} required/></label>
      <label>Ilustração no mapa corporal<Select name="model" defaultValue={prefs.bodyModel}><option value="neutro">Padrão</option><option value="feminino">Feminina</option><option value="masculino">Masculina</option></Select></label>
      {error&&<p className="info danger" role="alert">{error}</p>}
      <div className="actions"><button type="button" className="button secondary" onClick={closeDialog}>Cancelar</button><button className="button primary" disabled={busy}>Salvar</button></div></form>:
      <>
        <p>{dialog==='consent'?`Você pode autorizar o SportLife a usar sono, humor, dor, hidratação e distância das suas corridas para calcular prontidão e mostrar seu histórico. ${storage==='local'?'Nesta demonstração, o app guarda os registros neste navegador.':'Os registros ficam na sua conta.'} Você pode exportar, excluir ou revogar em Meus dados.`:
          dialog==='revoke'?'A revogação apaga os registros de sono, humor e dor e bloqueia novos check-ins. Seus treinos e a hidratação permanecem disponíveis.':
          'Os registros de sono, humor e dor serão apagados permanentemente. Você poderá registrar novos dados enquanto o consentimento estiver ativo.'}</p>
        {error&&<p className="info danger" role="alert">{error}</p>}
        <div className="actions"><button className="button secondary" disabled={busy} onClick={closeDialog}>Cancelar</button><button className="button primary" disabled={busy}
          onClick={dialog==='consent'?accept:finalizePrivacy}>{dialog==='consent'?'Autorizar uso dos dados':dialog==='revoke'?'Revogar e excluir':'Excluir permanentemente'}</button></div>
      </>}
    </Modal>}
  </div>
}

export function WellnessPage() {
  const {state,change,today,addWater,undoWater,message}=useSport()
  const [month,setMonth]=useState(today.slice(0,7))
  const water=new Map<string,number>()
  state.water.forEach(log=>{if(!log.reversed)water.set(log.day,(water.get(log.day)??0)+log.ml)})
  const data:HealthData={
    today,consent:{granted:hasHealthConsent(state.settings),prior:state.settings.healthConsent},
    prefs:{sleepGoal:state.settings.healthSleepGoal,waterGoal:state.settings.waterTarget,bodyModel:state.settings.healthBodyModel},
    records:state.checkins,todayWater:state.water.filter(log=>log.day===today&&!log.reversed),
    water:[...water].map(([day,ml])=>({day,ml})),
    training:state.workouts.filter(w=>w.sport==='Corrida'&&w.quality==='verified'&&w.points.length>1)
      .map(w=>({day:workoutDay(w.date,state.settings.zone),metres:w.distance})),
  }
  return <HealthPage data={data} storage="local" month={month} onMonth={setMonth} onMessage={message} actions={{
    save:async(on,patch)=>{
      change(s=>{
        if(!hasHealthConsent(s.settings))return s
        const row=s.checkins.find(v=>v.day===on)
        return {...s,checkins:[{...row,day:on,...patch},...s.checkins.filter(v=>v.day!==on)]}
      })
    },
    consent:async(accepted)=>{
      const time=new Date().toISOString()
      change(s=>({...s,checkins:accepted?s.checkins:[],settings:{...s.settings,healthConsent:accepted,
        consentEvents:[...s.settings.consentEvents,{time,accepted,version:healthConsentVersion}]}}))
    },
    preferences:async(p)=>change(s=>({...s,settings:{...s.settings,healthSleepGoal:p.sleepGoal,waterTarget:p.waterGoal,healthBodyModel:p.bodyModel}})),
    exportRecords:async()=>({version:2,records:state.checkins,exportedAt:new Date().toISOString()}),
    erase:async()=>change(s=>({...s,checkins:[]})),
    water:async(ml)=>addWater(ml),
    undoWater:async()=>undoWater(),
  }}/>
}
