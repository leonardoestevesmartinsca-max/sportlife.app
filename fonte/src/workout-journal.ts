import type {Point} from './model'

const batchSize=64
const chunkKey=(key:string,id:string,index:number)=>key+'/'+id+'/'+index
type Header={id:string;points:Point[];pointCount?:number}

export function readJournal<T extends Header>(key:string):T|null {
  const raw=localStorage.getItem(key)
  if(!raw)return null
  const header=JSON.parse(raw) as T
  if(header.pointCount===undefined)return header
  const points:Point[]=[]
  for(let i=0;points.length<header.pointCount;i++){
    const batch=JSON.parse(localStorage.getItem(chunkKey(key,header.id,i))||'null')
    if(!Array.isArray(batch)||!batch.length)throw Error('Lote de GPS indisponível.')
    points.push(...batch)
  }
  return {...header,points:points.slice(0,header.pointCount)}
}

export function persistJournal<T extends Header>(key:string,session:T){
  const raw=localStorage.getItem(key)
  const prior=raw?JSON.parse(raw) as Header:null
  const count=prior?.id===session.id?(prior.pointCount??0):0
  for(let i=Math.floor(count/batchSize);i*batchSize<session.points.length && count<session.points.length;i++){
    localStorage.setItem(chunkKey(key,session.id,i),JSON.stringify(session.points.slice(i*batchSize,(i+1)*batchSize)))
  }
  // Commit the length last. An interrupted write can never expose an incomplete point.
  localStorage.setItem(key,JSON.stringify({...session,points:[],pointCount:session.points.length}))
}

export function removeJournal(key:string){
  const raw=localStorage.getItem(key)
  if(raw){
    const header=JSON.parse(raw) as Header
    for(let i=0;i<Math.ceil((header.pointCount??0)/batchSize);i++)localStorage.removeItem(chunkKey(key,header.id,i))
  }
  localStorage.removeItem(key)
}
