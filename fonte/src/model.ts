import { healthDefaults } from './wellness.mjs'
import { localDay, offsetDay, type sports } from './domain.mjs'

export type Sport = (typeof sports)[number]
export type Point = { ts: number; lat: number; lon: number; accuracy: number; alt: number | null; segment: number; active: number }
export type Workout = {
  id: string; title: string; sport: Sport; date: string; seconds: number; distance: number;
  quality: 'verified' | 'manual' | 'review'; points: Point[]; ascent: number | null;
  splits: { metres: number; seconds: number }[]; savedAt?: string;
}
export type Log = { id: string; day: string; ml: number; reversed?: boolean }
export type SleepEntry = {bed:string;wake:string;minutes:number;rested:number|null;tags:string[]}
export type MoodEntry = {rating:number;tags:string[]}
export type PainEntry = {intensity:number;region:string|null;side:string|null;flags:string[];note:string;persistent?:boolean}
export type HealthPreferences = {sleepGoal:number;waterGoal:number;bodyModel:string}
export type Checkin = {day:string;sleep?:SleepEntry;mood?:MoodEntry;pain?:PainEntry}
export type HealthPatch = Omit<Checkin,'day'>
export type Goal = { id: string; title: string; sport: Sport; start: string; end: string; km: number; count: number; minutes: number; canceled?: boolean }
export type Comment = { id: string; text: string; author: string; mine?: boolean }
export type Post = { publicMessage?:boolean; id: string; author: string; initials: string; date: string; text: string; likes: number; comments: Comment[]; mine?: boolean; liked?: boolean; image?: string; club?: string; workoutId?: string; share?: 'numbers' | 'map'; color?: string }
export type Club = { id: string; name: string; sport: Sport; city: string; description: string; members: number; cityId?:string; uf?:string; closed?: boolean; mine?: boolean; image?: string; joined?: boolean }
export type ClubEvent = { id: string; club: string; title: string; day: string; time: string; place: string; rsvp?: 'Vou' | 'Talvez' | 'Não vou' }
export type ScheduleItem = { id: string; title: string; sport: Sport; day: string; time: string; minutes: number; done?: boolean; workoutId?: string | null; planId?: string | null; timezone?: string }
export type ShoppingItem = { id: string; label: string; quantity: number; unit: string; checked: boolean; origin: 'Manual' | 'Receita' | 'Plano' }
export type MealItem = { id: string; food: string; grams: number }
export type Meal = { id: string; title: string; time: string; items: MealItem[] }
export type MealPlan = { id: string; title: string; meals: Meal[]; archived?: boolean }
export type Notice = { id: string; title: string; description: string; to: string; read?: boolean }
export type Saved = { id: string; type: 'Post' | 'Clube' | 'Plano' | 'Receita' | 'Alongamento' }
export type Settings = { sex?:string; exerciseAvatar?:import("./exercise-library").AvatarVariant; cover?:string; bio?:string; height_cm?:number; region?:{country:string;uf:string;cityId:string}; announcePace?:boolean; weeklySessions?:number; favoriteSport?:Sport; registered?:boolean; photo?:string; name: string; zone: string; private: boolean; waterTarget: number; healthSleepGoal:number; healthBodyModel:string; healthConsent: boolean; consentEvents: { time: string; accepted: boolean; version: string }[]; audio: boolean; vibration: boolean; notifications: boolean; nav: 'bottom' | 'top'; profileWeightKg: number | null }
export type PlanProgress = {id:string;version:number;start:string;paused:boolean;sessions:Record<string,{status:"done"|"skipped";date:string}>}
export type State = {
  planProgress:PlanProgress[];
  settings: Settings; workouts: Workout[]; water: Log[]; checkins: Checkin[]; goals: Goal[]; posts: Post[]; clubs: Club[]; events: ClubEvent[];
  schedule: ScheduleItem[]; shopping: ShoppingItem[]; meals: MealPlan[]; activeMeal: string; notices: Notice[];
  saved: Saved[]; following: string[]; blocked: string[]; reports: { id: string; target: string; reason: string }[]; joinedChallenge: boolean;
}

