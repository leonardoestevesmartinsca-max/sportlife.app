# SportLife · QA para Google Play e App Store

Revisão posterior de segurança. A exclusão de conta já tem implementação e testes locais. A página oficial e o provedor de e-mail ainda precisam de homologação. [Segurança pré-lançamento](security/PRE_RELEASE_HARDENING.md)

**Veredito em 28/11/2026 — não apto para submissão.** A versão web passou nas verificações descritas abaixo. O repositório ainda precisa de projetos e artefatos de release para Android e iOS, homologação dos serviços de produção, exclusão da conta e documentação pública de privacidade.

## Arquitetura e escopo

A referência foi o código local da branch `security/project-aegis` com as alterações anteriores preservadas. O app do atleta é uma PWA em React, TypeScript e Vite, com React Router e service worker. O Admin tem entrada web separada. Express e PostgreSQL atendem as contas autenticadas. A demonstração e o HTML portátil têm armazenamento local. As integrações incluem MapLibre com fontes de satélite e ruas, OAuth do Google, envio de e-mail e Web Push com VAPID.

O manifesto web declara nome, escopo, modo standalone e ícones de 192 e 512 px, incluindo a versão maskable. O projeto web também referencia o ícone de 180 px para iOS. A versão `0.1.0` do pacote npm pertence à base web. A inspeção do repositório e da ferramenta de build confirmou a ausência de Gradle, manifesto Android, projeto Xcode, identificadores nativos, permissões nativas, números de build e configuração de assinatura.

## Inventário funcional e critérios de aceite

| Área | Fluxo, entradas e saídas | Estados, dependências e evidência |
| --- | --- | --- |
| Instalação, navegação e modo offline | Abrir a PWA, navegar pelo menu ou por URL, recarregar uma rota e voltar. O manifesto, o shell e os ativos são servidos pela hospedagem. | O Chromium confirmou os critérios de instalação, o cache offline e a retomada após reconexão. A Agenda mostrou sessão persistida após recarga. Instalação pelo sistema móvel e links nativos aguardam artefatos e aparelhos. |
| Identidade e sessões | Informar cadastro, confirmar e-mail, entrar com senha ou Google, editar perfil inicial, recuperar senha, revogar sessões e sair. | Formulários, opções indisponíveis, validações e estados de envio cobertos em DOM simulado e API. Tokens de e-mail e fluxo OAuth usam serviços de teste. A entrega de e-mails e o Google de produção aguardam homologação. |
| Perfil, foto e preferências | Salvar nome, fuso, peso e preferências. Adicionar ou trocar foto. | Perfil de conta persiste no PostgreSQL. A foto atual e as preferências da demonstração ficam no navegador. Testes cobrem troca de foto, persistência local e peso ausente ou inválido. Sincronização da foto entre dispositivos está ausente. |
| Gravação e recuperação de treino | Selecionar modalidade, optar por GPS ou registro sem trajeto, pausar, retomar, revisar, salvar ou descartar. A API recebe título, duração, modalidade, distância e pontos. | Permissões, recusa, retomada e cálculo com peso do perfil cobertos pela suíte. Chromium exerceu a navegação com geolocalização sintética e treino sem trajeto. PostgreSQL confirmou o salvamento e a recuperação de 20 mil pontos e o reenvio idempotente. |
| Histórico, métricas e conquistas | Filtrar histórico por período e modalidade. Abrir treino e consultar distância, tempo, pace, elevação, metas, recordes e medalhas. | Testes de domínio verificam trechos GPS, pausas, unidades, estimativa de calorias, recordes, dias locais e cálculos em limites. O navegador renderizou as rotas. O servidor delimita histórico e trajetos ao titular da conta. |
| Agenda e lembretes | Agendar, editar, concluir, vincular treino e cancelar uma sessão. Abrir pelo calendário ou pelo link de lembrete. | O navegador confirmou navegação mensal, gravação, edição e cancelamento. PostgreSQL confirmou isolamento, fuso, reprogramação e idempotência. O worker e o envelope Web Push foram exercitados com transporte de teste. Entrega real em segundo plano e abertura de notificação em aparelhos aguardam teste. |
| Hidratação e Saúde | Registrar volume, desfazer, autorizar ou revogar processamento, registrar sono, humor e dor, consultar ou exportar registros. | Fechamento de consentimento, escopo do titular, exportação e exclusão de registros de Saúde cobertos em API. Estados de carregamento, acesso Premium e cartões revisados no navegador. O aceite autenticado ainda depende de `ALLOW_DEMO_HEALTH`. |
| Nutrição e planos de treino | Carregar catálogos Premium, ajustar quantidades, montar refeições, lista de compras e adicionar sessões à Agenda. | Nutrientes e acesso ao catálogo têm testes. Rotas gratuitas, Premium e falha de serviço têm estados distintos. Planos e listas guardados na demonstração seguem locais. Os testes não equivalem a homologação de todos os catálogos com conta real. |
| Comunidade, clubes e desafios | Publicar, interagir, denunciar, participar de clubes e acompanhar desafio. | Na conta há publicação textual, denúncia de conteúdo e moderação no Admin. A demonstração tem curtidas, comentários, bloqueio local, clubes e desafio com dados de exemplo. Bloqueio de usuários autenticados, operação de moderação e um ranking de produção não foram verificados como disponíveis. |
| Premium | Comparar planos e obter acesso quando a API reconhece titular ou concessão. | Testes da API verificam permissões, catálogo e recursos gratuitos. A tela indica contratação em preparação. Compra, trial, renovação e restauração pelas lojas estão ausentes. |
| Painel administrativo | Entrar com identidade própria, MFA e permissões. Consultar e operar módulos de contas, moderação e auditoria. | Testes de integração verificam MFA, RBAC, operações e isolamento. A tela de entrada e as rotas públicas foram verificadas em navegador. A integração com o painel privado depende do ambiente autorizado e de origens separadas. |

