import { useState, type CSSProperties } from 'react'
import { AlertTriangle } from 'lucide-react'
import { warningFlags } from '../wellness.mjs'
import type { PainEntry } from '../model'
import { Pills, Select } from './controls'

type Side = 'Esquerdo'|'Direito'|'Ambos'|'Central'
type Mark = {region:string;x:number;y:number;side:Side}
const center=(region:string,y:number):Mark=>({region,x:50,y,side:'Central'})
const pair=(region:string,x:number,y:number,back=false):Mark[]=>[
  {region,x,y,side:back?'Esquerdo':'Direito'},
  {region,x:100-x,y,side:back?'Direito':'Esquerdo'},
]
const front=[
  center('Cabeça',9),center('Cervical',15),...pair('Ombro',37,21),...pair('Braço',33,28),
  ...pair('Cotovelo',28,34),...pair('Punho e mão',18,44),center('Peito',25),
  center('Abdômen',34),...pair('Quadril',41,45),...pair('Coxa',41,56),...pair('Joelho',39,64),
  ...pair('Canela',38,74),...pair('Tornozelo',37,84),...pair('Pé',36,90),
]
const back=[
  center('Cabeça',9),center('Cervical',15),...pair('Ombro',37,21,true),...pair('Braço',33,28,true),
  ...pair('Cotovelo',28,34,true),...pair('Punho e mão',18,44,true),center('Costas',24),
  center('Lombar',35),...pair('Quadril',40,45,true),...pair('Posterior de coxa',40,56,true),
  ...pair('Joelho',39,65,true),...pair('Panturrilha',37,74,true),...pair('Tornozelo',37,84,true),
  ...pair('Calcanhar',35,89,true),
]
const regions=[...new Set([...front,...back].map(v=>v.region))].sort((a,b)=>a.localeCompare(b,'pt-BR'))
const central=new Set([...front,...back].filter(v=>v.side==='Central').map(v=>v.region))
export const emptyPain: PainEntry={intensity:0,region:null,side:null,flags:[],note:''}

export function painLabel(intensity:number) {
  return intensity===0?'Sem dor':intensity<=3?'Leve':intensity<=6?'Moderada':'Forte'
}

export function SafetyAlert({level,pain}:{level:string;pain?:PainEntry}) {
  if(level==='critical'){
    return <aside role="status" className="info danger health-alert"><AlertTriangle size={18}/><div><strong>Interrompa o esforço</strong>
      <p>Evite treinar a área afetada e procure avaliação médica. Em caso de dor no peito, desmaio ou falta de ar intensa, ligue para o <a href="tel:192">SAMU 192</a>.</p>
    </div></aside>
  }
  if(level==='persistent'&&pain?.region){
    return <aside role="status" className="info health-alert"><AlertTriangle size={18}/><div><strong>Dor persistente em {pain.region.toLocaleLowerCase('pt-BR')}</strong>
      <p>Evite sobrecarregar a região e procure avaliação com fisioterapeuta ou médico.</p></div></aside>
  }
  return null
}

export function PainFields({value,set,bodyModel,setModel}:{value:PainEntry;set:(p:PainEntry)=>void;bodyModel:string;setModel:(model:string)=>void}){
  const [face,setFace]=useState<'Frente'|'Costas'>('Frente')
  const points=face==='Frente'?front:back
  const patch=(fields:Partial<PainEntry>)=>set({...value,...fields})
  const activeRegion=value.region??''
  const availableRegions=activeRegion&&!regions.includes(activeRegion)?[activeRegion,...regions]:regions
  return <div className="health-stack">
    <div className="health-range-label"><label htmlFor="pain-scale">Intensidade da dor</label><strong>{value.intensity}/10 · {painLabel(value.intensity)}</strong></div>
    <input id="pain-scale" type="range" min={0} max={10} step={1} value={value.intensity}
      aria-valuetext={painLabel(value.intensity)} onChange={e=>patch({intensity:Number(e.target.value)})}/>
    <div className="health-body-layout">
      <div className="health-map-wrap">
        <Pills choices={['Frente','Costas'] as const} value={face} select={setFace} label="Vista do mapa corporal"/>
        <div className={`health-body-map ${face==='Costas'?'back':''} ${bodyModel==='feminino'?'female':''}`} role="group" aria-label={`Mapa corporal, ${face.toLowerCase()}`}>
          {points.map(point=>{
            const selected=activeRegion===point.region&&(value.side===point.side||(value.side==='Ambos'&&point.side!=='Central'))
            return <button key={point.region+point.side} type="button" className="health-map-point" style={{'--x':`${point.x}%`,'--y':`${point.y}%`} as CSSProperties}
              aria-label={point.region+(point.side==='Central'?'':`, lado ${point.side.toLowerCase()}`)} title={point.region} aria-pressed={selected}
              onClick={()=>patch({region:point.region,side:point.side,intensity:value.intensity||1})}><span/></button>
          })}
        </div>
      </div>
      <div className="health-stack body-controls">
        <label>Modelo corporal<Select value={bodyModel} onChange={e=>setModel(e.target.value)}>
          <option value="neutro">Padrão</option><option value="feminino">Feminino</option><option value="masculino">Masculino</option>
        </Select></label>
        <label>Região<Select value={activeRegion} onChange={e=>{
          const region=e.target.value
          patch({region:region||null,side:region?(central.has(region)?'Central':'Ambos'):null,intensity:region?value.intensity||1:value.intensity})
        }}><option value="">Selecione uma região</option>{availableRegions.map(region=><option key={region}>{region}</option>)}</Select></label>
        {activeRegion&&!central.has(activeRegion)&&<label>Lado<Select value={value.side??''} onChange={e=>patch({side:e.target.value})}>
          {['Esquerdo','Direito','Ambos'].map(side=><option key={side}>{side}</option>)}</Select></label>}
      </div>
    </div>
    <fieldset className="health-warning-fields"><legend>Sinais de alerta</legend>{Object.entries(warningFlags).map(([flag,label])=>
      <label className="check-line" key={flag}><input type="checkbox" checked={value.flags.includes(flag)} onChange={e=>
        patch({flags:e.target.checked?[...value.flags,flag]:value.flags.filter(v=>v!==flag)})}/>{label}</label>)}</fieldset>
    <label>Observações <span className="muted">opcional</span><textarea maxLength={400} rows={3} value={value.note} onChange={e=>patch({note:e.target.value})} placeholder="Onde e quando sentiu o incômodo?"/></label>
    <SafetyAlert level={value.intensity>=8||value.flags.length?'critical':'none'} pain={value}/>
  </div>
}
