import { PillTabs } from '../ui'

export { Select } from '../ui'

export function Pills<T extends string>({choices,value,select,label}:{choices:readonly T[];value:T;select:(value:T)=>void;label:string}){
  return <PillTabs className="health-pills" items={choices} value={value} set={select} label={label}/>
}

export function Tags({choices,value,set,label}:{choices:string[];value:string[];set:(value:string[])=>void;label:string}){
  return <fieldset className="health-tags"><legend>{label}</legend><div>{choices.map(choice=><button key={choice} type="button"
    aria-pressed={value.includes(choice)} onClick={()=>set(value.includes(choice)?value.filter(v=>v!==choice):[...value,choice])}>{choice}</button>)}</div></fieldset>
}
