import type {Sport} from './model'

type Brief={id:string;title:string;sport:Sport;level:string;prerequisite:string;longMinutes:number[];frequency:number;goal:string}
const drafts:Brief[]=[
  {id:'run-start',title:'Começar a correr',sport:'Corrida',level:'Iniciante',prerequisite:'Conseguir caminhar confortavelmente e ter liberação para atividade, quando indicada.',longMinutes:[20,21,23,23,25,27,26,28,30],frequency:3,goal:'Desenvolver a caminhada e a corrida intervalada.'},
  {id:'run-5',title:'5Km em 30Min',sport:'Corrida',level:'Intermediário',prerequisite:'Já correr 5 km continuamente e sem sintomas.',longMinutes:[30,32,33,35,33,37,38,36,32,30],frequency:3,goal:'Praticar ritmo controlado em 5 km. O tempo final varia.'},
  {id:'run-10',title:'10Km',sport:'Corrida',level:'Intermediário',prerequisite:'Correr cerca de 30 minutos continuamente.',longMinutes:[33,36,39,34,42,45,48,42,51,54,44,40],frequency:3,goal:'Construir resistência para 10 km.'},
  {id:'run-15',title:'15Km',sport:'Corrida',level:'Intermediário',prerequisite:'Ter rotina regular e conseguir correr cerca de 8 km.',longMinutes:[45,49,52,46,55,59,63,56,67,72,76,69,60,50],frequency:4,goal:'Aumentar o tempo de corrida contínua.'},
  {id:'run-21',title:'21Km',sport:'Corrida',level:'Avançado',prerequisite:'Ter base regular de 8–10 km e tolerar quatro sessões por semana.',longMinutes:[50,55,60,53,63,68,73,64,78,83,88,77,93,98,77,60],frequency:4,goal:'Preparar a base para uma meia maratona.'},
  {id:'run-42',title:'42Km',sport:'Corrida',level:'Avançado',prerequisite:'Ter experiência em provas de resistência e volume semanal estável. Exige avaliação individual.',longMinutes:[70,76,82,72,85,91,98,86,102,109,116,100,123,130,137,120,144,122,102,75],frequency:4,goal:'Estruturar a preparação para maratona com acompanhamento profissional.'},
  {id:'bike-base',title:'Base no pedal',sport:'Ciclismo',level:'Iniciante',prerequisite:'Dominar condução, frenagem e sinalização em local seguro.',longMinutes:[25,27,30,27,33,35,37,30],frequency:3,goal:'Consolidar pedais confortáveis.'},
  {id:'bike-cadence',title:'Cadência no pedal',sport:'Ciclismo',level:'Intermediário',prerequisite:'Pedalar por 30 minutos confortavelmente.',longMinutes:[35,39,42,37,45,48,51,43],frequency:3,goal:'Praticar cadência regular com marchas leves.'},
  {id:'bike-long',title:'Pedal de resistência',sport:'Ciclismo',level:'Intermediário',prerequisite:'Pedalar regularmente por 45 minutos.',longMinutes:[48,52,57,50,62,68,74,62],frequency:3,goal:'Ampliar o tempo de pedal confortável.'},
  {id:'walk-base',title:'Primeiras caminhadas',sport:'Caminhada',level:'Iniciante',prerequisite:'Caminhar 10 minutos em terreno plano sem sintomas.',longMinutes:[15,17,19,17,21,23,25,20],frequency:3,goal:'Estabelecer uma rotina de caminhada.'},
  {id:'walk-rhythm',title:'Caminhada com ritmo',sport:'Caminhada',level:'Intermediário',prerequisite:'Caminhar 25 minutos seguidos em ritmo leve.',longMinutes:[26,28,31,28,33,35,38,33],frequency:3,goal:'Praticar mudanças leves de ritmo.'},
  {id:'walk-long',title:'Caminhada de resistência',sport:'Caminhada',level:'Intermediário',prerequisite:'Caminhar pelo menos 35 minutos sem sintomas.',longMinutes:[36,39,42,38,45,48,51,43],frequency:4,goal:'Sustentar caminhadas mais longas com pausas.'},
]
export const caution='Interrompa a sessão se sentir dor, tontura, falta de ar fora do habitual ou mal-estar. Repita uma semana ou reduza a duração se a carga estiver alta.'
export const curriculum=drafts.map(plan=>({
  ...plan,version:1,review:'Pendente de revisão de Educação Física',author:'SportLife',
  weeks:plan.longMinutes.map((long,i)=>{
    const final=i===plan.longMinutes.length-1
    const days=Array.from({length:7},(_,d)=>{
      const id=plan.id+'-'+(i+1)+'-'+(d+1)
      const work=[0,2,5].includes(d)||(plan.frequency===4&&d===3)
      if(!work)return {id,type:d===4?'recovery':'rest',title:d===4?'Recuperação ativa':'Descanso',description:d===4?'Se estiver confortável, faça 10 min de mobilidade suave.':'Reserve o dia para descansar e retome apenas se estiver recuperado.',minutes:d===4?10:0}
      const easy=d===5?'Sessão longa confortável':d===2?'Ritmo controlado':d===3?'Sessão curta leve':'Base confortável'
      const minutes=d===5?long:Math.max(12,Math.round(long*(d===3?.43:d===2?.66:.57)))
      const main=plan.id==='run-start'?'Alterne caminhada e trote confortável. Caminhe até recuperar o fôlego entre os blocos.':d===2?'Alterne blocos de 3 min em ritmo controlado com 2 min leves. Recupere antes de repetir.':'Mantenha ritmo de conversa e faça pausas leves se precisar.'
      return {id,type:'workout',title:final&&d===5?'Revisão em ritmo confortável':easy,minutes,description:'Aquecimento: 5 min leves. Bloco principal: '+(minutes-10)+' min. '+main+' Desaquecimento: 5 min leves.'}
    })
    return {number:i+1,days}
  }),
}))
