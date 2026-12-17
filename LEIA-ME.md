# SportLife 1.0.0 • Validação do build 001

Entrega para homologação da PWA GitHub Pages com Firebase. Nenhuma alteração publicada. Os testes usaram identidades fictícias. A aprovação de precisão em campo continua pendente.

## Como publicar com segurança

1. Confira qual branch e pasta estão configuradas em Settings → Pages. Guarde o commit atual e uma cópia das regras efetivamente publicadas em Firestore Database → Regras. Se o site mudou desde a base desta entrega, compare as mudanças antes de prosseguir.
2. Extraia o pacote de suporte. Compare firestore.rules com as regras ativas do projeto sportlife-app-5cb98. A cópia firestore-anterior.rules é a base local. Mantenha também eventuais regras legítimas adicionadas depois. Revise e teste em ambiente isolado. A nova versão usa sportlife_clubs, sportlife_feed e o índice privado shared. A implantação do site sozinha não ativa essas permissões.
3. Em homologação, aplique primeiro as regras revisadas no console do Firestore. Use contas de teste com e-mail verificado. Confira o domínio autorizado do Firebase Authentication. A compilação de deploy já contém a configuração web do projeto atual. Para usar outro projeto, troque src/firebase-web.json numa cópia do código e recompile com Node 24, npm ci e npm run build:pages. Use apenas a configuração pública web.
4. Depois dos testes e da aprovação, publique as regras revisadas no projeto correto. Descompacte o ZIP de deploy. Envie o conteúdo em um único commit à pasta publicada, inclusive .nojekyll, assets, index.html, 404.html, manifest.webmanifest, sw.js e os diretórios das rotas. Evite criar outra pasta sportlife.app. Preserve fontes, arquivos de domínio e outros dados do repositório. Não suba o ZIP fechado nem as evidências. Se usar GitHub Actions para compilar a partir do código, atualize as fontes e publique pages-dist como artefato do fluxo.
5. Aguarde a conclusão do Pages. Feche todas as janelas do app e reabra. Antes de limpar qualquer dado local, confirme a sincronização dos treinos. Confira a entrada, o histórico privado, a preferência, os clubes e o ranking com duas contas. Verifique o meta application-version no HTML e o novo sw.js.
6. Em caso de regressão, reverta o commit de publicação ou restaure o conteúdo do ZIP de rollback. A cópia corresponde ao build anterior disponível, não a um backup do Firestore. Aguarde a troca do service worker. Se necessário, restaure as regras ativas que guardou no passo 1, considerando que isso indisponibiliza os recursos novos. Preserve as coleções e os treinos. Não apague documentos para reverter a interface.

## Ambiente e evidências

Em 16/12/2026, Linux, Node 24.22.3, Chromium 156, Web SDK e Firestore Emulator 1.19.8. Simulação de GPS, relógio de treino acelerado e autenticação fictícia local no teste de fluxo. Somente o servidor de testes usa essa configuração. O build de entrega não usa emulador. A pasta evidencias traz capturas e resumos dos testes. As ruas foram bloqueadas deliberadamente no navegador de teste para verificar a continuidade do percurso.

