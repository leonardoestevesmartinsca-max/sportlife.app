import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { offsetDay, sports } from './domain.mjs'
import { shortDate, uid, type ScheduleItem, type Sport } from './model'
import {
  calendarDate, isScheduleDay, rememberScheduleReminder, scheduleMonthCells, shiftScheduleMonth,
} from './schedule-calendar.mjs'
import { SchedulePush } from './schedule-push'
import { scheduleRequest, useSchedule } from './schedule-store'
import { SkeletonLoad, SkeletonRows } from './skeleton'
import { useSport } from './store'
import { dataOf, Heading, Modal, Select, SportIcon } from './ui'
import './schedule.css'

const weekdays = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb']
const longDate = new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'})
const weekDay = new Intl.DateTimeFormat('pt-BR',{weekday:'long',timeZone:'UTC'})
const monthYear = new Intl.DateTimeFormat('pt-BR',{year:'numeric',month:'long',timeZone:'UTC'})

function MonthCalendar({month, selected, today, byDay, select, changeMonth}:{
  month:string; selected:string; today:string; byDay:Map<string,ScheduleItem[]>
  select:(day:string)=>void; changeMonth:(month:string)=>void
}) {
  const cells = scheduleMonthCells(month)
  return <section className="panel agenda-calendar" aria-labelledby="agenda-month-title">
    <div className="agenda-calendar-header">
      <h2 id="agenda-month-title" aria-live="polite" aria-atomic="true">{monthYear.format(calendarDate(month+'-01'))}</h2>
      <div className="agenda-month-actions" role="group" aria-label="Escolher mês">
        <button type="button" className="icon-button" aria-label="Mês anterior" disabled={month==='1900-01'}
          onClick={()=>changeMonth(shiftScheduleMonth(month,-1))}><ChevronLeft size={19}/></button>
        <button type="button" className="icon-button" aria-label="Próximo mês" disabled={month==='2100-12'}
          onClick={()=>changeMonth(shiftScheduleMonth(month,1))}><ChevronRight size={19}/></button>
      </div>
    </div>
    <div className="agenda-calendar-grid">
      {weekdays.map(name=><span key={name} className="agenda-weekday" aria-hidden="true">{name}</span>)}
      {cells.map((date,index) => {
        if (!date) return <span key={'empty-'+index} aria-hidden="true"/>
        const sessions=byDay.get(date) ?? []
        const summary=sessions.length ? ', '+sessions.length+(sessions.length===1 ? ' sessão' : ' sessões') : ''
        return <button type="button" className="agenda-date" key={date} onClick={()=>select(date)}
          aria-label={longDate.format(calendarDate(date))+summary} aria-current={date===today ? 'date' : undefined}
          aria-pressed={date===selected} data-day={date}>
          <span>{Number(date.slice(-2))}</span>
          <span className="agenda-date-icons" aria-hidden="true">
            {sessions.slice(0,2).map(item=><span key={item.id} data-sport={item.sport}><SportIcon sport={item.sport} size={13}/></span>)}
            {sessions.length>2 && <span className="agenda-more">+{sessions.length-2>99?'99':sessions.length-2}</span>}
          </span>
        </button>
      })}
    </div>
  </section>
}

type WorkoutOption = {id:string; title:string; sport:Sport; date:string}
type WorkoutOptions = {
  sport: Sport
  items: WorkoutOption[]
  failed?: boolean
}

