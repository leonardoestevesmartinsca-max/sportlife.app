# Segurança pré-lançamento do SportLife

## Escopo e diagnóstico

A revisão de 28/11/2026 partiu da branch local `security/project-aegis` e preservou as alterações preexistentes. A superfície revisada inclui PWA, versão portátil, Admin, APIs Express, PostgreSQL, migrações, service worker, autenticação, dependências e configuração de deploy. O repositório ainda não contém as variantes Android e iOS. [Arquitetura](SECURITY_ARCHITECTURE.md) · [QA para as lojas](../qa-submissao-mobile.md)

| Fronteira | Dados e controles revisados |
| --- | --- |
| PWA e navegador | Perfil local da demonstração, fotos locais e checkpoints de treinos. Rotas privadas excluídas do cache de navegação. Permissões de localização e notificações sob controle do navegador. |
| API do atleta | Cadastro, dados pessoais, sessões, GPS, saúde, agenda, comunidade e acesso aos catálogos. Cookies HttpOnly e SameSite, limites por endpoint, validação Zod, origem explícita em produção e autorização no servidor. |
| API administrativa | Identidade separada, senha, TOTP, acesso opaco de curta duração, rotação de refresh, revogação, permissões por função e auditoria. Operações críticas usam confirmação MFA adicional. |
| PostgreSQL | Identidades e papéis separados, RLS para dados do atleta, projeções para o Admin, consultas parametrizadas e fragmentos de SQL dinâmico restritos a estruturas fixas. Senhas usam scrypt versionado com salt individual. |
| Integrações | OAuth Google com PKCE, nonce e validação JOSE de algoritmo e claims; envio por Resend; Web Push com VAPID; tiles de mapa com chave pública de navegador. Chaves privadas e senhas de runtime são variáveis externas. |

### Prioridades

| Gravidade | Evidência | Resultado |
| --- | --- | --- |
| Alta | A conta tinha revogação de sessões e exclusão de registros de saúde. Faltava um fluxo que removesse a identidade e seus dados associados. | Implementado com uma migração aditiva, confirmação por e-mail e transação restrita. A habilitação pública depende do deploy e da homologação do remetente. |
| Alta | TLS de borda, backups cifrados, retenção operacional, reexclusão em restaurações e atendimento de contas suspensas dependem da implantação. | Pendentes. A operação precisa comprovar esses controles antes da publicação. |
| Média | Sem configuração de confiança em proxies, o limitador por IP usa o endereço do proxy como origem de todos os clientes. | Implementada lista explícita de IPs ou CIDRs para cada serviço. A API preserva a confiança desativada por padrão. |
| Média | Rate limiting em memória vale por processo. Checkpoints GPS locais podem permanecer em outros aparelhos. | Coordenar limites em implantações com réplicas. Validar política de armazenamento local nas futuras variantes móveis. |
| Média | Provedores e gateway podem manter URLs OAuth, mensagens ou identificadores fora do processo do app. | Aprovar retenção e revisar logs, especialmente query string do callback Google, cookies, respostas e conteúdo de e-mails. |
| Baixa | A checagem de segredos não cobria dois formatos dos provedores de identidade e e-mail. | Adicionadas assinaturas focadas de segredo OAuth Google e chave de envio Resend. |

A checagem por assinaturas percorreu a árvore atual e o histórico Git local disponível, com saída restrita a nomes de arquivos e tipos de ocorrência. Nenhum segredo privado foi identificado pelas assinaturas consultadas. A configuração local do mapa usa uma credencial pública de navegador e está em arquivo ignorado. Restrinja essa credencial às origens autorizadas e acompanhe o consumo. Cópias externas, logs do gateway e provedores aguardam verificação.

## Controles implementados

1. A página `/delete-account` orienta a pessoa a entrar e oferece o fluxo também a partir de Minha conta. O código aleatório expira em 15 minutos, fica no banco apenas como digest e precisa da sessão que o solicitou. Um novo pedido substitui o anterior. A confirmação vai no corpo JSON e passa pelos limites de tentativas e pela checagem de origem existentes.
2. A função SQL valida sessão, validade e prova, remove as relações dependentes e exclui a conta em uma transação. O acesso executável pertence ao papel de autenticação. Os dados do outro titular, a identidade administrativa separada e a trilha administrativa são preservados. O código é removido junto da sessão, inclusive quando o usuário faz logout. [Migração](../../backend/migrations/013_account_deletion.sql)
3. A API encerra todas as sessões do atleta ao concluir. A interface limpa o checkpoint vinculado à conta confirmada no navegador atual. A configuração de expiração dos backups, a reexclusão após restauração e a retenção de terceiros estão em avaliação. [Proteção de dados](DATA_PROTECTION.md)
4. Os dois serviços aceitam somente a lista explícita de proxies configurada pelo operador. Configurações globais, contagens de saltos e prefixo zero são rejeitados. Cada ambiente precisa restringir acesso direto ao runtime e normalizar cabeçalhos encaminhados na borda. [Checklist de deploy](DEPLOYMENT_CHECKLIST.md)

