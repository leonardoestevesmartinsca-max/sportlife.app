import {useState} from 'react'
import {curriculum,caution} from './training-curriculum'
import {useSport} from './store'
import {offsetDay} from './domain.mjs'
import {shortDate,type PlanProgress} from './model'
import {dataOf,Select} from './ui'

export function TrainingHomologation(){
  const {state,today,confirmChange}=useSport()
  const [planId,setPlanId]=useState(curriculum[0].id)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const plan=curriculum.find(p=>p.id===planId)!
  const progress=state.planProgress.find(p=>p.id===planId)
  const sessions=plan.weeks.flatMap(w=>w.days).filter(d=>d.type==='workout')
  const done=sessions.filter(d=>progress?.sessions[d.id]?.status==='done').length
  const next=sessions.find(d=>!progress?.sessions[d.id])
  async function update(newProgress:PlanProgress){
    if(busy)return
    setBusy(true);setError('')
    try{await confirmChange(s=>({...s,planProgress:[...s.planProgress.filter(p=>p.id!==newProgress.id),newProgress]}))}
    catch{setError('Não foi possível salvar o andamento. Tente novamente.')}
    finally{setBusy(false)}
  }
  return <section className="panel roomy stack">
    <h2>Homologação dos novos planos</h2><p>Prévia editorial. Os planos aguardam revisão profissional e não estão disponíveis para prática.</p>
    <label>Plano<Select value={planId} onChange={e=>setPlanId(e.target.value)}>{curriculum.map(p=><option key={p.id} value={p.id}>{p.sport} · {p.title} · {p.weeks.length} semanas</option>)}</Select></label>
    <div>{plan.level} · {plan.weeks.length} semanas · {plan.goal}</div><p>Pré-requisito: {plan.prerequisite}</p><p>{caution}</p>
    {!progress?<form className="stack" onSubmit={e=>{
      const fields=dataOf(e)
      void update({id:plan.id,version:plan.version,start:String(fields.get('start')),paused:false,sessions:{}})
    }}><label>Data de início<input name="start" type="date" required defaultValue={today}/></label><button className="button secondary" disabled={busy}>Simular início do plano</button></form>:
    <><p>{done} de {sessions.length} treinos concluídos · {Math.round(done/sessions.length*100)}%</p>
    {next&&<p>Próximo treino: {next.title}</p>}<button className="button secondary" disabled={busy} onClick={()=>void update({...progress,paused:!progress.paused})}>{progress.paused?'Retomar':'Pausar'}</button></>}
    {error&&<p role="alert">{error}</p>}
    {plan.weeks.map(w=><details key={w.number} open={w.number===1||undefined}><summary>Semana {w.number}</summary><ol>{w.days.map((d,i)=><li key={d.id}><strong>{d.title}</strong>{d.minutes>0&&' · '+d.minutes+' min'}{progress&&' · '+shortDate(offsetDay(progress.start,(w.number-1)*7+i))}<p>{d.description}</p>
      {progress&&d.type==='workout'&&<div className="actions">{(['done','skipped','reopen'] as const).map(status=><button className="text-button" type="button" key={status} disabled={busy||progress.paused} onClick={()=>{
        const entries={...progress.sessions}
        if(status==='reopen')delete entries[d.id]
        else entries[d.id]={status,date:new Date().toISOString()}
        void update({...progress,sessions:entries})
      }}>{status==='done'?'Concluir':status==='skipped'?'Pular':'Reabrir'}</button>)}<small>{progress.sessions[d.id]?.status==='done'?'Concluído':progress.sessions[d.id]?.status==='skipped'?'Pulado':'Pendente'}</small></div>}
    </li>)}</ol></details>)}
  </section>
}