## Achados e correções

| Prioridade | Evidência e impacto | Estado |
| --- | --- | --- |
| P0 | A entrega `dist/` contém PWA e HTML portátil. Sem Android App Bundle ou build iOS assinado, não há artefato para enviar. | Bloqueador externo ao build web. Definir e homologar o empacotamento móvel, registrar os identificadores e preparar assinatura. |
| P0 | A API permite remover treinos e dados de Saúde, mas a inspeção de rotas e do fluxo de Conta não encontrou exclusão da conta. Há vínculos com publicações, denúncias e concessões administrativas. | Bloqueador. Implementar exclusão autenticada e verificável, com retenção aprovada, revogação de sessões e limpeza dos dados associados. A Play também exige página web pública para iniciar o processo. |
| P1 | O gravador e o schema aceitam 20 mil pontos. Uma requisição sintética de aproximadamente 3,28 MB recebeu HTTP 413 antes da correção, pois o parser limitava a 3 MiB. | Corrigido. O limite agora é 4 MiB apenas em `POST /api/workouts`. Autorização, limite de pontos, esquema e validação de idempotência foram preservados. |
| P1 | A versão do cache era constante. Mesmo após ativar um worker novo, uma rota antiga ainda podia voltar do cache HTTP durante o uso offline. | Corrigido. O build deriva o identificador do cache do conteúdo. O worker revalida os arquivos no preparo, aguarda as abas existentes e usa o shell ativo quando a navegação sem cache HTTP falha. As APIs continuam fora do cache. |
| P1 | A versão estática tem atleta e registros de exemplo. Conta, Saúde, push, OAuth e e-mail dependem dos serviços e flags do ambiente, e não há política pública de privacidade com controlador, contato e retenção confirmados. | Bloqueador de homologação. Configurar origem HTTPS, banco com papéis dedicados, serviços reais e política pública. Validar que os fluxos de exemplo e de produção estão identificados corretamente. |
| P1 | A comunidade autenticada aceita texto e denúncia de publicação. O bloqueio da demonstração opera só no dispositivo. | Pendente para disponibilizar conteúdo social público nas lojas. Validar regras de conteúdo, bloqueio e denúncia de usuários, filtragem, canal de contato e operação de moderação. |
| P2 | A tela de gravação consultava a localização na abertura, mesmo antes da escolha pelo usuário. | Corrigido. A PWA reaproveita uma autorização concedida, oferece controle rotulado para centralizar o mapa e solicita GPS por ação explícita quando necessário. A gravação sem trajeto continua disponível quando o acesso é negado. |
| P2 | Trajetos em andamento usam armazenamento local, e o navegador pode interromper o GPS em segundo plano ou limitar o armazenamento. | Pendente de teste físico. Medir uso prolongado e confirmar a política de retenção do checkpoint autenticado, especialmente em dispositivo compartilhado. |
| P3 | O mapa permanece sob demanda. O build alerta sobre o tamanho do módulo MapLibre e do worker. | Pendente de medição física. Listas de histórico e o feed autenticado já têm limites. O checkpoint GPS serializa os pontos acumulados a cada atualização relevante e pode pesar em sessões longas. |

