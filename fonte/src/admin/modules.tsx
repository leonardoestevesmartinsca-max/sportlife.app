import { sports } from '../domain.mjs'
import { useEffect,useState,type ReactNode } from 'react'
import { Activity, CalendarRange, Flag, ListFilter, LockKeyhole, Plus, ShieldCheck, UsersRound } from 'lucide-react'
import { api } from './client'
import { currency, ErrorBox, Loading, miniId, ptNumber, shortDate, Status, type Field, type Mutation } from './ui'

export type Row=Record<string,unknown>
export type Viewer={id:string;name:string;role:string;permissions:string[];environment:string}
type Paged={data:Row[];next_cursor?:string|null}
type Dash={accounts:{total:number;new:number;previous:number;restricted:number};activities:{sport:string;total:number}[];
  flags:{enabled:number}|null;reports:{pending:number}|null;trend:{day:string;total:number}[];active:number;updated_at:string}
export type Section='dashboard'|'users'|'admins'|'activities'|'moderation'|'plans'|'flags'|'settings'|'audit'
export const permitted=(viewer:Viewer,permission:string)=>viewer.permissions.includes('*')||viewer.permissions.includes(permission)
export const roles:Record<string,string>={super_admin:'Super administrador',admin:'Administrador',operations:'Gerência operacional',moderator:'Moderação',support:'Suporte',analyst:'Análise',finance:'Financeiro',marketing:'Comunicação'}
const text=(value:unknown)=>String(value??'—')

function useData<T>(path:string,revision:number){
  const [data,setData]=useState<T>()
  const [error,setError]=useState<unknown>()
  const [retry,setRetry]=useState(0)
  useEffect(()=>{
    let canceled=false
    setData(undefined);setError(undefined)
    api<T>(path).then(value=>{if(!canceled)setData(value)}).catch(issue=>{if(!canceled)setError(issue)})
    return ()=>{canceled=true}
  },[path,revision,retry])
  return {data,error,retry:()=>setRetry(value=>value+1)}
}

