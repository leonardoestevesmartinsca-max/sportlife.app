# SportLife 1.0.0 · Build 002

## Conteúdo da entrega

O ZIP reúne o projeto em fonte/, uma compilação para conferência em pages-dist/ e este guia. A compilação de conferência foi gerada sem o endereço da API social. Gere o pacote de publicação após definir esse endereço.

O gravador guarda a sessão por conta em lotes locais e sinaliza lacunas na localização. O navegador pode suspender a coleta de GPS e o áudio ao bloquear a tela. A validação contínua em Android e iOS exige testes físicos. Para coleta garantida enquanto a plataforma permite execução em segundo plano, é necessária integração nativa.

Os pódios usam trechos de corrida de 5 km e 10 km. O pessoal considera o histórico do próprio atleta. Os coletivos usam o mês corrente em São Paulo e filtram por perfil público, bloqueios e região escolhida. Estas distâncias e o período coletivo são critérios adotados para teste. O ranking interno do clube mantém seu critério próprio.

## Homologação e publicação

1. Preserve a publicação anterior, as regras e os índices vigentes. Use um projeto Firebase de homologação e contas de teste antes da troca.
2. Dentro de fonte/, utilize Node 24 e execute npm ci. Confira a configuração pública do Firebase do cliente para o ambiente desejado.
3. Avalie firestore.rules e firestore.indexes.json em homologação. Para instalar ambos com a CLI autenticada, execute firebase deploy --only firestore:rules,firestore:indexes --project ID_DO_PROJETO. Aguarde os índices ficarem disponíveis.
4. Com identidade de serviço autorizada via Application Default Credentials, configure FIREBASE_PROJECT_ID e execute node scripts/seed-build002.mjs. O script substitui os documentos de referência de municípios, alimentação e treinos. Faça cópia desses documentos se já houver personalizações. O catálogo Premium consulta concessões confiáveis em sportlife_entitlements/{uid}, com active verdadeiro e expiresAt do tipo timestamp. Concilie as assinaturas ativas com a fonte de cobrança antes da publicação.
5. Hospede backend/pages-api.mjs em serviço Node com HTTPS e credenciais de serviço no servidor. Defina FIREBASE_PROJECT_ID, PORT e APP_ORIGIN. Para a publicação atual, a origem permitida é https://leonardoestevesmartinsca-max.github.io (sem o caminho). Inicie com node backend/pages-api.mjs. O GitHub Pages hospeda somente o frontend.
6. No shell de compilação, exporte VITE_SPORTLIFE_SOCIAL_ORIGIN com a origem HTTPS real da API. Execute npm run build:pages. Publique o conteúdo da nova pages-dist/ na raiz de publicação do GitHub Pages, incluindo .nojekyll. Use o domínio autorizado no Firebase Authentication.
7. Verifique com duas contas sintéticas a privacidade do feed, busca, clubes, pódios e os dois estados de assinatura. Valide em aparelhos físicos o bloqueio de tela, troca de aplicativo, modo avião, interrupção, troca de conta e sincronização de uma única atividade após reconexão. Confirme que a PWA instalada recebeu a nova versão.

## Evidências e retorno

Passaram a compilação para Pages com verificação TypeScript, 124 testes unitários e de componentes, seis testes de integração e um cenário adicional com Auth e Firestore emulados. O bundler emitiu aviso de tamanho de chunk. Os testes locais não medem custo nem latência dos pódios com volume de produção.

Para retorno, restaure o artefato anterior de Pages, sua versão da API e as regras correspondentes após verificar compatibilidade com gravações já realizadas. Preserve documentos de usuários e filas pendentes. Restaure documentos de referência personalizados a partir da cópia feita antes da atualização.
