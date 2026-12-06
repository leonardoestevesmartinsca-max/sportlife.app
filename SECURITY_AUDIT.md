# Auditoria inicial do Project Aegis

Data 25/11/2026. Baseline Git `df5a664`, árvore limpa. Escopo restrito ao código-fonte, ao lockfile e à infraestrutura declarada. A demonstração no Sites, as contas reais, os serviços externos de mapa e as configurações operacionais de produção ficaram fora dos testes ativos.

| Área | Evidência inicial |
| --- | --- |
| Aplicação | PWA em React, TypeScript e Vite. Cópia HTML portátil. Navegador usa armazenamento local para a demonstração e para recuperação de gravações. |
| Identidade | Sessões opacas de atleta em cookie HttpOnly, SameSite Strict e digest SHA-256. O painel tem MFA TOTP, acesso curto, rotação e revogação de refresh, RBAC, e reautenticação em operações críticas. O atleta usa scrypt sem versionamento explícito. Recuperação por e-mail responde indisponível. |
| Dados | PostgreSQL 16 via Compose. As transações por titular assumem `sportlife_data` com RLS. O painel projeta colunas limitadas e assume `sportlife_admin_service`. Há consultas de autenticação e configuração executadas pela identidade base do pool. |
| APIs | Express para atleta e painel em origens separadas. Schemas Zod estritos, parâmetros SQL, limites e idempotência em rotas selecionadas. Limites de autenticação por endereço ficam na memória de cada processo. |
| Terceiros | MapLibre, tiles do GeoSampa, EOX, OSM e opções MapTiler e ArcGIS. As chaves Vite são credenciais públicas de navegador. Sem evidência de SDK nativo, uploads de mídia, webhooks, provedor de e-mail ou checkout real. |
| Infraestrutura | Publicação estática declarada para o Sites. Compose vinculado a loopback, sem configuração de runtime de produção verificada. Ausência de pipeline rastreado no baseline. |
| Proteção web | Painel tem CSP e cabeçalhos básicos. Atleta tem proteção de origem e cache de API, sem CSP de página, Permissions-Policy ou validação de configuração de produção equivalentes. |
| Observabilidade | Painel armazena auditoria de ações e correlação. Atleta retorna ID de requisição, com eventos de segurança limitados. IP e user-agent são persistidos no painel. |
| Segredos | Busca focalizada em arquivos rastreados por assinaturas de chaves privadas e tokens conhecidos sem ocorrências. Arquivos `.env` e `.env.local` não encontrados no histórico consultado. Credencial explícita de desenvolvimento presente no Compose e no exemplo. |

## Dependências e método

A saída de `npm audit --json` para o lockfile inicial apontou 10 entradas agregadas, incluindo dependências transitivas e meta-advisories. O assessoramento do registro reportou três entradas Critical, duas High e cinco Moderate. Os valores CVSS são os publicados no advisory quando disponíveis. Eles não equivalem a uma exposição demonstrada no SportLife.

| Pacote | Gravidade do registro | Aplicabilidade inicial |
| --- | --- | --- |
| MapLibre GL JS | Critical, CVSS 10 | Biblioteca empacotada no PWA. O app usa fontes configuradas pelo código, o que reduz a exposição a conteúdo arbitrário. [GHSA](https://github.com/advisories/GHSA-jrc7-96c5-q579) |
| Vitest e tinypool | Critical | Ambiente de desenvolvimento e CI. A leitura do código não identificou um servidor Vitest em produção. [Vitest](https://github.com/advisories/GHSA-5xrq-8626-4rwp) · [tinypool](https://github.com/advisories/GHSA-5gmw-xhrv-c9v3) |
| Vite e esbuild | High/Moderate | Servidor de desenvolvimento e cadeia de build. O script padrão anunciava o servidor em todas as interfaces. [Vite](https://github.com/advisories/GHSA-698v-4r3x-3vcv) · [esbuild](https://github.com/advisories/GHSA-67mh-4wv8-2f99) |
| Zod | High, CVSS 7.5 | Dependência usada nas APIs. Avaliar primitivas empregadas em schemas e entradas externas. [GHSA](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) |
| React Router | Moderate | Cliente SPA. O SportLife usa roteamento no navegador, sem servidor React Router. [GHSA](https://github.com/advisories/GHSA-337j-9hxr-rhxg) |

A revisão usou leitura estática de código, manifestos, permissões SQL, dependências e fluxos funcionais. Não foram executados payloads de exploração. A busca por segredos inicial foi limitada a assinaturas conhecidas e ao histórico dos nomes de arquivos indicados. Os controles foram mapeados para ASVS 5.0, OWASP API Security e NIST SP 800-207/800-218. [OWASP ASVS](https://asvs.owasp.org/) · [OWASP API Security](https://owasp.org/API-Security/) · [NIST Zero Trust](https://csrc.nist.gov/pubs/sp/800/207/final) · [NIST SSDF](https://csrc.nist.gov/pubs/sp/800/218/final)
