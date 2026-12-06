# SportLife com Cloud Firestore

O backend Express usa o SDK oficial `@google-cloud/firestore`. A API salva as contas, sessões, perfis, treinos, pontos de GPS, Agenda, hidratação, registros de saúde, comunidade, benefícios, lembretes e dados administrativos em documentos do Firestore. O frontend usa as mesmas rotas e a sessão HTTP do SportLife.

## Emulador local

1. Instale as dependências com `npm ci` e use Node.js 24 e Java 21.
2. Copie `.env.example` para `.env`. Configure `FIREBASE_PROJECT_ID=demo-sportlife`, `FIRESTORE_EMULATOR_HOST=127.0.0.1:8180` e `APP_ORIGIN=http://localhost:8788`. Para testar registro e recuperação de conta com e-mail real de desenvolvimento, configure as integrações do guia de autenticação.
3. Inicie o emulador com `npx firebase-tools@15.38.1 emulators:start --only firestore --project demo-sportlife`.
4. Em outro terminal, execute `npm run build` e `npm run api`. O painel inicia com `npm run admin:build` e `npm run admin:serve`, depois de configurar origem e chaves administrativas. Crie o primeiro administrador com o procedimento de convite.
5. Rode `FIRESTORE_EMULATOR_HOST=127.0.0.1:8180 npm run test:integration` em um emulador descartável.

## Projeto Firebase

- Crie o banco **Cloud Firestore em modo nativo** no Firebase. Defina `FIREBASE_PROJECT_ID=sportlife-app-5cb98` no servidor de produção. Para usar um banco nomeado, configure também `FIREBASE_DATABASE_ID`.
- Forneça credenciais **Application Default Credentials** a cada runtime do Express, painel e worker. Em hospedagem gerenciada, prefira a identidade vinculada ao serviço. Conceda somente operação de dados no projeto ou banco de destino, conforme o IAM. Preserve a origem HTTPS e as variáveis do provedor de e-mail e do Google. [Credenciais do servidor](https://cloud.google.com/docs/authentication/provide-credentials-adc) · [IAM do Firestore](https://firebase.google.com/docs/firestore/security/iam?hl=pt-br)
- Para o banco padrão, aplique as regras e os índices com `npx firebase-tools@15.38.1 deploy --only firestore:rules,firestore:indexes --project production`. Para um banco nomeado, indique o ID do banco na configuração de implantação da Firebase CLI. O navegador envia solicitações à API. Os caminhos internos do Firestore são inacessíveis por SDKs de cliente. Credenciais ADC ficam no runtime do servidor.
- Use o mesmo projeto e banco para API, painel e worker. O Express valida titularidade, sessão, consentimento e assinatura. O painel valida papéis, MFA e versão do registro. O SDK do servidor é autorizado por IAM. Cada processo que dispõe dessas credenciais deve ser operado como serviço confiável.
- O painel provisiona os valores iniciais de configuração ao iniciar. Os documentos usam prefixo `sportlife_`. Os trajetos são armazenados em blocos de até 500 pontos para suportar gravações longas. A Agenda usa identificadores por atleta e as notificações têm uma reserva por envio. A revogação do consentimento e a exclusão da conta bloqueiam o acesso imediatamente. A API remove os documentos associados em lotes de até 100, com controle persistente do progresso.

## Dados que já existem

A troca de runtime começa com os documentos que estiverem no Firestore escolhido. Faça um backup do PostgreSQL e planeje uma importação em homologação antes de apontar tráfego para o novo banco. Preserve UUIDs e vínculos entre contas, perfis, treinos e agenda. Preserve também consentimentos e históricos de saúde conforme a autorização de tratamento. Sessões e convites devem ser emitidos novamente na transição de produção.

As migrações SQL, o Compose anterior e os testes antigos com SQL são referências da estrutura de origem. A execução atual da API, painel e worker usa o SDK do Firestore. Os testes correntes de integração usam o emulador.
