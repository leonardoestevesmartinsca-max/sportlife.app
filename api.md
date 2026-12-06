# API de desenvolvimento

Prefixo `/api`. Operações de escrita recebem JSON. A sessão usa cookie HTTP-only. As rotas privadas derivam o titular da sessão. Erros usam `code`, `message` e `request_id`. A API retorna 401 para sessão ausente, 403 para acesso bloqueado e 404 para recursos indisponíveis. Recursos privados não são armazenados em cache HTTP.

| Método e caminho | Entrada ou retorno |
|---|---|
| GET /health | Estado da conexão com o banco |
| GET /auth/options | Disponibilidade das integrações de e-mail e Google |
| POST /auth/register | `email`, `password` de 15 a 128 caracteres, `name`, `sex`, `height_cm`, `weight_kg`, `discovery_source` e `discovery_other` quando a origem for `outro`. Resposta 202 para solicitação válida. |
| POST /auth/verify-email | `token` do link e `password` escolhida no cadastro. Ativa a conta. |
| POST /auth/login | `email`, `password`; cookie e `onboarded` |
| POST /auth/logout | `{}`, revoga a sessão atual |
| POST /auth/reset | `email`. Resposta 202 genérica e envio para contas elegíveis. |
| POST /auth/password-change | `{}` com sessão válida de uma conta com senha. Envia o link ao e-mail registrado. |
| POST /auth/reset/confirm | `token` do link e a nova `password`. Consome o token e encerra as sessões existentes. |
| GET /auth/google | Redireciona o navegador ao Google quando configurado. |
| GET /auth/google/callback | Valida a resposta do Google e abre a sessão da conta correspondente. |
| GET /profile | Dados privados do titular, progresso do cadastro e indicador `password_login`. |
| GET /sessions | Até 50 sessões ativas do titular com ID público de sessão, datas e indicador da sessão atual |
| DELETE /sessions/:id | Revoga a sessão indicada se pertencer ao titular. Limpa o cookie se a sessão atual for revogada. |
| PATCH /profile | `name`, `zone` IANA e `private` opcional. A etapa inicial exige sexo, altura, peso e origem. Edições posteriores podem preservar os campos existentes. |
| GET /workouts | `sport` e `cursor` opcionais; 30 resultados por página |
| POST /workouts | Envio idempotente por UUID, confirma a atividade e seus pontos em transação |
| GET /workouts/:id | Detalhe do titular com pontos ordenados |
| DELETE /workouts/:id | Exclusão do titular com remoção em cascata dos pontos |
| POST /wellness/water | `id` UUID, `ml` inteiro positivo, `day` (AAAA-MM-DD) |
| GET /wellness/water | `day` opcional. Sem parâmetro usa fuso do perfil |
| POST /wellness/water/:id/reverse | `{}`; reversão idempotente de um lançamento do titular |
| POST /consents | `purpose` igual a health_terms ou health_processing, `version` dev-v1, `action` accepted ou revoked |
| GET /wellness/checkins | `before` opcional; lista paginada para titular com autorização ativa |
| POST /wellness/checkins | `day`, `sleepStart`, `sleepEnd` ISO 8601, `mood` 1–5, `pain` 0–10, `region` e `side` quando houver dor, `persistent` |
| /admin e /premium | Acesso bloqueado neste ambiente |

Treino: `id` UUID, `title`, `sport`, `date` com fuso, `seconds` inteiros, `distance` em metros, `source` gps/manual e `points`. Cada ponto tem `ts` em milissegundos unix, `lat`, `lon`, `accuracy` em metros, `alt` opcional com `null`, `segment` e segundos ativos `active`. O servidor recalcula a distância do GPS, guarda as parciais e separa treinos manuais ou sinalizados. A autenticação do dispositivo e a validação física dos limiares ficam para homologação.

A API de consentimento só aceita eventos com `ALLOW_DEMO_HEALTH=true`. O aceite do termo de saúde e a autorização de processamento são eventos diferentes. Revogar a autorização de processamento bloqueia novos check-ins e remove os registros anteriores de desenvolvimento.