function SessionEditor({item,day,timezone,account,busy,error,onClose,onSave,onRemove}:{
  item?:ScheduleItem; day:string; timezone:string; account:boolean; busy:boolean; error:string
  onClose:()=>void; onSave:(item:ScheduleItem)=>Promise<void>; onRemove:(item:ScheduleItem)=>void
}) {
  const {state}=useSport()
  const workoutsErrorId=useId()
  const [sport,setSport]=useState<Sport>(item?.sport ?? 'Corrida')
  const [workouts,setWorkouts]=useState<WorkoutOptions>()
  const [link,setLink]=useState(item?.workoutId ?? '')
  useEffect(()=>{
    if (!item || !account) return
    const controller=new AbortController()
    scheduleRequest<{items:WorkoutOption[]}>('workouts?sport='+encodeURIComponent(sport),'GET',undefined,controller.signal)
      .then(value=>{
        if (controller.signal.aborted) return
        if (!Array.isArray(value?.items)) throw new Error('Lista de treinos inválida.')
        setWorkouts({sport,items:value.items})
      })
      .catch(()=>{
        if (!controller.signal.aborted) setWorkouts({sport,items:[],failed:true})
      })
    return ()=>controller.abort()
  },[item,account,sport])
  const options=(account ? workouts?.items ?? [] : state.workouts).filter(workout=>workout.sport===sport)
  const workoutsFailed=account && workouts?.sport===sport && workouts.failed
  function submit(event:FormEvent<HTMLFormElement>) {
    const form=dataOf(event)
    const title=String(form.get('title')).trim()
    const date=String(form.get('day'))
    if (!title || !isScheduleDay(date)) return
    void onSave({
      id:item?.id ?? uid(), title, sport, day:date, time:String(form.get('time')),
      minutes:Number(form.get('minutes')), planId:item?.planId ?? null, workoutId:link || null,
      done:Boolean(item?.done || link),
    })
  }

  return <Modal title={item ? 'Editar sessão' : 'Nova sessão'} close={onClose}>
    <form className="stack agenda-form" onSubmit={submit}>
      <label>Nome da sessão<input name="title" maxLength={70} required defaultValue={item?.title}/></label>
      <label>Modalidade<Select name="sport" value={sport} onChange={event=>{setSport(event.target.value as Sport);setWorkouts(undefined);setLink('')}}>
        {sports.map(value=><option key={value}>{value}</option>)}</Select></label>
      <div className="form-grid three">
        <label>Data<input name="day" type="date" min="1900-01-01" max="2100-12-31" defaultValue={item?.day ?? day} required/></label>
        <label>Horário<input name="time" type="time" defaultValue={item?.time ?? '07:00'} required/></label>
        <label>Duração (min)<input name="minutes" type="number" inputMode="numeric" min={1} max={1440} defaultValue={item?.minutes ?? 30} required/></label>
      </div>
      {account && <p className="muted">Fuso da sessão: {item?.timezone ?? timezone}</p>}
      {item && <label>Vincular treino<Select name="workoutId" value={link} aria-describedby={workoutsFailed ? workoutsErrorId : undefined}
        onChange={event=>setLink(event.target.value)}>
        <option value="">Sem treino vinculado</option>
        {link && !options.some(workout=>workout.id===link) && <option value={link}>Atividade vinculada</option>}
        {options.map(workout=><option key={workout.id} value={workout.id}>{workout.title} · {shortDate(workout.date)}</option>)}
      </Select></label>}
      {workoutsFailed && <p id={workoutsErrorId} className="muted" role="status">Não foi possível carregar os treinos para vincular.</p>}
      {error && <p className="info danger" role="alert">{error}</p>}
      <div className="actions">
        {item && <button type="button" className="button secondary" disabled={busy} onClick={()=>onRemove(item)}>Cancelar sessão</button>}
        <button className="button primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar sessão'}</button>
      </div>
    </form>
  </Modal>
}

function SessionRow({item,account,busy,edit,complete,focus=false}:{
  item:ScheduleItem; account:boolean; busy:boolean; edit:()=>void; complete:(done:boolean)=>void; focus?:boolean
}) {
  const row=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if (!focus) return
    row.current?.focus({preventScroll:true})
    row.current?.scrollIntoView?.({block:'nearest'})
  },[focus])
  return <div className={'agenda-session'+(focus?' agenda-session-focused':'')} ref={row} tabIndex={focus?-1:undefined} data-session={item.id}>
    <SportIcon sport={item.sport} size={17}/>
    <div className="agenda-session-copy">
      <strong>{item.title}</strong>
      <small><time dateTime={item.day+'T'+item.time}>{item.time}</time> · {item.sport} · {item.minutes} min</small>
      {item.workoutId && <Link className="text-button" to={(account?'/account/workouts/':'/history/')+item.workoutId}>Ver treino</Link>}
    </div>
    <label className="check-line"><input type="checkbox" aria-label={`Concluída: ${item.title}, ${item.time}`} disabled={busy} checked={Boolean(item.done)} onChange={event=>complete(event.target.checked)}/>Concluída</label>
    <button type="button" className="button secondary" aria-label={`Editar sessão: ${item.title}, ${item.time}`} disabled={busy} onClick={edit}>Editar</button>
  </div>
}

