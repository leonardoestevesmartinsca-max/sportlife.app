import {useEffect,useState} from 'react'
import {readSocial} from './pages-service'
import {formatClock} from './model'
import {Select} from './ui'
export function Podium(){
  const [scope,setScope]=useState('personal'),[metres,setMetres]=useState('5000')
  const [result,setResult]=useState<{period:string;rows:{id:string;place:number;name:string;seconds:number}[]}>()
  const [error,setError]=useState('')
  useEffect(()=>{const c=new AbortController();setResult(undefined);setError('')
    readSocial<NonNullable<typeof result>>('podium?'+new URLSearchParams({scope,metres}),c.signal).then(setResult).catch(e=>{if(!c.signal.aborted)setError(e.message)})
    return ()=>c.abort()},[scope,metres])
  return <section className="panel roomy stack"><h2>Pódio da corrida</h2><div className="form-grid"><label>Classificação<Select value={scope} onChange={e=>setScope(e.target.value)}>{Object.entries({personal:'Pessoal',world:'Mundial',country:'Nacional',state:'Estado',city:'Cidade'}).map(([k,v])=><option value={k} key={k}>{v}</option>)}</Select></label><label>Distância<Select value={metres} onChange={e=>setMetres(e.target.value)}><option value="5000">5 km</option><option value="10000">10 km</option></Select></label></div>{result?<><p>{result.period} · Melhor trecho contínuo com GPS</p>{result.rows.map((r,i)=><div className="line-row" key={i}><span>{r.place}º · {r.name}</span><strong>{formatClock(r.seconds)}</strong></div>)}{!result.rows.length&&<p>Nenhum tempo elegível.</p>}</>:<p role="status">{error||'Carregando…'}</p>}</section>
}