## Segurança, privacidade e permissões

- As rotas de conta usam cookies de sessão `HttpOnly` e `SameSite` estrito, com modo seguro obrigatório em produção. Operações autenticadas usam papéis e escopo do titular no PostgreSQL. As rotas privadas enviam `Cache-Control: no-store`. A suíte verifica isolamento entre titulares, permissões de Admin, controle de origem e revogação.
- O backend aplica limites por rota, validações com Zod e consultas parametrizadas. A exigência de HTTPS para a origem e a verificação de identidade TLS para bancos remotos foram revisadas no código. O proxy HTTPS e o banco de produção aguardam homologação, incluindo o limite de corpo compatível com a gravação.
- A análise de fonte e a auditoria npm passaram. Os eventos operacionais de segurança preservam identificadores de solicitação sem registrar credenciais no caminho revisado. Retenção, alertas e acesso a logs de produção precisam de verificação operacional.
- O inventário para privacidade inclui nome, e-mail e dados do cadastro, dados de perfil, GPS preciso, treinos, hidratação, sono, humor, dor, publicações, identificadores de sessão e de push. Inclua também os dados enviados aos fornecedores de mapas, identidade, e-mail e push conforme a implantação efetiva.
- A PWA usa localização para centralizar o mapa e gravar percursos em primeiro plano, notificações apenas ao ativar lembretes e seletor de arquivos para foto. O cabeçalho de permissões restringe câmera e microfone na entrega atual. A configuração final de permissões do binário depende dos projetos móveis.
- Exportar registros de Saúde e limpar a demonstração são operações distintas da exclusão de conta. Para essa última, defina retenção de auditoria e vínculos com publicações, relatórios e concessões antes de alterar o banco de produção.

## Validação executada

Ambientes de teste em Linux x64, Node.js 24.22.3, Chromium Headless 156.0.8078.79, Happy DOM e PostgreSQL 16 descartável. Os testes usaram dados sintéticos e servidores locais. As credenciais de release e os provedores de produção permaneceram fora dos testes.

| Comando ou método | Resultado |
| --- | --- |
| `npm test` | 106 aprovados antes e 108 aprovados após os ajustes, em 13 arquivos. |
| `npm run test:integration` | 10 aprovados antes e 10 depois, sem casos ignorados. A reprodução dirigida no código anterior falhou com HTTP 413. |
| `npm run build` e `npm run admin:build` | PWA, HTML portátil e painel web compilados. |
| `tsc --noEmit --noUnusedLocals --noUnusedParameters` e `npm run security:check` | Tipagem e análises existentes aprovadas. A auditoria npm reportou zero vulnerabilidades para o lockfile consultado. |
| Chromium via DevTools | 32 rotas antes e depois em 320×740, 390×844, 768×1024, 844×390 e 1440×900. Sem nova rolagem horizontal, erro de renderização ou alteração do tema. A Agenda passou no fluxo de criação, retorno com foco, edição e cancelamento. |
| PWA e atualização | Manifesto avaliado pelo Chromium. Navegação offline, persistência de preferências, exclusão da API do cache e reconexão aprovadas. A troca entre dois builds preservou a aba aberta e a versão nova reabriu a mesma rota offline. |
| Acessibilidade | Rótulo do controle de localização, foco após Escape na Agenda, semântica e comportamento do teclado virtual simulado cobertos. O contraste calculado para três combinações de tokens foi 19,80:1 no fundo, 15,45:1 no botão principal e 11,08:1 em ícone sobre cartão escuro. VoiceOver, TalkBack, teclado nativo e os demais pares de contraste aguardam auditoria assistiva. |
| `git diff --check` | Aprovado. As mudanças foram comparadas ao estado inicial local, incluindo arquivos preexistentes ainda fora do índice. |

