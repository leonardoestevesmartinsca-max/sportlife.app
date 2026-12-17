import { useEffect, useRef, type CSSProperties } from 'react'
import { CalendarDays, Droplet, HeartPulse, Moon, Route, Smile } from 'lucide-react'
import { km, number, shortDate, type Checkin } from '../model'
import { durationLabel,lastDays,monthDays,sleepTrainingContrast,weeklyDebt } from '../wellness.mjs'
import { Pills } from './controls'
import { Skeleton, SkeletonLoad } from '../skeleton'

type Point={day:string;value:number|null}
const colors={violet:'--violet',blue:'--water',green:'--positive',rose:'--primary-highlight'}
type Color=keyof typeof colors

function Line({points,max,color}:{points:Point[];max:number;color:Color}){
  const ref=useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    const canvas=ref.current,ctx=canvas?.getContext('2d')
    if(!canvas||!ctx)return
    const tone=getComputedStyle(canvas).getPropertyValue(colors[color])
    ctx.clearRect(0,0,canvas.width,canvas.height);ctx.strokeStyle=`hsl(${tone})`;ctx.fillStyle=ctx.strokeStyle;ctx.lineWidth=4
    const dx=(canvas.width-16)/Math.max(1,points.length-1)
    let previous:[number,number]|null=null
    points.forEach((point,i)=>{
      if(point.value===null){previous=null;return}
      const x=8+dx*i,y=8+(canvas.height-16)*(1-point.value/max)
      if(previous){ctx.beginPath();ctx.moveTo(...previous);ctx.lineTo(x,y);ctx.stroke()}
      ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fill()
      previous=[x,y]
    })
  },[points,max,color])
  return <canvas ref={ref} width={640} height={140} aria-hidden="true"/>
}
function Chart({title,points,format,color,max,line=false}:{title:string;points:Point[];format:(n:number)=>string;color:Color;max:number;line?:boolean}){
  const Icon={violet:Moon,blue:Droplet,green:Smile,rose:HeartPulse}[color]
  const hasValues=points.some(p=>p.value!==null)
  return <article className={`panel roomy health-chart ${color}`}>
    <div className="caption-icon"><span className={`icon-tile ${color}`}><Icon size={18}/></span><h3>{title}</h3></div>
    {hasValues?<><div className="health-chart-plot" aria-hidden="true">
      {line?<Line points={points} max={max} color={color}/>:<div className="health-bars">{points.map(p=><div key={p.day}
        title={`${shortDate(p.day)} · ${p.value===null?'Sem registro':format(p.value)}`}
        style={{'--fill':`${p.value===null?0:Math.min(100,p.value/max*100)}%`} as CSSProperties}><span/></div>)}</div>}
    </div>
    <div className="health-chart-dates" aria-hidden="true"><span>{shortDate(points[0].day)}</span><span>{shortDate(points[points.length-1].day)}</span></div>
    <details><summary>Ver valores por dia</summary><dl className="health-chart-values">{points.map(p=><div key={p.day}><dt>{shortDate(p.day)}</dt><dd>{p.value===null?'Sem registro':format(p.value)}</dd></div>)}</dl></details></>
    :<p className="muted">Nenhum registro neste período.</p>}
  </article>
}

export function HealthHistory({today,month,setMonth,period,setPeriod,records,water,training,goal,loading,hasConsent}:{
  today:string;month:string;setMonth:(m:string)=>void;period:'7 dias'|'30 dias'|'Mensal';setPeriod:(p:'7 dias'|'30 dias'|'Mensal')=>void;
  records:Checkin[];water:{day:string;ml:number}[];training:{day:string;metres:number}[];goal:number;loading?:boolean;hasConsent:boolean}){
  const days=period==='Mensal'?monthDays(month).filter(day=>day<=today):lastDays(today,period==='7 dias'?7:30)
  const byDay=new Map(records.map(row=>[row.day,row]))
  const hydration=new Map(water.map(row=>[row.day,row.ml]))
  const make=(value:(r?:Checkin)=>number|null)=>days.map(day=>({day,value:value(byDay.get(day))}))
  const sleepPoints=make(r=>r?.sleep?.minutes??null)
  const waterPoints=days.map(day=>({day,value:hydration.get(day)??null}))
  const debt=weeklyDebt(records,today,goal)
  const contrast=sleepTrainingContrast(records,training,days)
  return <div className="health-stack">
    <div className="health-history-controls"><Pills choices={['7 dias','30 dias','Mensal'] as const} value={period} select={setPeriod} label="Período do histórico"/>
      {period==='Mensal'&&<label><CalendarDays size={16}/> Mês<input type="month" min="1900-01" max={today.slice(0,7)} value={month} onChange={e=>{if(e.target.value)setMonth(e.target.value)}}/></label>}
    </div>
    {loading?<SkeletonLoad label="Carregando histórico…" className="health-history-grid">
      {Array.from({length: hasConsent ? 4 : 1}, (_, index) => <div key={index} className="panel roomy skeleton-lines">
        <Skeleton width="46%" height={18}/>
        <Skeleton height={130}/>
        <Skeleton width="40%" height={12}/>
      </div>)}
    </SkeletonLoad>:<>
      {!hasConsent&&<p className="info">Autorize o uso de dados de saúde para consultar sono, humor e dor. O histórico de hidratação continua disponível.</p>}
      <div className="health-history-grid">
        {hasConsent&&<Chart title="Sono" color="violet" points={sleepPoints} format={durationLabel} max={Math.max(goal,...sleepPoints.map(p=>p.value??0))}/>}
        <Chart title="Água" color="blue" points={waterPoints} format={v=>`${number(v/1000,2)} L`} max={Math.max(1000,...waterPoints.map(p=>p.value??0))}/>
        {hasConsent&&<>
          <Chart title="Humor" color="green" points={make(r=>r?.mood?.rating??null)} format={v=>`${v}/5`} max={5} line/>
          <Chart title="Pico de dor" color="rose" points={make(r=>r?.pain?.intensity??null)} format={v=>`${v}/10`} max={10} line/>
        </>}
      </div>
      {hasConsent&&<div className="health-history-grid">
        <section className="panel roomy"><div className="caption-icon"><span className="icon-tile violet"><Moon size={19}/></span><div><h3>Dívida de sono</h3><p>Últimos 7 dias · meta {durationLabel(goal)} por noite</p></div></div>
          <p className="health-big">{debt.nights?durationLabel(debt.minutes):'—'}</p>
          <p className="muted">{debt.nights? `${debt.nights} de 7 noites registradas. O cálculo soma o tempo abaixo da meta nas noites registradas.`:'Registre seu sono para acompanhar quanto tempo faltou para atingir a meta.'}</p>
        </section>
        <section className="panel roomy"><div className="caption-icon"><span className="icon-tile amber"><Route size={19}/></span><div><h3>Sono × Treino</h3><p>Distância média nos dias de corrida com GPS</p></div></div>
          {contrast?<><div className="health-contrast"><div><strong>{km(contrast.rested.metres/contrast.rested.n,1)} km</strong><small>7 h ou mais · {contrast.rested.n} dias</small></div>
            <div><strong>{km(contrast.short.metres/contrast.short.n,1)} km</strong><small>Menos de 6 h · {contrast.short.n} dias</small></div></div><p className="muted">Comparação dos seus registros. Outros fatores também podem influenciar o treino.</p></>
          :<p className="muted">A comparação aparece com pelo menos dois dias de corrida com GPS em cada faixa de sono, 7 h ou mais e menos de 6 h.</p>}
        </section>
      </div>}
    </>}
  </div>
}
