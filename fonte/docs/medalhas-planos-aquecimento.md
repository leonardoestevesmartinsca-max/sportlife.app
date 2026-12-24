# Medalhas, planos e demonstrações

O build usa React, TypeScript, Vite e HashRouter no GitHub Pages. Firebase Authentication exige confirmação de e-mail. O Firestore mantém o estado privado da conta sob sportlife_private_v1/{uid}/entries. Treinos e perfil compartilham a sincronização existente. As conquistas são derivadas do histórico e não têm documentos ou datas gravadas previamente. A entrega não executa migração, exportação de dados de usuários, alteração de regras ou ativação de faturamento.

## Medalhas

A fonte original da arte é src/medal-art.tsx. Os vetores usam moldura, modalidade, símbolo do critério e valor distintos. O total é 203 marcos: 12 modalidades, 7 de frequência e 7 de tempo para cada, mais 7 de distância para cada uma das 5 modalidades que a registram. O ID visual usa o índice original estável da modalidade, o critério e o limiar. Os limiares existentes permanecem. Para as quatro modalidades com gravação por GPS, somente treinos verificados contam. Em Corrida e Caminhada, a distância mínima é de 1 km por treino verificado para qualquer medalha da modalidade. Nas demais, registros manuais concluídos com tempo positivo também contam, inclusive Natação. Frequência soma treinos únicos por ID, distância soma os metros registrados e tempo soma os segundos ativos. Atividades em revisão e sessões da Agenda não são elegíveis. O app apura a data pelo primeiro cruzamento do limiar nos treinos elegíveis, em ordem cronológica. Nenhuma medalha foi recalculada no banco.

## Homologação esportiva

O catálogo público existente mantém plan1 (Corrida), plan2 (Ciclismo) e plan3 (Caminhada), incluindo a Agenda e vínculos previamente salvos. src/training-curriculum.ts contém 12 currículos editoriais com todos os dias, incluindo seis nomes de corrida exigidos e três currículos por cada outra categoria. São rascunhos, sujeitos a revisão de cargas, contraindicações, especificidade de provas e adequação individual. A visualização local de homologação permite registrar início, pausa, conclusão, pulo e reabertura. O progresso utiliza o estado privado existente e grava somente em ações. A carga textual, as sessões e as artes não são duplicadas no Firestore. Para os 12 exercícios novos, a ficha editorial inclui orientação, erro comum, alternativa e situação para evitar. As fichas e o acompanhamento ficam na prévia de desenvolvimento até a aprovação profissional.

## Mídia

O componente ExerciseVideo oferece loop silenciado, controle nativo, movimento reduzido e uma mensagem quando não há vídeo. A preferência é privada. Para disponibilizar mídia, equipe de animação deve produzir os loops originais conforme a postura aprovada e registrar os caminhos por ID e variante em exerciseClips. Os IDs das rotinas antigas são st1-1, st1-2, st1-3, st2-1 e st2-2. Os dos rascunhos constam em exerciseDrafts. Os arquivos, quando produzidos e revisados, ficam em fonte/public/assets/exercises com uso sob demanda. Esta atualização não inclui vídeos nem arquivos de rig.

## Publicação e reversão

A parte liberada pode ser publicada sem novas regras ou índices. Antes de mover rascunhos para o catálogo público, registrar revisor habilitado, realizar homologação e conferir os ativos originais. Para reverter o frontend, use um commit de reversão e aguarde o build do Pages e a substituição do service worker. O Firestore permanece intacto.

## Demonstrações de mobilidade

As quatro rotinas públicas têm 11 demonstrações MP4 originais com figura feminina sem rosto, em loop silencioso, com controles nativos e respeito a movimento reduzido. Incluem seis movimentos em duas rotinas novas. São ilustrações de movimentos leves com instruções textuais, sem avaliação individual ou homologação de um profissional externo. O roteiro editável é scripts/render-exercise-demos.py, que usa Pillow e FFmpeg somente para regenerar os arquivos. O app carrega o vídeo da sessão aberta e o service worker não baixa a biblioteca durante a instalação. Os planos inéditos continuam em homologação.
