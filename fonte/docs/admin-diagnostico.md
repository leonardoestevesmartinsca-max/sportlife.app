# Diagnóstico do SportLife Admin

| Camada | Estado encontrado | Impacto para o Admin |
|---|---|---|
| Frontend | React 18, Vite 5 e TypeScript. Web responsiva e PWA. A área de demonstração persiste no navegador. | Entrada web independente para o Admin. As ações no servidor afetam contas autenticadas, não os dados sintéticos locais. |
| API | Node 24, Express 4, REST em `backend/server.mjs`. Publicação atual com HTML e ativos estáticos. | Serviço administrativo separado no mesmo repositório e mesma instância PostgreSQL. Host e TLS próprios ficam na implantação. |
| Banco | PostgreSQL 16, `001_core.sql`, RLS para leitura/escrita do titular. | Migração aditiva. Usar papel SQL administrativo explícito. Nenhuma concessão para nascimentos, check-ins de saúde ou pontos GPS. |
| Identidade | E-mail e scrypt no banco, sessão opaca em cookie HTTP-only. O login da publicação ChatGPT concede acesso ao Site. | Reutilizar a conta de identidade e exigir provisionamento de principal administrativo, MFA e sessão própria com audiência diferente. |
| Integrações | Pagamento, Google, reset por e-mail, push, storage e observabilidade de produção dependem de configuração. | Cadastro comercial parametrizável, moderação textual manual e controles de configuração podem rodar com PostgreSQL de teste. Os provedores e a homologação ficam pendentes. |

**Caminho C (híbrido).** Reutilizar identidade, contas, perfis e atividades do backend. Separar interface, API, sessões, RBAC e auditoria. Compartilhar as regras de estado de conta e configuração. A migração altera o login do app apenas para negar acesso a contas com suspensão vigente ou bloqueio. Contas existentes recebem estado ativo.

## Inventário inicial

- `sportlife.accounts` → perfil, nascimento, sessões, consentimentos, hidratação e treinos.
- `sportlife.workouts` → pontos GPS e parciais. O Admin recebe apenas a projeção permitida.
- API do app em `/api`: saúde, registro/login/logout, perfil, treinos, hidratação, consentimento e check-in.
- Autenticação do app: credenciais verificadas por scrypt → cookie de sessão de app. Autenticação do Admin: mesmas credenciais → desafio de curta duração → TOTP → autorização por papel e sessão de Admin.
- Riscos de integração: sessão revogada entre duas requisições, concorrência em mudanças de status e exposição de dados de saúde. Mitigações: bloqueio transacional por conta, revogação na mesma transação, controle de versão e projeções/grants explícitos.

## Fluxos de referência da interface

- Entrar → verificar TOTP → visão geral → opção de sair na barra superior.
- Usuários → buscar → selecionar perfil → conferir estado → informar motivo e prazo → confirmar → auditoria.
- Ação crítica → informar TOTP recente → revisar motivo e alteração → confirmar.
- Moderação → selecionar denúncia → conferir conteúdo e estado → aprovar, ocultar ou remover logicamente → acompanhar decisão.
- Planos → comparar versão vigente e alterações → confirmar motivo e autenticação reforçada → registrar versão nova.
- Flags → editar configuração e percentual → autenticação reforçada → alteração versionada → conferir efeito na conta do app.
