/** @type {import('../src/premium').Recipe[]} */
const originalRecipes = [
  {id:'r6',title:'Salada de frango e tomate',category:'Pratos principais',duration:'10 min',icon:'',portions:2,items:[['frango',160],['tomate',240],['espinafre',60],['azeite',10]],steps:['Lave as folhas e corte o tomate.','Desfie o frango já assado e misture com os vegetais.','Tempere com o azeite e divida em duas porções.']},
  {id:'r7',title:'Arroz com frango e grão-de-bico',category:'Pratos principais',duration:'15 min',icon:'',portions:2,items:[['arroz',300],['frango',240],['grao',180]],steps:['Escorra o grão-de-bico cozido.','Misture com o arroz cozido e o frango assado em pedaços.','Aqueça por completo e divida as porções.']},
  {id:'r8',title:'Iogurte com maçã e aveia',category:'Café da manhã',duration:'5 min',icon:'',portions:1,items:[['iogurte',170],['maca',100],['aveia',20]],steps:['Lave a maçã e retire o miolo.','Corte em pedaços e misture ao iogurte.','Acrescente a aveia e sirva.']},
  {id: 'r1', title: 'Tigela de iogurte e banana', category: 'Café da manhã', duration: '5 min', icon: '🍌', portions: 2, items: [['iogurte', 340], ['banana', 200], ['aveia', 40]], steps: ['Divida o iogurte em duas tigelas.', 'Corte a banana em rodelas e distribua sobre o iogurte.', 'Finalize com aveia.']},
  {id: 'r2', title: 'Frango com arroz e brócolis', category: 'Pratos principais', duration: '25 min', icon: '🥦', portions: 2, items: [['frango', 300], ['arroz', 240], ['brocolis', 200]], steps: ['Separe o arroz já cozido e o frango já assado. Corte o frango em tiras.', 'Cozinhe o brócolis no vapor por 5 a 7 minutos, até ficar macio e firme.', 'Aqueça o arroz e o frango completamente. Distribua em dois pratos com o brócolis.']},
  {id: 'r3', title: 'Omelete de espinafre', category: 'Lanches', duration: '12 min', icon: '🍳', portions: 1, items: [['ovo', 100], ['espinafre', 40], ['azeite', 5]], steps: ['Bata os ovos.', 'Refogue o espinafre em azeite.', 'Junte os ovos e cozinhe dos dois lados.']},
  {id: 'r4', title: 'Aveia com maçã', category: 'Café da manhã', duration: '10 min', icon: '🍎', portions: 1, items: [['aveia', 40], ['maca', 100], ['leite', 150]], steps: ['Cozinhe a aveia com o leite em fogo baixo.', 'Corte a maçã e sirva sobre a aveia.']},
  {id: 'r5', title: 'Salada de grão-de-bico', category: 'Pratos principais', duration: '15 min', icon: '🥗', portions: 2, items: [['grao', 240], ['tomate', 180], ['azeite', 10]], steps: ['Escorra o grão-de-bico cozido.', 'Corte o tomate em cubos e misture.', 'Tempere com azeite antes de servir.']},
]
const originalFoods = {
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


/** @type {import('../src/premium').Recipe[]} */
const newRecipes = [
  {"id": "n01", "title": "Panqueca de banana e aveia", "category": "Café da manhã", "duration": "15 min", "icon": "", "portions": 1, "items": [["banana", 110], ["aveia", 35], ["ovo", 50]], "steps": ["Amasse a banana. Misture com o ovo batido e a aveia.", "Aqueça uma frigideira antiaderente em fogo baixo. Distribua a massa em três porções pequenas.", "Cozinhe por cerca de 2 minutos de cada lado, até firmar e dourar."]},
  {"id": "n02", "title": "Sanduíche tostado de frango e espinafre", "category": "Lanches", "duration": "12 min", "icon": "", "portions": 1, "items": [["pao", 65], ["frango", 85], ["tomate", 45], ["espinafre", 20]], "steps": ["Fatie o tomate, lave e seque as folhas e desfie o frango já assado.", "Monte o sanduíche com os três recheios entre as fatias de pão.", "Doure em frigideira seca por cerca de 2 minutos de cada lado."]},
  {"id": "n03", "title": "Ovos mexidos com tomate e espinafre", "category": "Café da manhã", "duration": "12 min", "icon": "", "portions": 1, "items": [["ovo", 100], ["tomate", 80], ["espinafre", 25], ["azeite", 5]], "steps": ["Corte o tomate em cubinhos e pique o espinafre lavado. Bata os ovos à parte.", "Refogue os vegetais no azeite por 2 minutos. Abaixe o fogo.", "Junte os ovos e mexa até ficarem completamente firmes."]},
  {"id": "n04", "title": "Arroz com brócolis e ovo cozido", "category": "Pratos principais", "duration": "18 min", "icon": "", "portions": 1, "items": [["arroz", 150], ["brocolis", 110], ["ovo", 100], ["azeite", 5]], "steps": ["Cozinhe os ovos por 10 minutos após a água ferver. Passe por água fria, descasque e fatie.", "Cozinhe o brócolis no vapor por 5 minutos e aqueça o arroz já cozido.", "Monte a tigela com arroz, brócolis e ovos. Regue com o azeite."]},
  {"id": "n05", "title": "Pasta de grão-de-bico com palitos de cenoura", "category": "Lanches", "duration": "12 min", "icon": "", "portions": 1, "items": [["grao", 160], ["azeite", 10], ["agua", 35], ["cenoura", 100]], "steps": ["Bata o grão-de-bico cozido com o azeite. Adicione a água aos poucos até ficar cremoso.", "Lave e descasque a cenoura. Corte em palitos finos.", "Sirva a pasta em uma tigela pequena com os palitos ao lado."]},
  {"id": "n06", "title": "Muffins de ovo com brócolis", "category": "Café da manhã", "duration": "30 min", "icon": "", "portions": 1, "items": [["ovo", 150], ["brocolis", 120], ["azeite", 5]], "steps": ["Preaqueça o forno a 190 °C. Pique o brócolis, cozinhe no vapor por 3 minutos e escorra.", "Bata os ovos e misture o brócolis. Unte três cavidades de forma de muffin com o azeite e distribua.", "Asse por 17 a 20 minutos, até o centro ficar firme."]},
  {"id": "n07", "title": "Torradas com tomate e azeite", "category": "Lanches", "duration": "12 min", "icon": "", "portions": 1, "items": [["pao", 65], ["tomate", 100], ["azeite", 8]], "steps": ["Corte o tomate em cubinhos e descarte o excesso de líquido. Misture com o azeite.", "Doure as fatias de pão em frigideira quente.", "Distribua o tomate sobre as torradas já douradas e sirva."]},
  {"id": "n08", "title": "Batata-doce assada com grão-de-bico", "category": "Pratos principais", "duration": "38 min", "icon": "", "portions": 1, "items": [["batata", 210], ["grao", 100], ["espinafre", 35], ["azeite", 8]], "steps": ["Aqueça o forno a 210 °C. Corte a batata-doce em cubos e misture com metade do azeite.", "Asse por 20 minutos. Junte o grão-de-bico cozido e deixe por mais 6 a 8 minutos.", "Refogue o espinafre no azeite restante por 1 minuto e sirva junto."]},
  {"id": "n09", "title": "Mingau de banana com canela", "category": "Café da manhã", "duration": "12 min", "icon": "", "portions": 1, "items": [["banana", 110], ["aveia", 35], ["leite", 180], ["canela", 1]], "steps": ["Amasse a banana com um garfo.", "Leve leite e aveia ao fogo baixo por 5 a 7 minutos e mexa até engrossar.", "Incorpore a banana, cozinhe por mais 1 minuto e finalize com a canela."]},
  {"id": "n10", "title": "Omelete de cenoura ralada", "category": "Lanches", "duration": "14 min", "icon": "", "portions": 1, "items": [["ovo", 100], ["cenoura", 65], ["azeite", 5]], "steps": ["Descasque e rale a cenoura. Bata os ovos em uma tigela.", "Refogue a cenoura no azeite por 2 minutos e adicione os ovos batidos.", "Cozinhe em fogo baixo até firmar. Vire e cozinhe o outro lado antes de servir."]},
  {"id": "j01", "title": "Suco de laranja e cenoura", "category": "Sucos", "duration": "8 min", "icon": "", "portions": 1, "items": [["laranja", 150], ["cenoura", 55], ["agua", 90]], "steps": ["Descasque a laranja, retire as sementes e pique a cenoura descascada.", "Bata os ingredientes no liquidificador por cerca de 45 segundos, até ficar homogêneo.", "Transfira para um copo e sirva imediatamente."]},
  {"id": "j02", "title": "Suco de abacaxi com hortelã", "category": "Sucos", "duration": "8 min", "icon": "", "portions": 1, "items": [["abacaxi", 150], ["hortela", 3], ["agua", 125]], "steps": ["Descasque o abacaxi, retire o miolo duro e lave as folhas de hortelã.", "Bata os ingredientes no liquidificador por cerca de 45 segundos, até ficar homogêneo.", "Transfira para um copo e sirva imediatamente."]},
  {"id": "j03", "title": "Suco de melancia e limão", "category": "Sucos", "duration": "8 min", "icon": "", "portions": 1, "items": [["melancia", 240], ["limao", 15]], "steps": ["Retire a casca e as sementes da melancia. Esprema o limão e use o sumo.", "Bata os ingredientes no liquidificador por cerca de 45 segundos, até ficar homogêneo.", "Transfira para um copo e sirva imediatamente."]},
  {"id": "j04", "title": "Suco de maçã com limão", "category": "Sucos", "duration": "8 min", "icon": "", "portions": 1, "items": [["maca", 145], ["limao", 15], ["agua", 130]], "steps": ["Lave a maçã, retire o miolo e corte em cubos. Esprema o limão.", "Bata os ingredientes no liquidificador por cerca de 45 segundos, até ficar homogêneo.", "Transfira para um copo e sirva imediatamente."]},
  {"id": "j05", "title": "Suco de maçã e espinafre", "category": "Sucos", "duration": "8 min", "icon": "", "portions": 1, "items": [["maca", 140], ["espinafre", 25], ["agua", 125]], "steps": ["Lave o espinafre. Retire o miolo da maçã e corte a polpa.", "Bata os ingredientes no liquidificador por cerca de 45 segundos, até ficar homogêneo.", "Transfira para um copo e sirva imediatamente."]},
  {"id": "j06", "title": "Suco de beterraba e laranja", "category": "Sucos", "duration": "8 min", "icon": "", "portions": 1, "items": [["beterraba", 60], ["laranja", 150], ["agua", 90]], "steps": ["Descasque e rale a beterraba crua. Descasque a laranja e retire as sementes.", "Bata os ingredientes no liquidificador por cerca de 45 segundos, até ficar homogêneo.", "Transfira para um copo e sirva imediatamente."]},
  {"id": "j07", "title": "Suco de manga com limão", "category": "Sucos", "duration": "8 min", "icon": "", "portions": 1, "items": [["manga", 145], ["limao", 12], ["agua", 145]], "steps": ["Descasque a manga e corte a polpa longe do caroço. Esprema o limão.", "Bata os ingredientes no liquidificador por cerca de 45 segundos, até ficar homogêneo.", "Transfira para um copo e sirva imediatamente."]},
  {"id": "j08", "title": "Suco de abacaxi e gengibre", "category": "Sucos", "duration": "8 min", "icon": "", "portions": 1, "items": [["abacaxi", 155], ["gengibre", 3], ["agua", 130]], "steps": ["Descasque o abacaxi e pique a polpa sem o miolo. Descasque e rale o gengibre.", "Bata os ingredientes no liquidificador por cerca de 45 segundos, até ficar homogêneo.", "Transfira para um copo e sirva imediatamente."]},
  {"id": "j09", "title": "Suco de pepino com limão", "category": "Sucos", "duration": "8 min", "icon": "", "portions": 1, "items": [["pepino", 155], ["limao", 22], ["agua", 110]], "steps": ["Lave e corte o pepino. Esprema o limão e descarte as sementes.", "Bata os ingredientes no liquidificador por cerca de 45 segundos, até ficar homogêneo.", "Transfira para um copo e sirva imediatamente."]},
  {"id": "j10", "title": "Suco de morango e laranja", "category": "Sucos", "duration": "8 min", "icon": "", "portions": 1, "items": [["morango", 100], ["laranja", 145], ["agua", 55]], "steps": ["Lave os morangos e retire as folhas. Descasque a laranja e descarte as sementes.", "Bata os ingredientes no liquidificador por cerca de 45 segundos, até ficar homogêneo.", "Transfira para um copo e sirva imediatamente."]},
  {"id": "v01", "title": "Vitamina de banana e aveia", "category": "Vitaminas", "duration": "7 min", "icon": "", "portions": 1, "items": [["banana", 100], ["aveia", 20], ["leite", 175]], "steps": ["Descasque e fatie a banana.", "Leve todos os ingredientes ao liquidificador. Bata por 45 a 60 segundos ou até a mistura ficar cremosa.", "Sirva em um copo, de preferência com os ingredientes já gelados."]},
  {"id": "v02", "title": "Vitamina de morango e iogurte", "category": "Vitaminas", "duration": "7 min", "icon": "", "portions": 1, "items": [["morango", 120], ["iogurte", 150], ["leite", 45]], "steps": ["Lave os morangos e retire as folhas.", "Leve todos os ingredientes ao liquidificador. Bata por 45 a 60 segundos ou até a mistura ficar cremosa.", "Sirva em um copo, de preferência com os ingredientes já gelados."]},
  {"id": "v03", "title": "Vitamina de manga com leite", "category": "Vitaminas", "duration": "7 min", "icon": "", "portions": 1, "items": [["manga", 125], ["leite", 170]], "steps": ["Descasque a manga e destaque a polpa do caroço.", "Leve todos os ingredientes ao liquidificador. Bata por 45 a 60 segundos ou até a mistura ficar cremosa.", "Sirva em um copo, de preferência com os ingredientes já gelados."]},
  {"id": "v04", "title": "Vitamina de maçã com canela", "category": "Vitaminas", "duration": "7 min", "icon": "", "portions": 1, "items": [["maca", 120], ["leite", 170], ["canela", 1]], "steps": ["Lave a maçã, retire o miolo e corte a polpa.", "Leve todos os ingredientes ao liquidificador. Bata por 45 a 60 segundos ou até a mistura ficar cremosa.", "Sirva em um copo, de preferência com os ingredientes já gelados."]},
  {"id": "v05", "title": "Vitamina de banana com cacau", "category": "Vitaminas", "duration": "7 min", "icon": "", "portions": 1, "items": [["banana", 105], ["cacau", 8], ["leite", 175]], "steps": ["Descasque a banana, corte em rodelas e separe o cacau em pó.", "Leve todos os ingredientes ao liquidificador. Bata por 45 a 60 segundos ou até a mistura ficar cremosa.", "Sirva em um copo, de preferência com os ingredientes já gelados."]},
  {"id": "v06", "title": "Vitamina de abacaxi e iogurte", "category": "Vitaminas", "duration": "7 min", "icon": "", "portions": 1, "items": [["abacaxi", 115], ["iogurte", 160], ["leite", 40]], "steps": ["Descasque o abacaxi e pique a polpa sem o miolo duro.", "Leve todos os ingredientes ao liquidificador. Bata por 45 a 60 segundos ou até a mistura ficar cremosa.", "Sirva em um copo, de preferência com os ingredientes já gelados."]},
  {"id": "v07", "title": "Vitamina de mamão com leite", "category": "Vitaminas", "duration": "7 min", "icon": "", "portions": 1, "items": [["mamao", 145], ["leite", 155]], "steps": ["Retire as sementes do mamão e separe a polpa com uma colher.", "Leve todos os ingredientes ao liquidificador. Bata por 45 a 60 segundos ou até a mistura ficar cremosa.", "Sirva em um copo, de preferência com os ingredientes já gelados."]},
  {"id": "v08", "title": "Vitamina de abacate com leite", "category": "Vitaminas", "duration": "7 min", "icon": "", "portions": 1, "items": [["abacate", 90], ["leite", 190]], "steps": ["Separe a polpa do abacate, descartando casca e caroço.", "Leve todos os ingredientes ao liquidificador. Bata por 45 a 60 segundos ou até a mistura ficar cremosa.", "Sirva em um copo, de preferência com os ingredientes já gelados."]},
  {"id": "v09", "title": "Vitamina de morango e banana", "category": "Vitaminas", "duration": "7 min", "icon": "", "portions": 1, "items": [["morango", 90], ["banana", 80], ["leite", 155]], "steps": ["Lave os morangos e retire as folhas. Descasque e fatie a banana.", "Leve todos os ingredientes ao liquidificador. Bata por 45 a 60 segundos ou até a mistura ficar cremosa.", "Sirva em um copo, de preferência com os ingredientes já gelados."]},
  {"id": "v10", "title": "Vitamina de manga, banana e aveia", "category": "Vitaminas", "duration": "7 min", "icon": "", "portions": 1, "items": [["manga", 95], ["banana", 65], ["aveia", 15], ["leite", 155]], "steps": ["Descasque e corte a manga e a banana. Separe a aveia.", "Leve todos os ingredientes ao liquidificador. Bata por 45 a 60 segundos ou até a mistura ficar cremosa.", "Sirva em um copo, de preferência com os ingredientes já gelados."]},
]

/** @type {import('../src/premium').Recipe[]} */
const secondEdition = [
  {"id": "vol2-01", "title": "Torrada de abacate com ovo", "category": "Café da manhã", "duration": "16 min", "icon": "", "portions": 1, "items": [["pao", 65], ["abacate", 75], ["ovo", 50]], "steps": ["Cozinhe o ovo por 10 minutos após a água ferver. Resfrie, descasque e fatie.", "Amasse a polpa do abacate e doure o pão. Distribua a polpa e o ovo sobre as torradas."]},
  {"id": "vol2-02", "title": "Arroz integral com feijão-preto e abóbora", "category": "Pratos principais", "duration": "35 min", "icon": "", "portions": 1, "items": [["integral", 150], ["feijao", 120], ["abobora", 160], ["azeite", 8]], "steps": ["Corte a abóbora em cubos e envolva no azeite. Asse a 210 °C por 25 minutos, até ficar macia.", "Aqueça o arroz e o feijão já cozidos. Monte a tigela com a abóbora assada."]},
  {"id": "vol2-03", "title": "Salmão assado com batatas", "category": "Pratos principais", "duration": "40 min", "icon": "", "portions": 1, "items": [["salmao", 140], ["batatainglesa", 180], ["azeite", 8]], "steps": ["Corte a batata em gomos, misture no azeite e asse a 210 °C por 25 minutos.", "Junte o salmão em uma parte livre da assadeira por cerca de 12 a 15 minutos. Use um termômetro para confirmar 63 °C no centro do peixe."]},
  {"id": "vol2-04", "title": "Iogurte com morango e linhaça", "category": "Café da manhã", "duration": "6 min", "icon": "", "portions": 1, "items": [["iogurte", 170], ["morango", 110], ["linhaca", 10]], "steps": ["Lave os morangos, retire as folhas e corte a fruta em cubos.", "Sirva sobre o iogurte e polvilhe a linhaça triturada."]},
  {"id": "vol2-05", "title": "Sanduíche de ricota com pepino", "category": "Lanches", "duration": "9 min", "icon": "", "portions": 1, "items": [["pao", 65], ["ricota", 70], ["pepino", 60]], "steps": ["Lave o pepino e corte em fatias finas. Amasse a ricota.", "Distribua a ricota e as fatias de pepino entre duas fatias de pão."]},
  {"id": "vol2-06", "title": "Salada de feijão-branco e tomate", "category": "Pratos principais", "duration": "10 min", "icon": "", "portions": 1, "items": [["branco", 160], ["tomate", 125], ["azeite", 8], ["limao", 10]], "steps": ["Escorra o feijão já cozido e corte o tomate em cubos.", "Misture os dois e tempere com o azeite e o sumo de limão."]},
  {"id": "vol2-07", "title": "Sopa de ervilha e batata", "category": "Pratos principais", "duration": "26 min", "icon": "", "portions": 1, "items": [["ervilha", 150], ["batatainglesa", 100], ["agua", 230], ["azeite", 5]], "steps": ["Descasque e pique a batata. Cozinhe na água por 12 minutos ou até amaciar.", "Junte as ervilhas e cozinhe por mais 5 minutos. Reserve uma colher dos pedaços, bata o restante com um mixer e sirva com os pedaços e o azeite."]},
  {"id": "vol2-08", "title": "Maçã assada com aveia e canela", "category": "Lanches", "duration": "30 min", "icon": "", "portions": 1, "items": [["maca", 160], ["aveia", 25], ["canela", 1], ["agua", 25]], "steps": ["Corte a maçã ao meio e retire o miolo. Misture aveia, canela e a água.", "Cubra as metades com a mistura. Asse a 190 °C por 20 a 25 minutos, até a maçã ficar macia."]},
  {"id": "vol2-09", "title": "Suco de laranja e abacaxi", "category": "Sucos", "duration": "8 min", "icon": "", "portions": 1, "items": [["laranja", 140], ["abacaxi", 120], ["agua", 70]], "steps": ["Descasque a laranja e retire as sementes. Pique o abacaxi sem o miolo duro.", "Bata com a água filtrada gelada e sirva."]},
  {"id": "vol2-10", "title": "Suco de melão e hortelã", "category": "Sucos", "duration": "7 min", "icon": "", "portions": 1, "items": [["melao", 200], ["hortela", 3], ["agua", 90]], "steps": ["Retire a casca e as sementes do melão. Lave a hortelã.", "Bata tudo com a água filtrada gelada por cerca de 40 segundos. Sirva em seguida."]},
  {"id": "vol2-11", "title": "Vitamina de framboesa e banana", "category": "Vitaminas", "duration": "7 min", "icon": "", "portions": 1, "items": [["framboesa", 90], ["banana", 75], ["leite", 170]], "steps": ["Lave as framboesas e corte a banana descascada.", "Bata com o leite gelado por 45 segundos, até ficar cremoso."]},
  {"id": "vol2-12", "title": "Vitamina de maracujá com iogurte", "category": "Vitaminas", "duration": "8 min", "icon": "", "portions": 1, "items": [["maracuja", 50], ["iogurte", 160], ["banana", 60], ["leite", 50]], "steps": ["Reserve uma colher pequena de polpa de maracujá e passe o restante por uma peneira. Descasque e corte a banana.", "Bata a polpa coada com o iogurte, o leite e a banana. Sirva gelada e finalize com a polpa reservada."]},
]

export const recipes = [...originalRecipes, ...newRecipes, ...secondEdition].map(recipe => ({
  ...recipe, image: `recipes/${recipe.id}.webp`, thumbnail: `recipes/${recipe.id}-320.webp`,
}))

export const foods = {
  ...originalFoods,
  integral: {label: "Arroz integral cozido"},
  feijao: {label: "Feijão-preto cozido"},
  abobora: {label: "Abóbora sem casca"},
  salmao: {label: "Filé de salmão"},
  batatainglesa: {label: "Batata inglesa"},
  linhaca: {label: "Linhaça moída"},
  ricota: {label: "Ricota"},
  branco: {label: "Feijão-branco cozido"},
  ervilha: {label: "Ervilha congelada"},
  melao: {label: "Melão sem casca e sementes"},
  framboesa: {label: "Framboesa"},
  maracuja: {label: "Polpa de maracujá"},

  pao: {label: "Pão integral"},
  agua: {label: "Água filtrada"},
  cenoura: {label: "Cenoura crua"},
  batata: {label: "Batata-doce crua"},
  canela: {label: "Canela em pó"},
  laranja: {label: "Laranja sem casca"},
  abacaxi: {label: "Abacaxi sem casca"},
  hortela: {label: "Hortelã fresca"},
  melancia: {label: "Melancia sem casca"},
  limao: {label: "Sumo de limão"},
  beterraba: {label: "Beterraba crua"},
  manga: {label: "Manga sem casca"},
  gengibre: {label: "Gengibre fresco"},
  pepino: {label: "Pepino cru"},
  morango: {label: "Morango"},
  cacau: {label: "Cacau em pó sem açúcar"},
  mamao: {label: "Mamão sem casca e sementes"},
  abacate: {label: "Polpa de abacate"},
}

/** @type {import('../src/premium').TrainingPlan[]} */
export const plans = [
  {id: 'plan1', title: 'Primeiros passos na corrida', sport: 'Corrida', level: 'Iniciante', description: 'Experimente alternar corrida confortável e caminhada em sessões curtas.', sessions: [[0, 'Corrida e caminhada', 20], [2, 'Corrida leve', 25], [4, 'Corrida e caminhada', 25], [7, 'Corrida leve', 30]]},
  {id: 'plan2', title: 'Mais tempo no pedal', sport: 'Ciclismo', level: 'Intermediário', description: 'Organize pedais de base com dias de recuperação entre as sessões.', sessions: [[0, 'Pedal de base', 35], [3, 'Pedal confortável', 45], [6, 'Pedal de base', 50]]},
  {id: 'plan3', title: 'Caminhada na rotina', sport: 'Caminhada', level: 'Iniciante', description: 'Reserve dias e horários para caminhar em um ritmo confortável.', sessions: [[0, 'Caminhada leve', 15], [2, 'Caminhada leve', 20], [5, 'Caminhada leve', 25]]},
]
