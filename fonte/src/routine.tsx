import {ExerciseVideo} from './exercise-video'
import {exerciseDrafts} from './exercise-library'
import {ExerciseIcon} from './sport-icons'
import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react'
import { Bookmark, CalendarDays, Check, Filter, Minus, Pause, Play, Plus, ShoppingBasket, Timer, Trash2, Utensils } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { offsetDay, totalNutrients } from './domain.mjs'
import { number, routines, uid, type MealPlan, type ScheduleItem, type ShoppingItem } from './model'
import { useSchedule } from './schedule-store'
import { useSport } from './store'
import { dataOf, Empty, Heading, Modal, PillTabs, SaveButton, Select, SportIcon } from './ui'

import { usePremiumAccess, usePremiumCatalog, type NutritionCatalog, type Recipe, type TrainingCatalog, type TrainingPlan } from './premium'
const legacyCategory:Record<string,string>={
  'Emagrecimento':'Pratos principais','Ganho de massa':'Pratos principais','Alta Proteína':'Pratos principais',
  'Alimentação saudável':'Café da manhã','Pré-treino':'Café da manhã','Rápidas':'Café da manhã',
  'Low Carb':'Lanches','Vegetarianas':'Pratos principais',
}
const categoryFor=(recipe:Recipe)=>legacyCategory[recipe.category]||recipe.category
const normalizeRecipe=(value:string)=>value.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR').trim()

function RecipeImage({recipe,detail=false}:{recipe:Recipe;detail?:boolean}){
  const [failed,setFailed]=useState(false)
  const src=recipe.image||'recipes/'+recipe.id+'.webp'
  const thumbnail=recipe.thumbnail||'recipes/'+recipe.id+'-320.webp'
  const asset=(path:string)=>new URL(path,document.baseURI).href
  return failed?<p className="recipe-image-failed" role="status">Foto indisponível.</p>:
    <img className="recipe-photo" alt={recipe.title} src={asset(src)}
      srcSet={detail?undefined:asset(thumbnail)+' 320w, '+asset(src)+' 640w'} sizes="(max-width: 600px) calc(100vw - 32px), 360px"
      loading={detail?'eager':'lazy'} decoding="async" width={640} height={416} onError={()=>setFailed(true)}/>
}

function appendShopping(current: ShoppingItem[], foods:NutritionCatalog['foods'], rows: {food: string; grams: number; origin: 'Receita'|'Plano'}[]) {
  const merged = [...current]
  for (const row of rows) {
    const label = foods[row.food].label
    const id = `${row.origin}-${row.food}`
    const item = merged.find(i => i.id === id)
    if (item) merged.splice(merged.indexOf(item), 1, {...item,quantity: item.quantity + row.grams,checked: false})
    else merged.push({id,label,quantity:row.grams,unit:'g',checked:false,origin:row.origin})
  }
  return merged
}
function MacroList({items, foods, divisor = 1}: {items: [string,number][]; foods:NutritionCatalog['foods']; divisor?: number}) {
  const values = totalNutrients(items.map(([id,grams])=>({food:foods[id]??{},grams})))
  return <div className="macro-list">{([['Energia','kcal','kcal'], ['Proteínas','protein','g'], ['Carboidratos','carbs','g'], ['Gorduras','fat','g']] as const).map(([label,key,unit]) => <div key={key}><strong>{values[key] == null ? '—' : number(values[key] / divisor, 1)} {unit}</strong><span>{label}</span></div>)}</div>
}

