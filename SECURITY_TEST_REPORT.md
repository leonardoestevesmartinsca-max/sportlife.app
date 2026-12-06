# Relatório de validação de segurança

Execução em 25/11/2026 UTC sobre a branch `security/project-aegis`. Aplicações e banco acessados em loopback. Node 24.22.3, npm 11.19.1 e PostgreSQL 16.16 com migrações 001–006 e dados sintéticos. As evidências cobrem o repositório local e a configuração de teste. A execução remota do workflow e os ambientes de staging e produção ficaram fora da validação.

| Verificação | Resultado observado |
| --- | --- |
| `npm ci --ignore-scripts` | Instalação limpa do lockfile em diretório separado. |
| `npm test` | 38 testes em 7 arquivos passaram. Cobertura inclui regressões de mapa, gravação, permissões da interface, estados de carregamento, CSP, cache e configuração de produção. |
| `npm run test:integration` | 5 passaram, 0 ignorados. Cobertura de autenticação, MFA administrativa, RBAC, RLS, separação de usuários, papéis efetivos, revogação de sessão, hash legado, limites por conta, cabeçalhos, telemetria, hidratação, GPS e consentimento de saúde. |
| Atualização de dados existentes | A migração 006 preservou uma conta sintética e sua sessão válida criadas após a migração 005. A sessão recebeu UUID e manteve a data de criação desconhecida. |
| Inicialização das APIs com configuração de produção | Os pontos de entrada reais iniciaram em loopback com logins PostgreSQL dedicados. Passaram cadastro, perfil e sessões do atleta, senha e MFA do painel e leitura autorizada do dashboard. Cookies Secure e HSTS foram conferidos nas respostas locais. O ensaio não incluiu TLS de rede nem proxy. |
| Backup e restauração sintéticos | SHA-256 do backup, 23 tabelas, 47 políticas e registro preservados. Os 5 testes de integração passaram novamente no banco restaurado. [Procedimento e condições](DISASTER_RECOVERY.md) |
| `npm run build` e `npm run admin:build` | Builds de PWA, HTML portátil e painel concluídos após checagem TypeScript. O Vite alertou para o tamanho do pacote principal. |
| Inspeção de artefatos | Metatag CSP, hash SHA-256 do script portátil, worker do mapa, presença dos ativos do manifesto e conteúdo do pacote público de código-fonte conferidos. Manifesto SHA-256 dos 56 arquivos de build gerado e verificado. |
| `npm run security:check` | Política focalizada de código-fonte, assinaturas conhecidas de segredos, lockfile, sintaxe e análise estática de padrões executadas. A consulta npm encontrou 0 entradas na data do teste, considerando dependências de runtime e desenvolvimento. A auditoria inicial tinha 10 entradas agregadas. |
| `npm run security:sbom --silent` | SBOM CycloneDX 1.5 com 214 componentes gerado e parseado localmente. O workflow foi configurado para anexá-lo junto aos checksums dos builds. |

## Perfil local de desempenho

Dez derivações sequenciais de senha por configuração, após aquecimento, no mesmo ambiente de execução. A mediana foi calculada sobre as duas amostras centrais e p95 pelo método do posto mais próximo. A medição cobre a derivação, sem latência HTTP, rede ou tempo de fila. Com dez amostras, o p95 coincide com o valor máximo observado.

| Métrica | Baseline | Aegis |
| --- | ---: | ---: |
| Derivação scrypt, p50 | 37 ms | 405 ms |
| Derivação scrypt, p95 | 123 ms | 905 ms |
| Pico de RSS do processo de benchmark | Indisponível | 158 MiB |
| JavaScript principal da PWA, gzip | 397 kB | 407 kB |

O custo maior da derivação dificulta adivinhação offline. O processo limita duas derivações simultâneas. O worker MapLibre agora é um arquivo separado com 551 kB brutos. O teste de navegador em staging precisa medir bytes transferidos, carregamento do mapa, CPU e memória em celulares. Em staging também falta medir p95 da API sob concorrência, filas, saturação do pool e capacidade por réplica.

## Cobertura pendente

- Staging com TLS e proxy reais, CSP entregue pelo host estático, ciclo de atualização do service worker real e uso offline em celulares.
- Tráfego simultâneo e indisponibilidade de dependências em ambiente representativo. Validação de controles redistribuídos entre réplicas depende do desenho operacional.
- Verificação da infraestrutura, alertas, retenção, criptografia de volume e recuperação do ambiente real. Os procedimentos estão no [plano de recuperação](DISASTER_RECOVERY.md).
- Validação independente de nível ASVS e DAST ativo ficam fora da evidência desta execução. Os testes realizados usam as interfaces normais de aplicação e verificam as políticas defensivas.
