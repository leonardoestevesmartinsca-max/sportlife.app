import {useEffect,useState} from 'react'
import countries from './countries.json'
import {Select} from './ui'
export function Region({initial}:{initial?:{country:string;uf:string;cityId:string}}){
  const [country,setCountry]=useState(initial?.country||''),[uf,setUf]=useState(initial?.uf||''),[city,setCity]=useState(initial?.cityId||'')
  const [cities,setCities]=useState<Record<string,[string,string]>>({}),[error,fail]=useState(false)
  useEffect(()=>{if(country!=='BR')return;const c=new AbortController()
    fetch(new URL('municipios.json',document.baseURI),{signal:c.signal}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(setCities).catch(()=>{if(!c.signal.aborted)fail(true)})
    return ()=>c.abort()},[country])
  const labels=new Intl.DisplayNames('pt-BR',{type:'region'})
  return <fieldset className="stack compact"><legend>Região para o pódio</legend><label>País<Select name="country" value={country} onChange={e=>{setCountry(e.target.value);setUf('');setCity('')}}><option value="">Não informar</option>{countries.map(k=>[k,labels.of(k)||k]).sort((a,b)=>a[1].localeCompare(b[1],'pt-BR')).map(([k,n])=><option key={k} value={k}>{n}</option>)}</Select></label>
    {country==='BR'&&<><label>Estado<Select name="uf" value={uf} onChange={e=>{setUf(e.target.value);setCity('')}}><option value="">Não informar</option>{[...new Set(Object.values(cities).map(c=>c[1]))].sort().map(k=><option key={k}>{k}</option>)}</Select></label><label>Município<Select name="cityId" value={city} onChange={e=>setCity(e.target.value)}><option value="">Não informar</option>{Object.entries(cities).filter(([,c])=>c[1]===uf).sort((a,b)=>a[1][0].localeCompare(b[1][0],'pt-BR')).map(([id,c])=><option key={id} value={id}>{c[0]}</option>)}</Select></label>{error&&<p role="alert">Municípios indisponíveis.</p>}</>}</fieldset>
}