export function SchedulePage() {
  const {state,items,localItems,today,timezone,refresh,createItems,updateItem,removeItem}=useSchedule()
  const {message}=useSport()
  const [params]=useSearchParams()
  const incoming=params.get('activity')
  const targetId=incoming && /^[A-Za-z0-9_-]{1,96}$/.test(incoming) ? incoming : null
  const targetDay=params.get('day')
  const reminder=params.get('reminder')==='1'
  const targetEntry=targetId ? items.find(item=>item.id===targetId) : undefined
  const pendingTarget=targetEntry?.day ?? (isScheduleDay(targetDay) ? targetDay : null)
  const [selected,setSelected]=useState<string>()
  const [month,setMonth]=useState<string>()
  const [week,setWeek]=useState<string>()
  const [editor,setEditor]=useState<{day:string;item?:ScheduleItem}>()
  const [cancel,setCancel]=useState<ScheduleItem>()
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const active=useRef(false)
  const account=state.mode==='account'
  const ready=account || state.mode==='device'
  const selectedDay=selected ?? pendingTarget ?? today
  const currentMonth=month ?? selectedDay.slice(0,7)
  const start=week ?? today
  const days=Array.from({length:7},(_,index)=>offsetDay(start,index))
  const byDay=useMemo(()=>{
    const result=new Map<string,ScheduleItem[]>()
    for (const item of items) {
      const current=result.get(item.day)
      if (current) current.push(item)
      else result.set(item.day,[item])
    }
    result.forEach(sessions=>sessions.sort((a,b)=>a.time.localeCompare(b.time)||a.title.localeCompare(b.title,'pt-BR')))
    return result
  },[items])
  const missing=account ? localItems.filter(item=>!items.some(row=>row.id===item.id)) : []

  useEffect(()=>{
    if (!pendingTarget) return
    setSelected(pendingTarget)
    setMonth(pendingTarget.slice(0,7))
  },[pendingTarget,targetId])

  function select(day:string) {
    setSelected(day)
    setMonth(day.slice(0,7))
  }
  function newSession(day:string) {
    setError('')
    setEditor({day})
  }
  async function act(operation:()=>Promise<void>) {
    if (active.current) return
    active.current=true
    setBusy(true)
    setError('')
    try {await operation()}
    catch (issue) {setError(issue instanceof Error ? issue.message : 'Não foi possível atualizar a agenda.')}
    finally {active.current=false;setBusy(false)}
  }
  async function save(item:ScheduleItem) {
    await act(async ()=>{
      if (editor?.item) {
        const {id,timezone:_,...patch}=item
        await updateItem(id,patch)
      } else await createItems([item])
      select(item.day)
      if (item.day<start || item.day>days[6]) setWeek(item.day)
      setEditor(undefined)
      message('Sessão salva.')
    })
  }
  function renderSessions(day:string,highlight=false) {
    const sessions=byDay.get(day)
    return sessions?.length ? sessions.map(item=><SessionRow key={item.id} item={item} account={account} busy={busy}
      focus={highlight && item.id===targetId} edit={()=>{setError('');setEditor({day,item})}}
      complete={done=>void act(()=>updateItem(item.id,{done}))}/>) : <p className="muted">Sem sessões agendadas.</p>
  }

  return <div className="agenda-page">
    <Heading title="Agenda" subtitle="Sessões planejadas e concluídas"
      action={<button type="button" className="button primary" disabled={!ready || busy} onClick={()=>newSession(selectedDay)}><Plus size={17}/>Nova sessão</button>}/>
    {state.mode==='loading' && <SkeletonLoad label="Carregando agenda…"><SkeletonRows count={4}/></SkeletonLoad>}
    {state.mode==='error' && <div className="panel roomy stack compact"><p role="alert">{state.message}</p>
      <button className="button secondary" onClick={()=>void refresh()}>Tentar novamente</button></div>}
    {ready && <>
      {reminder && targetId && !targetEntry && <p className="info" role="status">{account
        ? 'A sessão deste lembrete não está mais na sua agenda.'
        : 'Entre na conta para abrir esta sessão.'}
        {state.mode==='device' && state.signIn && pendingTarget && <> <Link className="text-button" to="/login"
          onClick={()=>rememberScheduleReminder(pendingTarget,targetId)}>Entrar na conta</Link></>}</p>}
      {error && !editor && !cancel && <p className="info danger" role="alert">{error}</p>}
      <div className="agenda-month-layout">
        <MonthCalendar month={currentMonth} today={today} selected={selectedDay} byDay={byDay} select={select}
          changeMonth={value=>select(value===today.slice(0,7)?today:value+'-01')}/>
        <section className="panel agenda-selected" aria-labelledby="agenda-selected-title">
          <header className="panel-heading"><div>
            <h2 id="agenda-selected-title">{longDate.format(calendarDate(selectedDay))}</h2>
            <p>Sessões do dia</p></div>
            <button type="button" className="icon-button" aria-label="Agendar neste dia" disabled={busy} onClick={()=>newSession(selectedDay)}><Plus size={18}/></button>
          </header>
          {renderSessions(selectedDay,true)}
        </section>
      </div>
      {state.mode==='account' ? <SchedulePush push={state.snapshot.push}/> :
        <section className="panel agenda-push">
          <div className="caption-icon"><span className="icon-tile rose"><CalendarDays size={18}/></span><div>
            <h2>{import.meta.env.MODE==='github-pages' ? 'Agenda da conta' : 'Agenda deste dispositivo'}</h2><p>Lembretes com o app fechado exigem o serviço de notificações.</p>
          </div></div>
          {state.signIn && <Link className="button secondary" to="/login">Entrar na conta</Link>}
        </section>}
      {missing.length>0 && <section className="panel agenda-push">
        <div><h2>Sessões deste navegador</h2><p className="muted">Importe para consultar estes agendamentos na conta.</p></div>
        <button type="button" className="button secondary" disabled={busy} onClick={()=>void act(async ()=>{
          let count=0
          for (let i=0;i<missing.length;i+=25) count+=await createItems(missing.slice(i,i+25).map(item=>({...item,workoutId:null})))
          message(count===1?'1 sessão importada.':count+' sessões importadas.')
        })}>Importar sessões</button>
      </section>}
      <section aria-labelledby="agenda-week-title" className="agenda-week">
        <div className="agenda-week-header">
          <div><h2 id="agenda-week-title">Visão semanal</h2><p className="muted">{shortDate(start)} a {shortDate(days[6])}</p></div>
          <div className="actions">
            <button type="button" className="button secondary" disabled={start<='1900-01-07'} onClick={()=>setWeek(offsetDay(start,-7))}>Semana anterior</button>
            <button type="button" className="button secondary" onClick={()=>{setWeek(today);select(today)}}>Hoje</button>
            <button type="button" className="button secondary" disabled={start>='2100-12-25'} onClick={()=>setWeek(offsetDay(start,7))}>Próxima semana</button>
          </div>
        </div>
        <div className="agenda-days">
          {days.map(date=><section className={'panel agenda-day'+(date===today?' current':'')} key={date}>
            <div className="panel-heading"><div><h3>{weekDay.format(calendarDate(date))}</h3><p>{shortDate(date)}</p></div>
              <button type="button" className="icon-button" disabled={busy} aria-label={'Criar sessão em '+shortDate(date)}
                onClick={()=>newSession(date)}><Plus size={17}/></button></div>
            {renderSessions(date)}
          </section>)}
        </div>
      </section>
    </>}
    {editor && <SessionEditor key={editor.item?.id ?? editor.day} {...editor} timezone={timezone} account={account} busy={busy} error={error}
      onClose={()=>{if(!busy){setError('');setEditor(undefined)}}} onSave={save}
      onRemove={item=>{setError('');setCancel(item);setEditor(undefined)}}/>}
    {cancel && <Modal title="Cancelar sessão?" close={()=>{if(!busy){setError('');setCancel(undefined)}}}>
      <p className="agenda-session-copy">{cancel.title} será removida da agenda.</p>
      {error && <p className="info danger" role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="button secondary" disabled={busy} onClick={()=>{setCancel(undefined);setError('')}}>Voltar</button>
        <button type="button" className="button primary" disabled={busy} onClick={()=>void act(async ()=>{
          await removeItem(cancel.id)
          setCancel(undefined)
          message('Sessão cancelada.')
        })}>Confirmar cancelamento</button>
      </div>
    </Modal>}
  </div>
}