export function Dashboard({days,change,revision,open}:{days:string;change:(days:string)=>void;revision:number;open:(s:Section)=>void}){
  const {data,error,retry}=useData<Dash>('/dashboard?days='+days,revision)
  if(error!==undefined)return <ErrorBox error={error} retry={retry}/>
  if(!data)return <Loading overview label="Carregando o painel administrativo…"/>
  const totalActivities=data.activities.reduce((sum,v)=>sum+v.total,0)
  const changePercent=data.accounts.previous?(data.accounts.new-data.accounts.previous)/data.accounts.previous*100:null
  const metrics=[
    {label:'Usuários cadastrados',value:data.accounts.total,context:`${ptNumber(data.active)} com atividade recente`,icon:UsersRound,color:'blue'},
    {label:'Novos cadastros',value:data.accounts.new,context:changePercent===null?'Período anterior sem cadastros':`${changePercent>0?'+':''}${changePercent.toLocaleString('pt-BR',{maximumFractionDigits:1})}% vs. período anterior`,icon:CalendarRange,color:'red'},
    {label:'Atividades no período',value:totalActivities,context:`${data.activities.length} modalidades com registros`,icon:Activity,color:'violet'},
    {label:'Contas restritas',value:data.accounts.restricted,context:'Suspensões vigentes e bloqueios',icon:LockKeyhole,color:'amber'},
  ]
  const max=Math.max(1,...data.trend.map(v=>v.total))
  return <div className="admin-stack">
    <div className="dashboard-toolbar"><div className="periods" aria-label="Período dos indicadores">{[['1','Hoje'],['7','7 dias'],['30','30 dias'],['90','90 dias']].map(([value,label])=><button key={value} aria-pressed={days===value} onClick={()=>change(value)}>{label}</button>)}</div><small>Atualizado em {shortDate(data.updated_at)}</small></div>
    <div className="admin-kpis">{metrics.map(({label,value,context,icon:Icon,color})=><article className="admin-panel light-panel kpi" key={label}><span className={`admin-tile ${color}`}><Icon size={19}/></span><p>{label}</p><strong>{ptNumber(value)}</strong><small>{context}</small></article>)}</div>
    <div className="dashboard-grid">
      <section className="admin-panel chart-panel"><div className="panel-top"><div><h2>Cadastros por dia</h2><p>Novas contas no período selecionado</p></div><span className="legend"><span/>Cadastros</span></div>
        <div className="admin-chart" aria-hidden="true">{data.trend.map(v=><div key={v.day} title={`${v.day}: ${v.total}`}><progress value={v.total} max={max}/></div>)}</div>
        <div className="chart-range"><span>{data.trend[0]?.day.split('-').reverse().slice(0,2).join('/')}</span><span>{data.trend.at(-1)?.day.split('-').reverse().slice(0,2).join('/')}</span></div>
        <details className="chart-data"><summary>Ver dados por dia</summary><table><thead><tr><th>Dia</th><th>Cadastros</th></tr></thead><tbody>{data.trend.map(v=><tr key={v.day}><td>{v.day.split('-').reverse().join('/')}</td><td>{v.total}</td></tr>)}</tbody></table></details>
      </section>
      <section className="admin-panel chart-panel"><div className="panel-top"><div><h2>Modalidades</h2><p>Distribuição das atividades</p></div><span className="admin-tile violet"><Activity size={19}/></span></div>
        {data.activities.length?<div className="sports-bars">{data.activities.map(item=><div key={item.sport}><div><span>{item.sport}</span><strong>{ptNumber(item.total)}</strong></div><progress max={totalActivities} value={item.total} aria-label={item.sport}/></div>)}</div>:<div className="admin-empty compact"><Activity size={25}/><p>Nenhuma atividade neste período.</p></div>}
      </section>
    </div>
    {(data.reports || data.flags)&&<div className="dashboard-grid shortcuts">
      {data.reports&&<button className="admin-panel shortcut" onClick={()=>open('moderation')}><span className="admin-tile amber"><ShieldCheck size={20}/></span><span><strong>Fila de moderação</strong><small>{ptNumber(data.reports.pending)} denúncias pendentes</small></span></button>}
      {data.flags&&<button className="admin-panel shortcut" onClick={()=>open('flags')}><span className="admin-tile blue"><Flag size={20}/></span><span><strong>Disponibilidade de recursos</strong><small>{ptNumber(data.flags.enabled)} flags ativadas</small></span></button>}
    </div>}
  </div>
}

