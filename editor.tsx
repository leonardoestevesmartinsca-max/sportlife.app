import { useState, type FormEvent } from 'react'
import { Frown, Meh, Smile, SmilePlus, CloudRain, Check, Moon, HeartPulse } from 'lucide-react'
import { Modal } from '../ui'
import type { Checkin,HealthPatch,HealthPreferences,MoodEntry,PainEntry,SleepEntry } from '../model'
import { durationLabel,moodLabels,moodTags,sleepMinutes,sleepTags,wakeLabels } from '../wellness.mjs'
import { Tags } from './controls'
import { emptyPain,PainFields } from './pain'

export type Mode='wizard'|'sleep'|'mood'|'pain'
const phases=['Sono','Humor','Dor']
const icons=[Frown,CloudRain,Meh,Smile,SmilePlus]
const emptySleep: SleepEntry={bed:'',wake:'',minutes:0,rested:null,tags:[]}
const emptyMood: MoodEntry={rating:0,tags:[]}

export function HealthEditor({mode,day,current,prefs,close,save}:{mode:Mode;day:string;current?:Checkin;prefs:HealthPreferences;
  close:()=>void;save:(day:string,patch:HealthPatch,bodyModel:string)=>Promise<void>}){
  const wizard=mode==='wizard'
  const [step,setStep]=useState(mode==='mood'?1:mode==='pain'?2:0)
  const [sleep,setSleep]=useState(current?.sleep??emptySleep)
  const [mood,setMood]=useState(current?.mood??emptyMood)
  const [pain,setPain]=useState(current?.pain??emptyPain)
  const [body,setBody]=useState(prefs.bodyModel)
  const [expanded,setExpanded]=useState(Boolean(current?.pain?.intensity||current?.pain?.flags.length||current?.pain?.note))
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const duration=sleepMinutes(sleep.bed,sleep.wake)
  async function complete(patch:HealthPatch){
    setError('');setBusy(true)
    try {await save(day,patch,body);close()} catch(issue){setError(issue instanceof Error?issue.message:'Tente salvar novamente.')}
    finally{setBusy(false)}
  }
  function sendPain(updated:PainEntry){
    const final=updated.intensity?updated:{...updated,region:null,side:null,persistent:false}
    complete(wizard?{sleep:{...sleep,minutes:duration??0},mood,pain:final}:{pain:final})
  }
  function next(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    setError('')
    if(step===0){
      if(!duration){setError('Informe horários de sono diferentes e no formato 00:00.');return}
      if(wizard)setStep(1)
      else complete({sleep:{...sleep,minutes:duration}})
    }else if(step===1){
      if(!mood.rating){setError('Escolha como você se sente hoje.');return}
      if(wizard)setStep(2)
      else complete({mood})
    }else {
      if(pain.intensity>0&&(!pain.region||!pain.side)){setError('Selecione a região e o lado da dor.');return}
      sendPain(pain)
    }
  }
  return <Modal title={wizard?'Check-in rápido':`Registrar ${phases[step].toLowerCase()}`} close={close}>
    {wizard&&<ol className="health-steps" aria-label="Etapas do check-in">{phases.map((phase,i)=>
      <li key={phase} aria-current={i===step?'step':undefined}><span>{i<step?<Check size={14}/>:i+1}</span>{phase}</li>)}</ol>}
    <form className="health-stack health-editor" onSubmit={next}>
      {step===0&&<>
        <div className="form-grid"><label>Fui dormir<input type="time" required value={sleep.bed} onChange={e=>setSleep({...sleep,bed:e.target.value,minutes:0})}/></label>
          <label>Acordei<input type="time" required value={sleep.wake} onChange={e=>setSleep({...sleep,wake:e.target.value,minutes:0})}/></label></div>
        {duration!==null&&duration>0&&<p className="info"><Moon size={16}/> <strong>{durationLabel(duration)} de sono</strong> · meta {durationLabel(prefs.sleepGoal)}</p>}
        <fieldset className="health-scale"><legend>Como você acordou?</legend><div>{wakeLabels.map((label,i)=>
          <button type="button" key={label} aria-pressed={sleep.rested===i+1} onClick={()=>setSleep({...sleep,rested:i+1})}><strong>{i+1}</strong><small>{label}</small></button>)}</div></fieldset>
        <Tags label="O que influenciou seu sono?" choices={sleepTags} value={sleep.tags} set={tags=>setSleep({...sleep,tags})}/>
      </>}
      {step===1&&<>
        <fieldset className="health-scale"><legend>Como você está hoje?</legend><div>{moodLabels.map((label,i)=>{
          const Icon=icons[i]
          return <button type="button" key={label} aria-pressed={mood.rating===i+1} onClick={()=>setMood({...mood,rating:i+1})}><Icon size={21}/><small>{label}</small></button>
        })}</div></fieldset>
        <Tags label="O que influenciou seu humor?" choices={moodTags} value={mood.tags} set={tags=>setMood({...mood,tags})}/>
      </>}
      {step===2&&(!expanded?<div className="health-pain-choice"><HeartPulse size={24}/><h3>Sentiu alguma dor ou sintoma hoje?</h3>
        <button type="button" className="button primary" disabled={busy} onClick={()=>sendPain(emptyPain)}><Check size={17}/>Concluir sem dor</button>
        <button type="button" className="button secondary" onClick={()=>setExpanded(true)}>Registrar dor ou sintoma</button>
      </div>:<PainFields value={pain} set={setPain} bodyModel={body} setModel={setBody}/>)}
      {error&&<p className="info danger" role="alert">{error}</p>}
      <div className="actions health-editor-actions">
        {wizard&&step>0?<button type="button" className="button secondary" disabled={busy} onClick={()=>{setError('');setStep(n=>n-1)}}>Voltar</button>:
          <button type="button" className="button secondary" disabled={busy} onClick={close}>Cancelar</button>}
        {(step<2||expanded)&&<button className="button primary" disabled={busy}>{busy?'Salvando…':wizard&&step<2?'Continuar':wizard?'Concluir check-in':'Salvar registro'}</button>}
      </div>
    </form>
  </Modal>
}