O JavaScript inicial ficou em aproximadamente 123,94 kB gzip, contra 123,82 kB antes. O módulo de mapa manteve cerca de 296,71 kB gzip e segue carregado sob demanda. Uma abertura da PWA em loopback no Chromium registrou 64 ms até o primeiro conteúdo visível e 114 ms até concluir o evento DOMContentLoaded. Essa amostra local não mede o desempenho em redes comerciais. CPU, memória, bateria, registro em segundo plano e abertura em aparelhos reais aguardam teste.

### Arquivos alterados

- [API de treinos](../backend/server.mjs) e [regressão de trajeto longo](../tests/api.integration.mjs).
- [Service worker](../public/sw.js), [metadados da PWA](../public/manifest.webmanifest), [build estático](../scripts/build-static.mjs) e [regressão de cache](../tests/security.test.mjs).
- [Gravador](../src/workout.tsx) e [testes de GPS e permissões](../tests/workout-gps.test.tsx).

## Checklist Google Play

Requisitos oficiais consultados em **28/11/2026**.

- [ ] Definir o identificador Android e a versão. Gerar um **AAB assinado** para a faixa aplicável com **Android 16, API 36 ou superior**. Verificar Play App Signing e compatibilidade com páginas de 16 KB quando houver código nativo no pacote. [API de destino](https://support.google.com/googleplay/android-developer/answer/11926878) · [Android App Bundle](https://developer.android.com/guide/app-bundle) · [Páginas de 16 KB](https://developer.android.com/guide/practices/page-sizes)
- [ ] Publicar política de privacidade e um link web funcional para exclusão de conta. Oferecer o fluxo também dentro do app. Preencher Data safety e a declaração de apps de saúde com os dados da implantação. [Exclusão](https://support.google.com/googleplay/android-developer/answer/13327111) · [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469) · [Declaração de Saúde](https://support.google.com/googleplay/android-developer/answer/14738291)
- [ ] Homologar login, permissões, GPS, push, plano gratuito e moderação. Se houver venda de acesso digital na variante, validar cobrança e estados de assinatura com a política aplicável. [Políticas do desenvolvedor](https://support.google.com/googleplay/android-developer/answer/18265346) · [Pagamentos](https://support.google.com/googleplay/android-developer/answer/9858738)
- [ ] Preparar ficha PT-BR, classificação, imagens da versão real e instruções de acesso para revisão. Validar em faixas de teste com aparelhos Android. Se o tipo de conta exigir, realizar teste fechado com pelo menos 12 testadores inscritos continuamente por 14 dias. [Contas pessoais novas](https://support.google.com/googleplay/android-developer/answer/14151465)

## Checklist Apple App Store

Requisitos oficiais consultados em **28/11/2026**.

- [ ] Definir Bundle ID, versão, número de build, assinatura e perfis. Gerar build com **Xcode 26 ou superior**, SDK **iOS 26 ou superior** e deployment target **iOS 13 ou superior**, conferindo requisitos vigentes no envio. Homologar a versão em TestFlight e demonstrar a utilidade do app de acordo com o critério de funcionalidade mínima. [Requisitos de SDK](https://developer.apple.com/news/upcoming-requirements/) · [Diretrizes de revisão](https://developer.apple.com/app-store/review/guidelines/)
- [ ] Permitir iniciar a exclusão da conta dentro do app. Publicar política e preencher App Privacy considerando localização, saúde, terceiros e a retenção efetiva. Conferir textos de finalidade, manifestos de privacidade dos SDKs e permissões nativas. [Exclusão](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion) · [App Privacy](https://developer.apple.com/app-store/app-privacy-details/)
- [ ] Se manter o Google como login principal, oferecer uma opção equivalente conforme a regra 4.8, como Sign in with Apple, observadas as exceções. Homologar também GPS, notificações e links de autenticação em aparelhos iOS. [Regra 4.8](https://developer.apple.com/app-store/review/guidelines/#login-services)
- [ ] Homologar filtragem, denúncia, bloqueio e contato para conteúdo da comunidade. Se vender assinatura digital nessa variante, validar compras, restauração e regras aplicáveis. Preparar classificação etária, capturas reais e conta de revisão. [Diretrizes](https://developer.apple.com/app-store/review/guidelines/) · [Informações para revisão](https://developer.apple.com/help/app-review/before-submitting-for-review/complete-review/)