type Cell={label:string;render:(row:Row)=>ReactNode}
const sharedState:Cell={label:'Situação',render:r=><Status value={r.status}/>}
function tableFor(section:Section):Cell[]{
  switch(section){
    case 'users':return [{label:'Conta',render:r=><><strong>{text(r.name)}</strong><small>{text(r.email)}</small></>},sharedState,{label:'Cadastro',render:r=>shortDate(r.created_at)},{label:'Identificador',render:r=><code>{miniId(r.id)}</code>}]
    case 'admins':return [{label:'Administrador',render:r=><><strong>{text(r.display_name)}</strong><small>{text(r.email)}</small></>},{label:'Perfil',render:r=>roles[String(r.role)]},{label:'Acesso',render:r=><Status value={r.active?'active':'blocked'}/>}]
    case 'activities':return [{label:'Modalidade',render:r=><strong>{text(r.sport)}</strong>},{label:'Início',render:r=>shortDate(r.started_at)},{label:'Origem',render:r=>r.source==='gps'?'GPS':'Manual'},{label:'Qualidade',render:r=><Status value={r.quality_status}/>}]
    case 'moderation':return [{label:'Publicação',render:r=><span className="post-snippet">{text(r.body)}</span>},sharedState,{label:'Denúncias pendentes',render:r=><><strong>{Number(r.pending_reports)}</strong>{Array.isArray(r.reasons)&&<small>{r.reasons.map(reason=>({spam:'Spam',abuse:'Abuso',other:'Outro'}[String(reason)]??'')).filter(Boolean).join(', ')}</small>}</>},{label:'Publicação em',render:r=>shortDate(r.created_at)}]
    case 'plans':return [{label:'Plano',render:r=><strong>{text(r.name)}</strong>},{label:'Preço',render:r=>currency(r.amount_cents)},{label:'Promoção',render:r=>currency(r.promo_cents)},{label:'Benefícios',render:r=>(r.entitlements as string[])?.join(', ')||'Nenhum'}]
    case 'flags':return [{label:'Recurso',render:r=><><strong>{text(r.key)}</strong><small>{text(r.description)}</small></>},{label:'Disponibilidade',render:r=><Status value={r.enabled?'active':'blocked'}/>},{label:'Rollout',render:r=>`${text(r.rollout)}%`},{label:'Versão',render:r=>text(r.version)}]
    case 'settings':return [{label:'Parâmetro',render:r=><strong>{r.key==='active_days'?'Janela de atividade':'Aviso de manutenção'}</strong>},{label:'Valor',render:r=>r.value===''?'Sem aviso':text(r.value)},{label:'Versão',render:r=>text(r.version)},{label:'Atualização',render:r=>shortDate(r.updated_at)}]
    case 'audit':return [{label:'Ação',render:r=><><strong>{text(r.action)}</strong><small>{text(r.actor_role)}</small></>},{label:'Resultado',render:r=><Status value={r.result}/>},{label:'Horário',render:r=>shortDate(r.occurred_at)},{label:'Registro',render:r=><details><summary>{miniId(r.request_id)}</summary><code>{text(r.resource_id)}</code>{r.reason!==undefined&&<p>{text(r.reason)}</p>}{r.before_state!==undefined&&<pre>{JSON.stringify({antes:r.before_state,depois:r.after_state},null,2)}</pre>}</details>}]
    default:return []
  }
}

export function mutationFor(section:Section,row:Row,viewer:Viewer):Mutation|undefined{
  const version=Number(row.version)
  if(section==='admins'&&permitted(viewer,'admins:account:update')&&row.role!=='super_admin'&&row.id!==viewer.id)return {title:'Editar acesso administrativo',impact:`A edição revoga as sessões de ${text(row.display_name)}.`,path:'/admins/'+row.id,method:'PATCH',version,fields:[{name:'role',label:'Perfil',type:'select',value:String(row.role),options:Object.entries(roles).filter(([k])=>k!=='super_admin')},{name:'active',label:'Acesso ativo',type:'checkbox',value:Boolean(row.active)}],fieldsToBody:f=>({role:String(f.get('role')),active:f.has('active')})}
  if(section==='moderation'&&permitted(viewer,'moderation:post:decide')&&row.status!=='removed')return {title:'Decidir sobre publicação',impact:text(row.body),path:`/moderation/${row.id}/decision`,version,fields:[{name:'decision',label:'Decisão',type:'select',options:[['approve','Aprovar'],['hide','Ocultar'],['remove','Remover logicamente']],value:'hide'}],fieldsToBody:f=>({decision:String(f.get('decision'))})}
  if(section==='flags'&&permitted(viewer,'platform:flag:update'))return flagMutation(row)
  if(section==='plans'&&permitted(viewer,'billing:plan:update'))return planMutation(row)
  if(section==='settings'&&permitted(viewer,'platform:setting:update')){
    const time=row.key==='active_days'
    return {title:time?'Editar janela de atividade':'Editar aviso de manutenção',impact:time?'Afeta a definição do indicador de usuários ativos.':'O texto é exibido nas contas conectadas.',path:'/settings/'+row.key,method:'PATCH',version,fields:[{name:'value',label:time?'Janela em dias':'Mensagem',type:time?'number':'textarea',min:1,max:90,value:row.value as number|string,required:time}],fieldsToBody:f=>({value:time?Number(f.get('value')):String(f.get('value'))})}
  }
}