| Código | Cenário e resultado |
|---|---|
| SL-01 | Na simulação inicial, a caminhada a 4 m/s mostrou 200 m em 400 m por imprecisão de ponto flutuante no limite de velocidade. O filtro também podia unir trechos durante sinal fraco. A imagem original de 0,1 km não permite saber a distância real daqueles dois treinos. Nenhum registro antigo foi recalculado. |
| SL-01 | Passou. Testes com 400 + 600 m contínuos e separados por pausa com deslocamento de 100 m, precisão ruim, duplicatas, horário fora de ordem e frações de metro. No navegador, 0,40 → 1,00 km ao vivo, resumo, um treino no histórico após recarga, 1,00 km no perfil. Ver 400m, gps, summary, history, reopened e profile. |
| SL-01 | Pendente. Fazer o mesmo percurso conhecido em Android e iOS, registrar modelo, sistema, navegador, distância real, medida, erro em metros (medida menos referência) e condições de sinal. Definir a tolerância com a equipe antes da aprovação. |
| SL-02 | Passou no navegador. Cadastro com Ciclismo, entrada pelo início e pelo gravador, Caminhada temporária, retorno a Ciclismo, edição para Yoga sem GPS. Alternância de duas identidades no mesmo navegador com Yoga e Pilates. Contas sem escolha usam Corrida sem preencher a preferência. |
| SL-03 | Passou. Finalização automática, movimento sem GPS sem traçado fictício, rota privada reaberta após recarga. Falha de armazenamento local induzida e recuperação do mesmo ID. O aplicativo precisa de espaço no dispositivo para preservar o ponto de recuperação. Sem rede, aguarde confirmação ou reabra Gravar na mesma conta para recuperar. |
| SL-04 | Passou. Histórico privado inacessível à outra conta, resumo de Yoga no clube sem publicação geral, falha offline antes do envio, repetição da publicação sem duplicar e retirada sem apagar o treino. A verificação de rede foi simulada, sem teste com operadora real. |
| SL-05 | Passou. As quatro combinações persistiram após recarga. Testes de chamada às APIs de fala e vibração a 1 km. A execução física depende de suporte do aparelho e permissões. |
| SL-06 | Passou. Início sem traço em 375 × 844 e 1280 × 844. Botão Iniciar treino abre a favorita. Ver home, wide e start. |
| SL-07 | Enquadramento, coordenadas, zoom, créditos e falha de camada verificados com testes de componente e navegador isolado. Linha visível durante a gravação e no histórico mesmo sem ruas. Conferir a sobreposição com ruas reais em campo. Sem integração de satélite aprovada. Consulte mapas-1.0.0.md. |
| SL-08 | Passou. Ordem 21, 13, 8 e atualização para 9 em teste de classificação. No emulador, pedidos pendentes não pontuam, aceite soma uma pessoa, saída subtrai uma, entradas concorrentes mantêm o total. Ver clubs e clubwide. |
| SL-09 | Passou. Acesso por clube, clube vazio, Yoga, exclusão de não membros, publicações anteriores ao vínculo atual, duplicatas e outro mês. O teste 4, 4, 2 retornou 1º, 1º, 3º com desempate alfabético de exibição. Ver leaders. |

## Verificações reproduzíveis

- npm test -- --maxWorkers=2 passou nos 121 testes de 14 arquivos.
- FIRESTORE_EMULATOR_HOST=127.0.0.1:18414 node --test tests/social.integration.mjs tests/firestore.integration.mjs passou nos 6 testes com emulador descartável iniciado com as regras incluídas.
- npm run build:pages passou na tipagem e na compilação. Vite sinalizou pacotes maiores que 500 kB, incluindo Firebase e MapLibre. Não há script de lint no projeto. Os scripts de análise estática focalizada, integridade do lockfile, assinaturas de segredos e sintaxe do backend passaram. A verificação de fontes usou um diretório Git temporário porque a cópia não contém o histórico Git.
- Chromium com o build estático sob /sportlife.app/ a 360 × 800 abriu Entrar com logo carregada pela raiz, workout/ e clubs/. Nenhum login de produção nem gravação no Firebase real.

## Decisões e limites

O ranking geral usa os membros confirmados dos clubes compartilhados. O interno usa mês de conclusão pelo horário de Brasília para todos os competidores. Só pontuam membros ativos com treinos publicados para aquele clube durante o vínculo atual. Não contam treinos privados ou publicados apenas na comunidade. A lista do feed mostra até 50 publicações recentes, o cálculo mensal consulta o período completo. Empates compartilham posição.

Clubes antigos armazenados na área pessoal continuam privados e separados. Esta atualização não os transforma em grupos públicos. As contas verificadas veem o diretório com identificadores técnicos do proprietário e da última mudança de membro. O ranking exibe pseudônimos de atleta. Ao publicar, o titular escolhe o destino e pode incluir uma representação do traçado. Mesmo sem coordenadas brutas, a forma pode ser reconhecível. Fotos, textos avulsos e eventos pessoais preexistentes não viram publicações compartilhadas de treinos.

As regras de protótipo limitam os dados pessoais ao titular, a participação aos membros e as publicações a resumos explícitos. Revise e valide as regras antes de distribuir o aplicativo amplamente. A existência do registro privado é exigida, mas o desempenho é declarado pelo cliente. O ranking não tem certificação antifraude. Avalie volume de leituras de clubes e atividades no plano gratuito antes de aumentar a escala. Nenhum serviço pago foi ativado.
