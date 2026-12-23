/** @type {import('../src/premium').Recipe[]} */
export const recipes = [
  {id:'r6',title:'Salada de frango e tomate',category:'Emagrecimento',duration:'10 min',icon:'',portions:2,items:[['frango',160],['tomate',240],['espinafre',60],['azeite',10]],steps:['Lave as folhas e corte o tomate.','Desfie o frango já assado e misture com os vegetais.','Tempere com o azeite e divida em duas porções.']},
  {id:'r7',title:'Arroz com frango e grão-de-bico',category:'Ganho de massa',duration:'15 min',icon:'',portions:2,items:[['arroz',300],['frango',240],['grao',180]],steps:['Escorra o grão-de-bico cozido.','Misture com o arroz cozido e o frango assado em pedaços.','Aqueça por completo e divida as porções.']},
  {id:'r8',title:'Iogurte com maçã e aveia',category:'Alimentação saudável',duration:'5 min',icon:'',portions:1,items:[['iogurte',170],['maca',100],['aveia',20]],steps:['Lave a maçã e retire o miolo.','Corte em pedaços e misture ao iogurte.','Acrescente a aveia e sirva.']},
  {id: 'r1', title: 'Tigela de iogurte e banana', category: 'Rápidas', duration: '5 min', icon: '🍌', portions: 2, items: [['iogurte', 340], ['banana', 200], ['aveia', 40]], steps: ['Divida o iogurte em duas tigelas.', 'Corte a banana em rodelas e distribua sobre o iogurte.', 'Finalize com aveia.']},
  {id: 'r2', title: 'Frango com arroz e brócolis', category: 'Alta Proteína', duration: '25 min', icon: '🥦', portions: 2, items: [['frango', 300], ['arroz', 240], ['brocolis', 200]], steps: ['Cozinhe o arroz conforme a embalagem.', 'Prepare o frango e cozinhe completamente.', 'Cozinhe o brócolis e monte as porções.']},
  {id: 'r3', title: 'Omelete de espinafre', category: 'Low Carb', duration: '12 min', icon: '🍳', portions: 1, items: [['ovo', 100], ['espinafre', 40], ['azeite', 5]], steps: ['Bata os ovos.', 'Refogue o espinafre em azeite.', 'Junte os ovos e cozinhe dos dois lados.']},
  {id: 'r4', title: 'Aveia com maçã', category: 'Pré-treino', duration: '10 min', icon: '🍎', portions: 1, items: [['aveia', 40], ['maca', 100], ['leite', 150]], steps: ['Cozinhe a aveia com o leite em fogo baixo.', 'Corte a maçã e sirva sobre a aveia.']},
  {id: 'r5', title: 'Salada de grão-de-bico', category: 'Vegetarianas', duration: '15 min', icon: '🥗', portions: 2, items: [['grao', 240], ['tomate', 180], ['azeite', 10]], steps: ['Escorra o grão-de-bico cozido.', 'Corte o tomate em cubos e misture.', 'Tempere com azeite antes de servir.']},
]
export const foods = {
  iogurte: {label: 'Iogurte natural', kcal: 61, protein: 3.47, carbs: 4.66, fat: 3.25},
  banana: {label: 'Banana crua', kcal: 89, protein: 1.09, carbs: 22.84, fat: 0.33},
  aveia: {label: 'Aveia em flocos, seca', kcal: 379, protein: 13.15, carbs: 67.7, fat: 6.52},
  frango: {label: 'Peito de frango assado', kcal: 165, protein: 31.02, carbs: 0, fat: 3.57},
  arroz: {label: 'Arroz branco cozido', kcal: 130, protein: 2.69, carbs: 28.17, fat: 0.28},
  brocolis: {label: 'Brócolis cozido', kcal: 35, protein: 2.38, carbs: 7.18, fat: 0.41},
  ovo: {label: 'Ovo inteiro cru', kcal: 143, protein: 12.56, carbs: 0.72, fat: 9.51},
  espinafre: {label: 'Espinafre cru', kcal: 23, protein: 2.86, carbs: 3.63, fat: 0.39},
  azeite: {label: 'Azeite de oliva', kcal: 884, protein: 0, carbs: 0, fat: 100},
  maca: {label: 'Maçã crua com casca', kcal: 52, protein: 0.26, carbs: 13.81, fat: 0.17},
  leite: {label: 'Leite integral', kcal: 61, protein: 3.15, carbs: 4.8, fat: 3.25},
  grao: {label: 'Grão-de-bico cozido', kcal: 164, protein: 8.86, carbs: 27.42, fat: 2.59},
  tomate: {label: 'Tomate cru', kcal: 18, protein: 0.88, carbs: 3.89, fat: 0.2},
}

/** @type {import('../src/premium').TrainingPlan[]} */
export const plans = [
  {id: 'plan1', title: 'Primeiros passos na corrida', sport: 'Corrida', level: 'Iniciante', description: 'Experimente alternar corrida confortável e caminhada em sessões curtas.', sessions: [[0, 'Corrida e caminhada', 20], [2, 'Corrida leve', 25], [4, 'Corrida e caminhada', 25], [7, 'Corrida leve', 30]]},
  {id: 'plan2', title: 'Mais tempo no pedal', sport: 'Ciclismo', level: 'Intermediário', description: 'Organize pedais de base com dias de recuperação entre as sessões.', sessions: [[0, 'Pedal de base', 35], [3, 'Pedal confortável', 45], [6, 'Pedal de base', 50]]},
  {id: 'plan3', title: 'Caminhada na rotina', sport: 'Caminhada', level: 'Iniciante', description: 'Reserve dias e horários para caminhar em um ritmo confortável.', sessions: [[0, 'Caminhada leve', 15], [2, 'Caminhada leve', 20], [5, 'Caminhada leve', 25]]},
]