function planMutation(row?:Row):Mutation{
    const fields:Field[]=[...(!row?[{name:'key',label:'Chave do plano'}]:[]),{name:'name',label:'Nome',value:row?.name as string},{name:'amount_cents',label:'Preço em centavos',type:'number',min:0,value:row?.amount_cents as number,required:false},
      {name:'promo_cents',label:'Preço promocional em centavos',type:'number',min:0,value:row?.promo_cents as number,required:false},{name:'interval_months',label:'Periodicidade em meses',type:'number',min:1,max:12,value:Number(row?.interval_months??1)},
      {name:'entitlements',label:'Chaves de benefícios (separadas por vírgula)',value:(row?.entitlements as string[])?.join(', '),required:false}]
    return {title:row?'Editar plano':'Novo plano',impact:'Configuração comercial em BRL. A alteração não inicia cobrança.',path:'/plans'+(row?'/'+row.key:''),method:row?'PATCH':'POST',version:row?Number(row.version):undefined,fields,fieldsToBody:f=>({...(!row?{key:String(f.get('key'))}:{}),name:String(f.get('name')),amount_cents:f.get('amount_cents')?Number(f.get('amount_cents')):null,promo_cents:f.get('promo_cents')?Number(f.get('promo_cents')):null,interval_months:Number(f.get('interval_months')),entitlements:String(f.get('entitlements')).split(',').map(s=>s.trim()).filter(Boolean)})}
}

function flagMutation(row?:Row):Mutation{
  return {title:row?'Editar feature flag':'Nova feature flag',impact:row?text(row.description):'Configure a disponibilidade do recurso por conta.',method:row?'PATCH':'POST',path:'/flags'+(row?'/'+row.key:''),version:row?Number(row.version):undefined,
    fields:[...(!row?[{name:'key',label:'Chave (letras minúsculas e sublinhado)'}]:[]),{name:'description',label:'Descrição',value:row?.description as string},{name:'enabled',label:'Flag ativada',type:'checkbox',value:Boolean(row?.enabled)},{name:'rollout',label:'Percentual de contas',type:'number',min:0,max:100,value:Number(row?.rollout??0)}],
    fieldsToBody:f=>({...(!row?{key:String(f.get('key'))}:{}),description:String(f.get('description')),enabled:f.has('enabled'),rollout:Number(f.get('rollout'))})}
}

