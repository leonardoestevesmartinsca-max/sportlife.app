export type AvatarVariant='neutral'|'masculine'|'feminine'
export type ExerciseDraft={id:string;name:string;area:string;objective:string;instruction:string;mistake:string;adaptation:string;avoid:string;reps:string;level:string}

const moves=[
 ['low-jack','Polichinelo sem salto','Corpo inteiro','Elevar gradualmente o esforço','Dê um passo lateral e eleve os braços até onde for confortável. Volte ao centro e alterne.','Prender a respiração ou bater os pés.','Mantenha os braços abaixo dos ombros.','Dor ao apoiar o pé ou ao erguer os braços.','6 por lado'],
 ['heel-tap','Toque de calcanhar à frente','Pernas','Aquecer pernas com pouco impacto','Toque um calcanhar no chão à frente. Recolha o pé e alterne sem inclinar o tronco.','Travar o joelho do pé de apoio.','Faça junto a uma parede para apoio.','Dor no joelho ou instabilidade.', '6 por lado'],
 ['wrist-circles','Círculos de punho','Punhos','Mover os punhos com controle','Com cotovelos relaxados, faça círculos pequenos com as mãos. Inverta o sentido.','Mover os antebraços junto ou forçar a amplitude.','Faça com o antebraço apoiado.','Dor aguda ou lesão recente no punho.', '6 por sentido'],
 ['trunk-turn','Rotação suave de tronco','Tronco','Aquecer a rotação do tronco','Em pé, com joelhos relaxados, gire o tronco levemente para um lado e volte. Alterne.','Forçar o giro ou fazer movimentos bruscos.','Faça sentado, com os pés apoiados.','Dor nas costas que aumente ao girar.', '5 por lado'],
 ['hip-circles','Círculos de quadril','Quadris','Mobilizar o quadril em pequena amplitude','Com os pés afastados, mova o quadril em círculos lentos. Inverta o sentido.','Arquear a lombar para ganhar amplitude.','Use apoio estável e diminua o círculo.','Dor no quadril ou na lombar.', '5 por sentido'],
 ['supported-knee','Elevação de joelho com apoio','Quadris','Controlar a elevação de uma perna','Com uma mão na parede, erga um joelho até uma altura confortável. Desça e troque.','Inclinar o tronco ou puxar o joelho com a mão.','Eleve menos ou mantenha a ponta do pé perto do chão.','Dor no quadril ou falta de equilíbrio.', '5 por lado'],
 ['heel-curl','Calcanhar em direção ao glúteo','Pernas','Aquecer a flexão do joelho','Flexione um joelho e aproxime o calcanhar do glúteo sem puxar o pé. Volte devagar e alterne.','Levar o joelho à frente ou tocar com impacto.','Use apoio e reduza a flexão.','Dor ao dobrar o joelho.', '6 por lado'],
 ['short-lunge','Avanço dinâmico curto','Pernas','Treinar transferência de peso','Dê um passo curto à frente. Flexione levemente os joelhos e retorne ao centro. Alterne.','Deixar o joelho da frente cair para dentro.','Limite o movimento à transferência de peso, com apoio.','Dor ou instabilidade no joelho.', '5 por lado'],
 ['leg-swing','Balanço controlado da perna','Quadris','Mobilizar a perna sem impulso','Apoie uma mão na parede. Balance uma perna à frente e para trás em trajetória curta. Troque.','Arquejar a lombar ou chutar alto.','Faça pequenos toques do pé à frente e atrás.','Dor no quadril ou dificuldade para apoiar um pé.', '6 por lado'],
 ['calf-raise','Elevação bilateral de calcanhares','Panturrilhas','Aquecer a panturrilha','Com mãos em apoio estável, eleve os dois calcanhares devagar. Desça com controle.','Virar os tornozelos para fora.','Faça sentado, com os pés no chão.','Dor no tendão ou no tornozelo.', '8 repetições'],
 ['wall-reach','Deslizamento dos braços na parede','Ombros','Mobilizar ombros sem carga','Aproxime os antebraços da parede. Deslize para cima até onde for confortável e retorne.','Encolher os ombros ou arquear a lombar.','Reduza a altura ou faça com um braço por vez.','Dor ou formigamento ao elevar o braço.', '6 repetições'],
 ['scapular-set','Aproximação suave das escápulas','Ombros','Ativar musculatura entre as escápulas','Com braços relaxados, aproxime suavemente as escápulas por um instante. Solte.','Forçar o pescoço ou prender a respiração.','Faça sentado com apoio nos pés.','Dor no pescoço ou entre os ombros.', '8 repetições'],
]
export const exerciseDrafts:ExerciseDraft[]=moves.map(([id,name,area,objective,instruction,mistake,adaptation,avoid,reps])=>({id,name,area,objective,instruction,mistake,adaptation,avoid,reps,level:'Leve'}))

// Populate only with validated original renders. Missing variants never request nonexistent files.
export const exerciseClips:Record<string,Partial<Record<AvatarVariant,string>>>=Object.fromEntries(
  [3,2,3,3].flatMap((count,group)=>Array.from({length:count},(_,index)=>{
    const id='st'+(group+1)+'-'+(index+1)
    return [id,{feminine:'assets/exercises/'+id+'-feminine.mp4'}]
  })),
)