export function RecipesPage({foods,recipes}:NutritionCatalog) {
  const {change, message} = useSport()
  const [filter, setFilter] = useState('Todas')
  const [query, setQuery] = useState('')
  const [active, setActive] = useState<Recipe | null>(null)
  const [portions, setPortions] = useState(1)
  const categories=['Todas',...[...new Set(recipes.map(categoryFor))].sort((a,b)=>a.localeCompare(b,'pt-BR'))]
  const rows=recipes.filter(r=>(filter==='Todas'||categoryFor(r)===filter)&&normalizeRecipe(r.title).includes(normalizeRecipe(query)))
  return <><Heading title="Nutrição e receitas" subtitle="Receitas por categoria e porção" action={<div className="actions"><Link className="button secondary" to="/meal-plans"><Utensils size={18}/>Planos alimentares</Link><Link className="button secondary" to="/shopping-list"><ShoppingBasket size={18}/>Compras</Link></div>}/>
    <div className="recipe-filters"><label className="recipe-filter"><Filter size={18} aria-hidden="true"/><Select aria-label="Filtrar receitas" value={filter} onChange={e=>setFilter(e.target.value)}>{categories.map(category=><option key={category}>{category}</option>)}</Select></label><input type="search" aria-label="Buscar receitas" placeholder="Buscar receitas" value={query} onChange={e=>setQuery(e.target.value)}/></div>
    {!rows.length ? <Empty icon={Utensils} title="Nenhuma receita encontrada"/> : <div className="card-grid">{rows.map(r => <article className="panel recipe-card" key={r.id}><RecipeImage recipe={r}/><div className="roomy stack compact"><div className="panel-heading"><span className="badge">{categoryFor(r)}</span><SaveButton item={{type:'Receita',id:r.id}}/></div><h2>{r.title}</h2><p className="muted">{r.duration} · {r.portions} {r.portions === 1 ? 'porção' : 'porções'}</p><button className="button secondary" onClick={() => {setActive(r); setPortions(r.portions)}}>Ver receita</button></div></article>)}</div>}
    {active && <Modal title={active.title} close={() => setActive(null)}><div className="stack compact"><RecipeImage key={active.id} recipe={active} detail/><p className="muted">{categoryFor(active)} · {active.duration} · Rende {active.portions} {active.portions===1?'porção':'porções'}</p><div className="line-row"><span>Porções</span><div className="actions portion-control"><button type="button" className="icon-button" disabled={portions <= 1} onClick={() => setPortions(p => p - 1)} aria-label="Reduzir porções"><Minus size={17}/></button><strong>{portions}</strong><button type="button" className="icon-button" disabled={portions >= 24} onClick={() => setPortions(p => p + 1)} aria-label="Aumentar porções"><Plus size={17}/></button></div></div><h3>Ingredientes</h3>{active.items.map(([id, grams]) => <div className="line-row" key={id}><span>{foods[id].label}</span><strong>{number(grams * portions / active.portions, 1)} g</strong></div>)}<h3>Preparo</h3><ol>{active.steps.map(step => <li key={step}>{step}</li>)}</ol>{active.items.every(([id])=>foods[id]?.kcal!==undefined)&&<><h3>Nutrientes estimados por porção</h3><MacroList foods={foods} items={active.items} divisor={active.portions}/></>}<div className="actions"><button className="button secondary" onClick={() => setActive(null)}>Fechar</button><button className="button primary" onClick={() => {change(s => ({...s, shopping: appendShopping(s.shopping,foods,active.items.map(([food,grams])=>({food,grams:grams * portions / active.portions,origin:'Receita'})))})); message('Ingredientes adicionados à lista.'); setActive(null)}}><ShoppingBasket size={17}/>Adicionar às compras</button></div></div></Modal>}
  </>
}