const filterOptions:Partial<Record<Section,{key:string;label:string;options:[string,string][]}>>={
  users:{key:'status',label:'Situação',options:[['','Todas as situações'],['active','Ativas'],['suspended','Suspensas'],['blocked','Bloqueadas']]},
  moderation:{key:'pending',label:'Fila',options:[['true','Denúncias pendentes'],['false','Todas as publicações']]},
  activities:{key:'sport',label:'Modalidade',options:[['','Todas as modalidades'],...sports.map(v=>[v,v] as [string,string])]},
  audit:{key:'result',label:'Resultado',options:[['','Todos os resultados'],['success','Sucesso'],['denied','Negado'],['error','Erro']]},
}
type ModuleProps={section:Section;viewer:Viewer;query:URLSearchParams;set:(key:string,value:string)=>void;revision:number;edit:(value:Mutation)=>void}
export function Module(props:ModuleProps){
  const selected=props.section==='users'?props.query.get('user'):null
  if(selected)return <Person id={selected} viewer={props.viewer} back={()=>props.set('user','')} edit={props.edit} revision={props.revision}/>
  return <RecordList {...props}/>
}
function RecordList({section,viewer,query,set,revision,edit}:ModuleProps){
  const filter=filterOptions[section]
  const params=new URLSearchParams()
  for(const k of [filter?.key,'cursor',section==='users'?'q':null]){if(k&&query.get(k))params.set(k,query.get(k)!)}
  const {data,error,retry}=useData<Paged>('/'+section+'?'+params,revision)
  const columns=tableFor(section)
  return <div className="admin-stack">
    <div className="table-toolbar">
      {section==='users'&&<form onSubmit={e=>{e.preventDefault();set('q',String(new FormData(e.currentTarget).get('q')??'').trim())}}><input aria-label="Buscar usuários" placeholder="Nome, e-mail exato ou ID" name="q" defaultValue={query.get('q')??''} key={query.get('q')}/><button className="admin-button">Buscar</button></form>}
      {filter&&<label className="filter-select"><ListFilter size={16}/><select aria-label={filter.label} value={query.get(filter.key)??filter.options[0][0]} onChange={e=>set(filter.key,e.target.value)}>{filter.options.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>}
      {section==='admins'&&permitted(viewer,'admins:account:create')&&<button className="admin-button primary" onClick={()=>edit({
        title:'Convidar administrador',impact:'O convite vale por 48 horas. O destinatário cria a senha administrativa e cadastra MFA.',
        path:'/admins/invite',fields:[{name:'name',label:'Nome'},{name:'email',label:'E-mail da equipe',type:'email'},{name:'role',label:'Perfil',type:'select',options:Object.entries(roles).filter(([id])=>id!=='super_admin')}],
        fieldsToBody:f=>({name:String(f.get('name')),email:String(f.get('email')),role:String(f.get('role'))}),
      })}><Plus size={17}/>Novo convite</button>}
      {section==='plans'&&permitted(viewer,'billing:plan:update')&&<button className="admin-button primary" onClick={()=>edit(planMutation())}><Plus size={17}/>Novo plano</button>}
      {section==='flags'&&permitted(viewer,'platform:flag:update')&&<button className="admin-button primary" onClick={()=>edit(flagMutation())}><Plus size={17}/>Nova flag</button>}
    </div>
    <div className="admin-panel data-panel">{error!==undefined?<ErrorBox error={error} retry={retry}/>:!data?<Loading/>:!data.data.length?<div className="admin-empty"><ListFilter size={25}/><h2>Nenhum registro encontrado</h2><p>Confira os filtros ou volte à primeira página.</p></div>:<>
      <div className="table-scroll" role="region" aria-label="Resultados" tabIndex={0}><table className="result-table" role="table"><thead role="rowgroup"><tr role="row">{columns.map(c=><th scope="col" role="columnheader" key={c.label}>{c.label}</th>)}<th scope="col" role="columnheader">Ações</th></tr></thead><tbody role="rowgroup">{data.data.map(row=>{
        const action=mutationFor(section,row,viewer)
        return <tr role="row" key={String(row.id??row.key)}>{columns.map(c=><td role="cell" key={c.label}><span className="table-field" aria-hidden="true">{c.label}</span><div className="table-value">{c.render(row)}</div></td>)}<td role="cell"><span className="table-field" aria-hidden="true">Ações</span><div className="table-value">{section==='users'?<button className="admin-text" onClick={()=>set('user',String(row.id))}>Ver conta</button>:action?<button className="admin-text" onClick={()=>edit(action)}>{section==='moderation'?'Revisar':'Editar'}</button>:<span className="muted">—</span>}</div></td></tr>
      })}</tbody></table></div><div className="table-footer"><span>{data.data.length} registros nesta página</span><div>{query.has('cursor')&&<button className="admin-button" onClick={()=>set('cursor','')}>Primeira página</button>}{data.next_cursor&&<button className="admin-button" onClick={()=>set('cursor',data.next_cursor!)}>Próxima página</button>}</div></div>
    </>}</div>
    {section==='admins'&&permitted(viewer,'admins:role:read')&&<RolesMatrix revision={revision}/>}
  </div>
}

function RolesMatrix({revision}: {revision:number}){
  const {data,error,retry}=useData<{data:{role:string;permissions:string[]}[]}>('/roles',revision)
  return <details className="admin-panel person"><summary>Ver perfis e permissões</summary>
    {error!==undefined?<ErrorBox error={error} retry={retry}/>:!data?<Loading/>:<dl>{data.data.map(profile=><div key={profile.role}><dt>{roles[profile.role]}</dt>
      <dd>{profile.permissions.includes('*')?'Todas as permissões administrativas':profile.permissions.join(' · ')}</dd>
    </div>)}</dl>}
  </details>
}

function Person({id,viewer,back,edit,revision}:{id:string;viewer:Viewer;back:()=>void;edit:(m:Mutation)=>void;revision:number}){
  const {data,error,retry}=useData<Row>('/users/'+encodeURIComponent(id),revision)
  if(error!==undefined)return <div className="admin-stack"><button className="admin-button" onClick={back}>Voltar à lista</button><ErrorBox error={error} retry={retry}/></div>
  if(!data)return <Loading/>
  const user=data
  const actions:[string,string,string,boolean][]=[
    ['suspend','Suspender','A suspensão encerra as sessões atuais até a data informada.',user.status==='active'],
    ['block','Bloquear','O bloqueio encerra sessões e impede novos logins até reativação.',user.status!=='blocked'],
    ['reactivate','Reativar','A conta poderá entrar novamente com suas credenciais.',user.status!=='active'],
  ]
  const timeline=user.timeline as {occurred_at:string;action:string;reason:string;after_state?:{status?:string}}[]
  return <div className="admin-stack"><button className="admin-button back-table" onClick={back}>Voltar à lista</button><section className="admin-panel person">
    <div className="panel-top"><div><h2>{text(user.name)}</h2><p>{text(user.email)}</p></div><Status value={user.status}/></div>
    <dl><div><dt>Identificador</dt><dd><code>{id}</code></dd></div><div><dt>Cadastro</dt><dd>{shortDate(user.created_at)}</dd></div>{user.suspended_until? <div><dt>Até</dt><dd>{shortDate(user.suspended_until)}</dd></div>:null}</dl>
    {id!==viewer.id&&<div className="table-actions">{actions.filter(([action,,,show])=>show&&permitted(viewer,`users:account:${action}`)).map(([action,title,impact])=><button key={action} className="admin-button" onClick={()=>edit({title:`${title} conta`,impact:`${text(user.name)} · ${impact}`,path:`/users/${id}/${action}`,version:Number(user.version),
      fields:action==='suspend'?[{name:'until',label:'Data e hora do fim da suspensão',type:'datetime-local'}]:[],fieldsToBody:f=>action==='suspend'?{suspended_until:new Date(String(f.get('until'))).toISOString()}:{} })}>{title}</button>)}
      {permitted(viewer,'users:session:revoke')&&<button className="admin-button" onClick={()=>edit({title:'Encerrar sessões',impact:`Encerra todas as sessões atuais de ${text(user.name)}.`,path:`/users/${id}/revoke-sessions`})}>Encerrar sessões</button>}
      {permitted(viewer,'billing:benefit:grant')&&<button className="admin-button" onClick={()=>edit({title:'Conceder cortesia',impact:`A cortesia de ${text(user.name)} expira no horário informado e não gera cobrança.`,path:`/users/${id}/benefits`,fields:[{name:'entitlement',label:'Chave de benefício do plano'},{name:'expires',label:'Validade até',type:'datetime-local'}],fieldsToBody:f=>({entitlement:String(f.get('entitlement')),expires_at:new Date(String(f.get('expires'))).toISOString()})})}>Conceder cortesia</button>}
    </div>}
  </section><section className="admin-panel person"><h2>Histórico de intervenções</h2>{!timeline.length?<p className="muted">Nenhuma intervenção registrada.</p>:<ol className="timeline">{timeline.map((log,i)=><li key={log.occurred_at+i}><div><strong>{actionLabels[log.action]??log.action}</strong><small>{shortDate(log.occurred_at)}</small></div><p>{log.reason}</p></li>)}</ol>}</section></div>
}
const actionLabels:Record<string,string>={'users:account:suspend':'Suspensão','users:account:block':'Bloqueio','users:account:reactivate':'Reativação','users:session:revoke':'Sessões encerradas'}