export const number = (value: number, digits = 0) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value)
export const km = (metres: number, digits = 2) => number(metres / 1000, digits)
export const day = (delta = 0, zone = 'America/Sao_Paulo') => offsetDay(localDay(new Date(), zone), delta)
const shortDateFormatter = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', timeZone: 'UTC' })
export const shortDate = (value: string) => shortDateFormatter.format(new Date(value.slice(0, 10) + 'T12:00:00Z'))
export const formatClock = (seconds: number) => [Math.floor(seconds / 3600), Math.floor(seconds % 3600 / 60), Math.floor(seconds % 60)].map(n => String(n).padStart(2, '0')).join(':')
export const shortTime = (seconds: number) => seconds >= 3600 ? `${Math.floor(seconds / 3600)}h ${Math.floor(seconds % 3600 / 60)}min` : `${Math.floor(seconds / 60)}min`
export const uid = () => crypto.randomUUID()
export const workoutDay = (date: string, zone: string) => localDay(date, zone)

export function initialState(demo = true): State {
  const rows: [string, Sport, number, number, number][] = [
    ['Corrida no parque', 'Corrida', 5800, 1920, 0],
    ['Pedal de fim de tarde', 'Ciclismo', 12400, 2280, -1],
    ['Corrida leve', 'Corrida', 4200, 1520, -2],
    ['Caminhada matinal', 'Caminhada', 3100, 1880, -3],
    ['Treino de ritmo', 'Corrida', 4900, 1590, -5],
    ['Volta pela cidade', 'Ciclismo', 6500, 1640, -6],
  ]
  return {
    settings: { name: demo ? 'Mariana Costa' : 'Atleta', zone: 'America/Sao_Paulo', private: true, waterTarget: healthDefaults.waterGoal, healthSleepGoal:healthDefaults.sleepGoal, healthBodyModel:healthDefaults.bodyModel, healthConsent: false, consentEvents: [], audio: false, vibration: false, notifications: true, nav: 'bottom', profileWeightKg: null },
    workouts: demo ? rows.map(([title, sport, distance, seconds, delta], index) => ({
      id: `demo-${index}`, title, sport, distance, seconds, date: day(delta) + 'T12:00:00Z',
      quality: 'verified', points: [], ascent: null, splits: [],
    })) : [],
    water: demo ? [{id: 'water1', day: day(), ml: 750}, {id: 'water2', day: day(), ml: 500}] : [],
    checkins: [],
    goals: demo ? [{id: 'goal1', title: 'Correr 30 km no mês', sport: 'Corrida', start: day(-16), end: day(14), km: 30, count: 0, minutes: 0}] : [],
    posts: demo ? [
      {id: 'p1', author: 'Lucas Almeida', initials: 'LA', date: day() + 'T10:30:00Z', text: 'A melhor parte de correr cedo é ter o parque só para a gente. Mais 8 km para a conta!', likes: 24, comments: [{id: 'c1', author: 'Fernanda Lima', text: 'Bora marcar o próximo treino!'}], color: 'violet', image: import.meta.env.BASE_URL + 'assets/route.webp'},
      {id: 'p2', author: 'Fernanda Lima', initials: 'FL', date: day(-1) + 'T20:30:00Z', text: 'Pedal em grupo hoje cedo. Marcamos a próxima saída para sábado.', likes: 18, comments: [], color: 'amber'},
    ] : [],
    clubs: demo ? [
      {id: 'club1', name: 'Corre Junto SP', sport: 'Corrida', city: 'São Paulo, SP', description: 'Treinos coletivos para todos os ritmos, com encontros aos sábados no parque.', members: 128, image: import.meta.env.BASE_URL + 'assets/route.webp'},
      {id: 'club2', name: 'Pedal Urbano', sport: 'Ciclismo', city: 'São Paulo, SP', description: 'Encontros para pedalar pela cidade e descobrir novos trajetos em grupo.', members: 84},
      {id: 'club3', name: 'Clube Águas Abertas', sport: 'Natação', city: 'Santos, SP', description: 'Grupo fechado de prática e troca de experiências de natação.', members: 36, closed: true},
    ] : [],
    events: demo ? [{id: 'event1', club: 'club1', title: 'Treino coletivo de sábado', day: day(4), time: '07:00', place: 'Parque Ibirapuera'}] : [],
    schedule: [], planProgress:[],
    shopping: [], meals: [], activeMeal: '',
    notices: demo ? [{id: 'n1', title: 'Sua meta está em andamento', description: 'Veja os treinos que já contribuíram para a sua meta de corrida.', to: '/goals'}, {id: 'n2', title: 'Planeje seu próximo treino', description: 'Escolha uma data e um horário na Agenda.', to: '/schedule'}] : [],
    saved: [], following: [], blocked: [], reports: [], joinedChallenge: false,
  }
}