export function MealPlansPage({foods}:Pick<NutritionCatalog,'foods'>) {
  const {state, change, message} = useSport()
  const [create, setCreate] = useState(false)
  const [showArchived, setShowArchived] = useState(false)
  const [itemFor, setItemFor] = useState<{plan: string; meal: string} | null>(null)
  const [mealFor, setMealFor] = useState<string | null>(null)
  const [rename, setRename] = useState<MealPlan | null>(null)
  function update(id: string, fn: (p: MealPlan) => MealPlan) {change(s => ({...s, meals: s.meals.map(p => p.id === id ? fn(p) : p)}))}
  return <><Heading title="Planos alimentares" subtitle="Monte refeições e confira os nutrientes por porção." action={<div className="actions"><Link className="button secondary" to="/recipes">Receitas</Link><button className="button primary" onClick={() => setCreate(true)}><Plus size={17}/>Novo plano</button></div>}/><label className="check-line"><input type="checkbox" checked={showArchived} onChange={e => setShowArchived(e.target.checked)}/>Mostrar arquivados</label>
    {!state.meals.length && <Empty icon={Utensils} title="Nenhum plano alimentar" detail="Crie um plano para organizar seus horários e alimentos."/>}
    <div className="stack">{state.meals.filter(p => showArchived || !p.archived).map(plan => {
      const items = plan.meals.flatMap(m => m.items.map(i => [i.food,i.grams] as [string,number]))
      return <section className="panel roomy" key={plan.id}><div className="panel-heading"><h2>{plan.title}</h2>{state.activeMeal === plan.id && !plan.archived && <span className="badge green">Ativo</span>}</div>
      <div className="actions"><button className="button secondary" onClick={() => setRename(plan)}>Renomear</button><button className="button secondary" onClick={() => {const id = uid(); change(s => ({...s,meals:[...s.meals,{...plan,id,title:plan.title+' — cópia',archived:false}]}))}}>Duplicar</button><button className="button secondary" onClick={() => change(s => ({...s,activeMeal:s.activeMeal === plan.id ? '' : s.activeMeal, meals:s.meals.map(p => p.id===plan.id ? {...p,archived:!p.archived}:p)}))}>{plan.archived ? 'Reativar' : 'Arquivar'}</button>{!plan.archived && state.activeMeal !== plan.id && <button className="button secondary" onClick={() => change(s => ({...s,activeMeal:plan.id}))}>Definir como ativo</button>}</div>
      <h3>Total do plano</h3><MacroList foods={foods} items={items}/>
      {plan.meals.map(meal => <details className="meal-row" key={meal.id}><summary>{meal.title} · {meal.time}</summary>{meal.items.map(item => <div key={item.id} className="line-row"><span>{foods[item.food].label} · {number(item.grams,1)} g</span><button className="icon-button" aria-label="Remover alimento" title="Remover alimento" onClick={() => update(plan.id,p=>({...p,meals:p.meals.map(m=>m.id===meal.id?{...m,items:m.items.filter(i=>i.id!==item.id)}:m)}))}><Trash2 size={16}/></button></div>)}{meal.items.length > 0 && <MacroList foods={foods} items={meal.items.map(i=>[i.food,i.grams])}/>}<button className="button secondary" onClick={() => setItemFor({plan:plan.id,meal:meal.id})}><Plus size={16}/>Alimento</button></details>)}
      <div className="actions"><button className="button primary" onClick={() => setMealFor(plan.id)}><Plus size={17}/>Refeição</button>{items.length > 0 && <button className="button secondary" onClick={() => {change(s => ({...s,shopping:appendShopping(s.shopping,foods,items.map(([food,grams])=>({food,grams,origin:'Plano'})))})); message('Alimentos adicionados à lista.')}}>Adicionar às compras</button>}</div>
    </section>})}</div>
    {(create || rename) && <Modal title={rename ? 'Renomear plano' : 'Novo plano alimentar'} close={() => {setCreate(false);setRename(null)}}><form className="stack" onSubmit={e => {const title = String(dataOf(e).get('title')).trim(); if (!title) return; if (rename) update(rename.id,p=>({...p,title})); else {const id = uid(); change(s=>({...s,meals:[...s.meals,{id,title,meals:[]}],activeMeal:s.activeMeal||id}))} setCreate(false);setRename(null)}}><label>Nome do plano<input name="title" required maxLength={60} defaultValue={rename?.title}/></label><button className="button primary">Salvar plano</button></form></Modal>}
    {mealFor && <Modal title="Adicionar refeição" close={() => setMealFor(null)}><form className="stack" onSubmit={e => {const f=dataOf(e);const meal={id:uid(),title:String(f.get('title')),time:String(f.get('time')),items:[]};update(mealFor,p=>({...p,meals:[...p.meals,meal]}));setMealFor(null)}}><label>Refeição<Select name="title">{['Café da manhã','Lanche','Almoço','Pré-treino','Pós-treino','Jantar'].map(m=><option key={m}>{m}</option>)}</Select></label><label>Horário<input type="time" name="time" required/></label><button className="button primary">Salvar refeição</button></form></Modal>}
    {itemFor && <Modal title="Adicionar alimento" close={() => setItemFor(null)}><form className="stack" onSubmit={e=>{const f=dataOf(e);const item={id:uid(),food:String(f.get('food')),grams:Number(f.get('grams'))};update(itemFor.plan,p=>({...p,meals:p.meals.map(m=>m.id===itemFor.meal?{...m,items:[...m.items,item]}:m)}));setItemFor(null)}}><label>Alimento<Select name="food">{Object.entries(foods).map(([id,food])=><option key={id} value={id}>{food.label}</option>)}</Select></label><label>Quantidade (g)<input type="number" name="grams" min=".1" max="10000" step=".1" required/></label><p className="muted">O catálogo de demonstração usa valores de referência por 100 g.</p><button className="button primary">Salvar alimento</button></form></Modal>}
  </>
}