### Arquivos

- [Rotas de identidade](../../backend/athlete-auth.mjs), [e-mail transacional](../../backend/auth-providers.mjs) e migração 013.
- [Tela de exclusão](../../src/account-deletion.tsx), [Minha conta](../../src/account.tsx), [rotas web](../../src/main.tsx), [checkpoint](../../src/workout.tsx) e [build estático](../../scripts/build-static.mjs).
- [Configuração HTTP](../../backend/http-security.mjs), [serviço do atleta](../../backend/server.mjs), [serviço Admin](../../backend/admin/server.mjs) e [variáveis de exemplo](../../.env.example).
- [Verificação de fonte](../../scripts/security/source-check.mjs), [testes de identidade](../../tests/athlete-auth.integration.mjs), [segurança HTTP](../../tests/security.test.mjs) e [interface](../../tests/mobile-routes.test.tsx).
- [Guia de autenticação](../autenticacao.md), proteção de dados e checklist de deploy.

## Validação

| Método | Evidência |
| --- | --- |
| `npm test` | 111 testes aprovados em 13 arquivos. Inclui configuração de proxies, interface de exclusão, código enviado no corpo e limpeza local seletiva. |
| `npm run test:integration` | 11 testes aprovados em PostgreSQL 16 descartável com as migrações 001 a 013 e contas sintéticas. Exercita código vencido, outra sessão, outra conta, uso único, revogação, exclusão seletiva e isolamento de privilégios. A suíte restante inclui MFA, RLS, validações, autenticação e limites de tentativas. |
| `npm run build` e `npm run admin:build` | Builds web isolados para a PWA, portátil e Admin. |
| `tsc --noEmit --noUnusedLocals --noUnusedParameters` | Tipagem e código não utilizado. O projeto não tem script de lint separado. |
| `npm run security:check` e `npm run security:sbom` | Checagem de segredos, lockfile, sintaxe, análise estática focada, advisories npm e SBOM. |
| Chromium com API local | Página pública e fluxo completo após login testados em 320 e 1440 px. O código foi capturado em uma caixa de teste. O navegador confirmou o fim da sessão e a remoção do checkpoint sem rolagem horizontal. |

## Condições antes da publicação

- Aplicar a migração 013 primeiro em homologação. Habilitar entrega de e-mail com `AUTH_EMAIL_FROM` e `RESEND_API_KEY`, publicar a página de exclusão no domínio oficial e verificar o fluxo usando o provedor real. Para reverter código, faça rollback do app com a migração aditiva preservada. Em caso de restauração, revalide as exclusões antes de receber tráfego.
- Configurar `APP_ORIGIN` e `ADMIN_ORIGIN` HTTPS separados, `DATABASE_URL`, `ADMIN_DATABASE_URL`, `ADMIN_TOTP_KEY` e `ADMIN_GATEWAY_TOKEN` com gestões de acesso e rotação. Se houver proxies, validar `APP_TRUSTED_PROXIES` e `ADMIN_TRUSTED_PROXIES`. Validar Google e Push com `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `PUSH_DATABASE_URL` e as variáveis VAPID quando habilitados.
- Publicar a política de privacidade e confirmar retenção, criptografia, restauração, evidência de reexclusão, monitoramento, atendimento aos titulares e declarações das lojas.
- Homologar a origem de produção, distribuição nativa, exclusão pelo app e pela página oficial, permissões dos SDKs, Keychain ou Keystore conforme a arquitetura final, TLS e logs do gateway. Ativar limites compartilhados na borda quando houver múltiplas instâncias.

Os testes usaram ambientes locais autorizados. Entrega real de e-mail, Google, push, infraestrutura, dispositivos nativos e políticas operacionais seguem como verificações de homologação.