export const routines = [
  {id: 'st1', name: 'Aquecimento pré-treino', description: 'Mobilidade para quadris, ombros e tornozelos.', exercises: [
    {name: 'Círculos com os ombros', area: 'Ombros', seconds: 25, instruction: 'Faça círculos lentos para frente e para trás, com os braços relaxados.'},
    {name: 'Marcha no lugar', area: 'Quadris', seconds: 30, instruction: 'Alterne os pés com movimento confortável e mantenha a postura ereta.'},
    {name: 'Mobilidade de tornozelo', area: 'Tornozelos', seconds: 25, instruction: 'Com apoio, mova cada tornozelo em círculos suaves.'},
  ]},
  {id: 'st2', name: 'Alongamento pós-treino', description: 'Movimentos suaves para pernas após a atividade.', exercises: [
    {name: 'Panturrilha com apoio', area: 'Panturrilhas', seconds: 30, instruction: 'Use uma parede como apoio e mantenha o calcanhar de trás no chão. Alterne os lados.'},
    {name: 'Alongamento de coxa', area: 'Quadríceps', seconds: 30, instruction: 'Com apoio, leve um pé em direção ao quadril. Alterne os lados com suavidade.'},
  ]},
  {id:'st3',name:'Mobilidade de braços e tronco',description:'Movimentos leves de ombros, tronco e punhos.',exercises:[
    {name:'Abrir e fechar os braços',area:'Ombros',seconds:25,instruction:'Abra os braços até uma altura confortável, sem forçar o ombro. Feche devagar à frente.'},
    {name:'Inclinação lateral suave',area:'Tronco',seconds:25,instruction:'Em pé, deixe as mãos junto às coxas. Incline levemente o tronco para um lado, volte ao centro e alterne.'},
    {name:'Flexão e extensão dos punhos',area:'Punhos',seconds:20,instruction:'Mantenha os antebraços parados. Incline as mãos suavemente para cima e para baixo, sem puxar os dedos.'},
  ]},
  {id:'st4',name:'Aquecimento leve de pernas',description:'Exercícios sem saltos para aquecer pernas e tornozelos.',exercises:[
    {name:'Elevação bilateral de calcanhares',area:'Panturrilhas',seconds:25,instruction:'Com apoio estável, eleve os calcanhares devagar e desça com controle.'},
    {name:'Passo lateral e retorno',area:'Quadris',seconds:25,instruction:'Dê um passo curto para o lado, aproxime o outro pé e retorne. Alterne os lados em ritmo confortável.'},
    {name:'Toque de calcanhar à frente',area:'Pernas',seconds:25,instruction:'Toque levemente o chão com um calcanhar à frente e recolha o pé. Alterne sem inclinar o tronco.'},
  ]},
]