export function ShoppingPage() {
  const {state, change, message} = useSport()
  const [editing, setEditing] = useState<ShoppingItem | 'new' | null>(null)
  const item = editing === 'new' ? null : editing
  return <><Heading title="Lista de compras" subtitle="Itens de receitas, planos alimentares e compras avulsas" action={<button className="button primary" onClick={() => setEditing('new')}><Plus size={17}/>Adicionar item</button>}/><section className="panel roomy">
    {state.shopping.length ? state.shopping.map(i => <div className="line-row shopping-row" key={i.id}><label className="check-line"><input type="checkbox" checked={i.checked} onChange={e=>change(s=>({...s,shopping:s.shopping.map(x=>x.id===i.id?{...x,checked:e.target.checked}:x)}))}/><span><strong>{i.label}</strong><small>{number(i.quantity,1)} {i.unit} · {i.origin}</small></span></label><div className="actions"><button className="text-button" onClick={() => setEditing(i)}>Editar</button><button className="icon-button" aria-label={`Remover ${i.label}`} onClick={()=>change(s=>({...s,shopping:s.shopping.filter(x=>x.id!==i.id)}))}><Trash2 size={17}/></button></div></div>) : <Empty icon={ShoppingBasket} title="Sua lista está vazia" action={<Link className="button secondary" to="/recipes">Explorar receitas</Link>}/>}</section>
    {editing && <Modal title={item ? 'Editar item' : 'Adicionar à lista'} close={() => setEditing(null)}><form className="stack" onSubmit={e=>{const f=dataOf(e);const label=String(f.get('label')).trim();if(!label)return;const value:ShoppingItem={id:item?.id??uid(),label,quantity:Number(f.get('quantity')),unit:String(f.get('unit')),checked:item?.checked??false,origin:item?.origin??'Manual'};change(s=>({...s,shopping:item?s.shopping.map(i=>i.id===item.id?value:i):[...s.shopping,value]}));setEditing(null);message('Lista atualizada.')}}><label>Item<input name="label" required maxLength={70} defaultValue={item?.label}/></label><div className="form-grid"><label>Quantidade<input type="number" name="quantity" required min=".1" max="100000" step=".1" defaultValue={item?.quantity}/></label><label>Unidade<Select name="unit" defaultValue={item?.unit??'un.'}>{['un.','g','kg','ml','L'].map(u=><option key={u}>{u}</option>)}</Select></label></div><button className="button primary">Salvar item</button></form></Modal>}
  </>
}

