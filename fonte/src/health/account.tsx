import { useEffect,useRef,useState } from 'react'
import { HeartPulse } from 'lucide-react'
import { Link } from 'react-router-dom'
import { accountRequest as request, AccountRequestError } from '../account-client'
import { day,uid,type Checkin } from '../model'
import { Empty } from '../ui'
import { Skeleton, SkeletonHeading, SkeletonLoad } from '../skeleton'
import { healthConsentVersion } from '../wellness.mjs'
import { HealthPage,type HealthData } from './page'
import { usePremiumAccess } from '../premium'

export function AccountWellness(){
  const [data,setData]=useState<HealthData>()
  const [month,setMonth]=useState(day().slice(0,7))
  const [loading,setLoading]=useState(true)
  const [issue,setIssue]=useState('')
  const [notice,setNotice]=useState('')
  const sequence=useRef(0)
  const premium=usePremiumAccess()==='premium'

  async function refresh(){
    const id=++sequence.current
    let next:HealthData
    try {
      next=await request<HealthData>(premium?'wellness/overview?month='+encodeURIComponent(month):'wellness/overview')
    } catch (error) {
      if (!(error instanceof AccountRequestError) || error.code!=='PREMIUM_REQUIRED') throw error
      next=await request<HealthData>('wellness/overview')
    }
    if(id===sequence.current)setData(next)
  }
  useEffect(()=>{
    let active=true
    setLoading(true);setIssue('')
    refresh().catch(error=>{if(active)setIssue(error.message)}).finally(()=>{if(active)setLoading(false)})
    return ()=>{active=false;sequence.current++}
  },[month,premium])
  useEffect(()=>{
    if(!notice)return
    const timeout=setTimeout(()=>setNotice(''),3200)
    return ()=>clearTimeout(timeout)
  },[notice])
  return <div className="account-layout"><header className="account-header"><Link className="text-button" to="/account">Voltar à conta</Link><strong>SportLife</strong></header>
    <main className="account-main">{data?<>{issue&&<p className="info danger" role="alert">{issue}</p>}<HealthPage data={data} storage="conta" month={month} onMonth={setMonth} loading={loading} onMessage={setNotice} actions={{
      save: async(on,patch)=>{
        const {sleep,pain,...other}=patch
        const sleepInput=sleep?{bed:sleep.bed,wake:sleep.wake,rested:sleep.rested,tags:sleep.tags}:undefined
        const painInput=pain?{intensity:pain.intensity,region:pain.region,side:pain.side,flags:pain.flags,note:pain.note}:undefined
        await request('wellness/records/'+on,'PATCH',{...other,sleep:sleepInput,pain:painInput})
        await refresh()
      },
      consent:async accept=>{
        await request('consents','POST',{purpose:'health_processing',action:accept?'accepted':'revoked',version:healthConsentVersion})
        if(!accept)setData(d=>d?{...d,consent:{granted:false,prior:false},records:[],training:[]}:d)
        await refresh()
      },
      preferences:async prefs=>{await request('wellness/preferences','PATCH',prefs);await refresh()},
      exportRecords:()=>request<{version:number;records:Checkin[];exportedAt:string}>('wellness/export'),
      erase:async()=>{await request('wellness/records','DELETE');setData(d=>d?{...d,records:[]}:d);await refresh()},
      water:async ml=>{await request('wellness/water','POST',{id:uid(),ml,day:data.today});await refresh()},
      undoWater:async()=>{
        const last=data.todayWater.at(-1)
        if(last)await request(`wellness/water/${last.id}/reverse`,'POST',{})
        await refresh()
      },
    }}/></>:loading?<SkeletonLoad label="Carregando seus registros de saúde…">
      <SkeletonHeading/>
      <div className="health-stack">
        <Skeleton width="min(23rem, 100%)" height={46}/>
        <div className="panel roomy skeleton-lines"><Skeleton width="38%" height={18}/><Skeleton width="21%" height={34}/><Skeleton width="66%"/></div>
        <div className="health-today-grid">
          {[0,1,2].map(item => <div className="panel roomy skeleton-lines" key={item}><Skeleton width={36} height={36}/><Skeleton width="68%" height={18}/><Skeleton width="80%"/></div>)}
        </div>
      </div>
    </SkeletonLoad>:<Empty icon={HeartPulse} title="Saúde da conta" detail={issue}
      action={<Link className="button secondary" to="/login">Abrir login</Link>}/>}</main>
    {notice&&<div className="toast" role="status">{notice}</div>}
  </div>
}