const TrainingHomologation=import.meta.env.DEV?lazy(()=>import('./training-homologation').then(m=>({default:m.TrainingHomologation}))):null
export function TrainingPage({plans}:TrainingCatalog) {
  const {message} = useSport()
  const {state,items,today,createItems} = useSchedule()
  const [modal,setModal] = useState<TrainingPlan | null>(null)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const navigate = useNavigate()
  const ready = state.mode==='account' || state.mode==='device'

  async function addPlan(event:FormEvent<HTMLFormElement>) {
    const values=dataOf(event)
    if (!modal || busy || !ready) return
    const start=String(values.get('start'))
    const time=String(values.get('time'))
    const key=modal.id+'-'+start
    const rows:ScheduleItem[]=modal.sessions.map(([offset,title,minutes])=>({
      id:key+'-'+offset,planId:key,day:offsetDay(start,offset),title,minutes,sport:modal.sport,time,
    }))
    if (items.some(item=>item.planId===key)) {
      message('Este plano já foi adicionado para essa data.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const added=await createItems(rows)
      message(added?'Sessões adicionadas à agenda.':'Este plano já foi adicionado para essa data.')
      navigate('/schedule?day='+encodeURIComponent(start))
    } catch (issue) {setError(issue instanceof Error?issue.message:'Não foi possível adicionar o plano.')}
    finally {setBusy(false)}
  }

  return <><Heading title="Planos de treino" subtitle="Sessões por modalidade e nível para adicionar à Agenda." action={<Link className="button secondary" to="/schedule"><CalendarDays size={17}/>Minha agenda</Link>}/>
    <div className="card-grid">{plans.map(plan=><article className="panel roomy" key={plan.id}>
      <div className="panel-heading"><SportIcon sport={plan.sport}/><SaveButton item={{type:'Plano',id:plan.id}}/></div>
      <span className="badge">{plan.level}</span><h2>{plan.title}</h2><p className="muted">{plan.description}</p>
      <div className="line-row"><span>{plan.sport}</span><strong>{plan.sessions.length} sessões</strong></div>
      <button className="button secondary" onClick={()=>{setError('');setModal(plan)}}>Ver sessões</button>
    </article>)}</div>
    {TrainingHomologation&&<Suspense fallback={<p role="status">Carregando homologação…</p>}><TrainingHomologation/></Suspense>}
    {modal && <Modal title={modal.title} close={()=>{if(!busy)setModal(null)}}>
      <div className="stack compact">{modal.sessions.map(([offset,title,minutes])=>
        <div key={offset} className="line-row"><span>Dia {offset+1} · {title}</span><strong>{minutes} min</strong></div>)}</div>
      <form className="stack" onSubmit={addPlan}>
        <div className="form-grid">
          <label>Data de início<input name="start" type="date" min={today} max="2100-12-01" defaultValue={today} required/></label>
          <label>Horário<input name="time" type="time" defaultValue="07:00" required/></label>
        </div>
        {error && <p className="info danger" role="alert">{error}</p>}
        <div className="actions">
          <button className="button secondary" type="button" disabled={busy} onClick={()=>setModal(null)}>Fechar</button>
          <button className="button primary" disabled={!ready || busy}>{busy?'Salvando…':'Adicionar à agenda'}</button>
        </div>
      </form>
    </Modal>}
  </>
}

export function StretchingPage() {
  const [routine, setRoutine] = useState<typeof routines[number] | null>(null)
  const [index, setIndex] = useState(0)
  const [seconds, setSeconds] = useState(0)
  const [until, setUntil] = useState(0)
  const [done, setDone] = useState(false)
  const exercise = routine?.exercises[index]
  useEffect(()=>{
    if(!until)return
    const tick=()=>{const value=Math.max(0,Math.ceil((until-Date.now())/1000));setSeconds(value);if(!value)setUntil(0)}
    tick()
    const id=window.setInterval(tick,200)
    return()=>window.clearInterval(id)
  },[until])
  function chooseRoutine(r: typeof routines[number]) {setRoutine(r);select(0,r);setDone(false)}
  function select(i:number,r=routine) { if(!r)return;setUntil(0);setIndex(i);setSeconds(r.exercises[i].seconds) }
  return <><Heading title="Alongamento" subtitle="Rotinas de aquecimento e alongamento após o treino"/><div className="card-grid">{routines.map(r=><article className="panel roomy" key={r.id}><div className="panel-heading"><ExerciseIcon area={r.id==='st1'?'Aquecimento':'Alongamento'}/><SaveButton item={{type:'Alongamento',id:r.id}}/></div><h2>{r.name}</h2><p className="muted">{r.description}</p><p>{r.exercises.length} exercícios</p><button className="button secondary" onClick={()=>chooseRoutine(r)}>Abrir rotina</button></article>)}</div>
    {import.meta.env.DEV&&<section className="panel roomy stack"><h2>Exercícios em homologação</h2><p>Rascunhos aguardando validação profissional.</p>{exerciseDrafts.map(e=><details key={e.id}><summary>{e.name}</summary><p>{e.objective} · {e.area} · {e.level} · {e.reps}</p><p>{e.instruction}</p><p>Evite: {e.mistake}</p><p>Adaptação: {e.adaptation}</p><p>Não execute se houver: {e.avoid}</p></details>)}</section>}
    {routine && exercise && <Modal title={routine.name} close={() => {setUntil(0);setRoutine(null)}}>{done ? <div className="stack"><p>Rotina concluída.</p><button className="button primary" onClick={()=>setRoutine(null)}><Check size={17}/>Fechar</button></div>:<div className="stack"><div className="panel-heading"><span className="badge">{exercise.area}</span><span className="muted">Exercício {index+1} de {routine.exercises.length}</span></div><h3 className="caption-icon"><ExerciseIcon area={exercise.area}/>{exercise.name}</h3><p>{exercise.instruction}</p><ExerciseVideo key={routine.id+'-'+index} exerciseId={routine.id+'-'+(index+1)} title={exercise.name}/><p className="muted">Interrompa o movimento se sentir dor.</p><div className="rest-clock"><Timer size={27}/> {seconds}s</div><div className="actions"><button className="button secondary" disabled={!index} onClick={()=>select(index-1)}>Anterior</button><button className="button secondary" disabled={!seconds} onClick={()=>until?setUntil(0):setUntil(Date.now()+seconds*1000)}>{until?<Pause size={17}/>:<Play size={17}/>} {until?'Pausar':'Começar'}</button><button className="button primary" onClick={()=>{if(index+1===routine.exercises.length){setUntil(0);setDone(true)}else select(index+1)}}>{index+1===routine.exercises.length?'Concluir':'Próximo'}</button></div></div>}</Modal>}
  </>
}

export function SavedPage() {
  const {state, toggleSaved} = useSport()
  const [filter,setFilter] = useState('Todos')
  const premium=usePremiumAccess()==='premium'
  const training=usePremiumCatalog('training',premium && state.saved.some(item=>item.type==='Plano'))
  const nutrition=usePremiumCatalog('nutrition',premium && state.saved.some(item=>item.type==='Receita'))
  const rows = state.saved.filter(i=>filter==='Todos'||i.type===filter)
  return <><Heading title="Salvos" subtitle="Publicações, clubes, planos, receitas e alongamentos"/><PillTabs label="Categorias de salvos" items={['Todos','Post','Clube','Plano','Receita','Alongamento']} value={filter} set={setFilter}/>{rows.length ? <div className="panel roomy saved-list">{rows.map(i=>{
    const post=state.posts.find(p=>p.id===i.id&&!state.blocked.includes(p.author)&&(!p.club||state.clubs.some(c=>c.id===p.club&&(c.joined||c.mine))))
    const club=state.clubs.find(c=>c.id===i.id)
    const content:{title?:string;to:string}=i.type==='Post'&&/^(sportlife_feed|sportlife_messages)\//.test(i.id)?{title:'Publicação salva',to:'/community?post='+encodeURIComponent(i.id)}:i.type==='Post'?{title:post?.text|| (post?'Publicação de treino':undefined),to:post?.club?`/clubs/${post.club}`:'/community'}:i.type==='Clube'?{title:club?.name,to:`/clubs/${i.id}`}:i.type==='Plano'?{title:(premium && training.kind==='ready' ? training.data.plans.find(p=>p.id===i.id)?.title : 'Plano de treino · Premium'),to:'/training-plans'}:i.type==='Receita'?{title:(premium && nutrition.kind==='ready' ? nutrition.data.recipes.find(r=>r.id===i.id)?.title : 'Receita · Premium'),to:'/recipes'}:{title:routines.find(r=>r.id===i.id)?.name,to:'/stretching'}
    return <div className="line-row" key={i.type+i.id}><span><small>{i.type}</small>{content.title?<Link to={content.to}>{content.title}</Link>:<strong>Conteúdo indisponível</strong>}</span><button className="icon-button" aria-label="Remover dos salvos" onClick={()=>toggleSaved(i)}><Bookmark size={18} fill="currentColor"/></button></div>
  })}</div>:<Empty icon={Bookmark} title="Nenhum item salvo" detail="Use o marcador em um conteúdo para guardar aqui."/>}</>
}
