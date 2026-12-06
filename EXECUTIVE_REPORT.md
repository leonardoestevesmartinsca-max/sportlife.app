# Project Aegis — relatório executivo

## 1. Resumo executivo

O SportLife recebeu controles de privilégio mínimo no PostgreSQL, fortalecimento da autenticação e das sessões de atletas, restrições de navegador e cache e gates de fornecimento de software. A revisão usou código, manifestos e banco sintético. O resultado foi registrado em commits na branch `security/project-aegis`, a partir do baseline `df5a664`. A aplicação autenticada requer configuração de implantação para ativar os controles de produção. Nenhum ambiente de produção foi alterado.

## 2. Arquitetura identificada

PWA React e TypeScript empacotada com Vite, página HTML portátil, dois processos Express para atleta e painel e PostgreSQL 16. O navegador integra fontes externas de mapa via MapLibre e mantém dados locais para a demonstração e recuperação de treino. O painel usa MFA TOTP e armazena auditoria no banco. A publicação estática e a API autenticada têm perímetros de implantação distintos. [Arquitetura e limites de confiança](SECURITY_ARCHITECTURE.md)

## 3–7. Diagnóstico, vulnerabilidades e tratamento

O inventário atribui impacto e probabilidade em escala de 1–4 e calcula a gravidade contextual pelo produto. As gravidades e escores CVSS de fornecedores são registrados no relatório inicial quando publicados. Os identificadores CWE abaixo indicam classes associadas às constatações. [Auditoria inicial e advisories](SECURITY_AUDIT.md) · [Inventário de riscos](RISK_REGISTER.md)

| Constatação | Nível inicial | Estado com a evidência disponível |
| --- | --- | --- |
| Dependências afetadas · CWE-1104 | High contextual. O registro npm listou 3 Critical, 2 High e 5 Moderate agregados. | Lockfile atualizado, regressões executadas e consulta final sem entradas. |
| Identidade de execução com privilégio implícito · CWE-269 | High | Logins dedicados, funções específicas e RLS. Teste SQL conferiu direitos efetivos. O provisionamento no ambiente real está pendente. |
| Derivação de senha e tentativas concentradas em uma conta · CWE-916, CWE-307 | High | scrypt versionado, migração de hash no login e limites locais por endereço e conta. Limite distribuído está pendente. |
| Lacunas de origem, transporte e cache · CWE-352, CWE-693 | High | Origens, cookies, CSP, HSTS, Permissions-Policy e cache verificados em teste e build. TLS e headers finais precisam de verificação no perímetro. |
| Erro de consulta de configuração com retorno permissivo · CWE-636 | Medium | Consulta usa papel restrito e erros impedem a operação. O padrão para flag ausente foi preservado. |
| Revogação individual de sessão e rastreabilidade | Medium | Console de sessões do atleta, revogação por titular e eventos com correlação testados. |
| Ausência de gate e inventário de dependências | High | Workflow com política focalizada, verificação de dependências, regressão, SBOM e checksum. Execução remota e proteção de branch pendentes. |
| Retenção no navegador, telemetria histórica, MFA de atleta, fraude GPS e terceiros | Medium | Novos registros administrativos têm coleta reduzida. Retenção, autenticação avançada, validação de provedores e integridade de ranking continuam no roadmap. |

A modelagem STRIDE cobre adulteração, identidade, rastreabilidade, divulgação, indisponibilidade e elevação de privilégio nos fluxos de login, GPS, saúde e administração. [Modelo de ameaças](THREAT_MODEL.md)

## 8–9. Arquivos modificados e criados

- Backend e persistência. Atualizados `backend/server.mjs`, `backend/identity.mjs` e módulos de servidor, domínio e segurança em `backend/admin/`. Criados `backend/db.mjs`, `backend/http-security.mjs` e `backend/migrations/006_aegis_roles.sql`.
- Interface e builds. Atualizados `src/account.tsx`, `src/satellite-map.tsx`, `public/sw.js`, `vite.config.js` e scripts de build estático e portátil.
- Configuração e verificação. Atualizados `package.json`, `package-lock.json`, `compose.yaml`, `.env.example`, `.gitignore` e três testes de regressão. Criados `.github/workflows/security.yml`, dois scripts em `scripts/security/` e testes `tests/security.test.mjs` e `tests/aegis.integration.mjs`.
- Documentação. Atualizados `README.md`, `docs/api.md`, `docs/admin.md` e `docs/operacao.md`. Criados `SECURITY.md` e os documentos em `docs/security/`. Para a lista exata e o histórico, use `git diff --name-status df5a664...HEAD` e `git log --oneline df5a664..HEAD`.

## 10. Dependências

Os nomes das dependências diretas foram preservados. O lockfile atualizou MapLibre GL JS de 5.24.1 para 6.19.0, Zod de 3.25.76 para 4.6.7, React Router DOM de 6.30.6 para 7.18.7, express-rate-limit de 7.5.1 para 8.7.5, Vite de 5.4.21 para 8.3.8, Vitest de 2.1.9 para 5.1.1 e o plugin React do Vite de 4.7.0 para 5.2.0. O projeto passa a exigir Node 22.12+, 24 ou 26+ conforme a faixa do manifesto. As dependências transitivas ficam registradas no lockfile e no SBOM.

## 11. Controles implementados

Autorização por perfil de serviço e titular, separação de processos, RLS em sessões e concessões, scrypt com delegação à biblioteca do Node, limites nos endpoints de autenticação e limites de corpo e consulta, validação de configuração na inicialização, revogação e confirmação de credenciais no painel. Os controles de entrega incluem política de origem, CSP, cache permitido por manifesto, CI com permissões mínimas, lockfile com integridade, inspeção estática focalizada e geração de SBOM. [Matriz de controles](SECURITY_CONTROLS.md)

## 12–13. Testes executados e resultados

Passaram 38 testes de unidade e regressão, 5 testes de integração em PostgreSQL descartável e ambos os builds. Os mesmos cinco testes passaram após a restauração do backup sintético. A auditoria final npm retornou zero entradas. O teste de integração verificou MFA já existente, direitos efetivos dos papéis, sessões antigas compatíveis, limite por conta, revogação, isolamento e consentimento. A revisão dos artefatos verificou CSP, hash do JavaScript portátil e manifesto do service worker. [Evidências e limitações dos testes](SECURITY_TEST_REPORT.md)

## 14. Impacto de desempenho

A derivação de senha mediana passou de 37 ms para 405 ms em uma amostra local de dez operações sequenciais, com p95 de 123 ms para 905 ms. O aumento é deliberado para elevar o custo de adivinhação offline. Duas derivações simultâneas por processo limitam consumo. O JavaScript principal gzip cresceu cerca de 10 kB e o worker MapLibre agora é servido separadamente. Capacidade por réplica e performance em celulares requerem medição em staging.

## 15–16. Riscos residuais e limitações

MFA e passkeys para atletas, recuperação verificada, notificações, limitação distribuída e proteção adicional do ranking estão abertas. A criação de conta ainda retorna conflito para e-mail duplicado. Saúde e checkpoints da gravação podem permanecer no dispositivo conforme o modo utilizado. TLS do perímetro, criptografia em repouso, retenção, alertas e objetivos de recuperação dependem do ambiente. A revisão foi limitada a código, dependências, bancos efêmeros e testes funcionais defensivos. O trabalho usa referências de segurança e privacidade sem auditoria de certificação ou parecer jurídico. [Proteção de dados](DATA_PROTECTION.md) · [Roadmap](SECURITY_ROADMAP.md)

## 17–18. Configuração externa e custos

Provisione origens HTTPS separadas, logins dedicados do PostgreSQL, gestão de segredos e chaves, TLS com validação de identidade em conexões remotas, entrega de cabeçalhos no perímetro e chaves públicas de mapas restritas à origem quando aplicáveis. Habilite a execução do workflow e os gates de revisão no provedor Git. Nenhum serviço pago foi introduzido. E-mail transacional, armazenamento de backups, monitoramento central e escala adicional podem gerar custos conforme o fornecedor e volume. [Checklist de lançamento](DEPLOYMENT_CHECKLIST.md)

## 19–20. Rollback e preparação para produção

Separe rollback de aplicação e recuperação de dados. Para reverter um artefato após o primeiro novo login ou cadastro, preserve a leitura de hashes scrypt-v2 e compatibilidade com os papéis da migração 006. Uma versão antiga sem essa leitura pode bloquear contas novas ou migradas. Ensaie a reversão em cópia isolada. Use backups verificados e a gestão de incidentes para qualquer mudança de dados autorizada.

Antes da aprovação de produção, execute o checklist em staging, valide navegador e mapas, confirme a separação de papéis e origens, meça capacidade de login, ensaie retenção e alertas e teste restauração de backup representativo. O responsável técnico deve registrar evidências, riscos aceitos e aprovação do lançamento. [Recuperação](DISASTER_RECOVERY.md) · [Resposta a incidentes](INCIDENT_RESPONSE.md)

## Matriz de maturidade

Escala ordinal por capacidade. 0 indica ausência de evidência, 1 indica controle parcial ou documentação, 2 indica controle implementado e verificado nas condições do repositório e 3 exige evidência operacional em ambiente representativo. Os níveis refletem os critérios descritos em cada linha. A matriz tem finalidade comparativa e nenhum resultado agregado é atribuído.

| Capacidade | Antes | Após | Critério aplicado |
| --- | ---: | ---: | --- |
| Identidade e sessões | 1 | 2 | MFA do painel, scrypt compatível, limitação local e revogação testados. |
| Autorização e dados | 1 | 2 | Papéis distintos, regras por titular e isolamento verificados em PostgreSQL. |
| Proteção web e limites de API | 1 | 2 | Origem, corpo, cache, produção e artefatos exercitados localmente. |
| Dependências e integração contínua | 1 | 2 | Lockfile existente, agora com auditoria, SBOM e tarefas de verificação exercitadas localmente. |
| Modelagem e governança | 0 | 2 | Registro de riscos, STRIDE e matrizes rastreáveis aos controles e testes. |
| Monitoramento e resposta | 1 | 1 | Eventos, minimização e procedimentos. Alertas e retenção aguardam validação. |
| Privacidade e minimização | 1 | 1 | Consentimento e RLS exercitados. Retenção e expurgo ainda parciais. |
| Recuperação | 1 | 2 | Procedimento escrito e backup lógico sintético restaurado com testes de integração. |
| Infraestrutura e segregação | 1 | 1 | Pré-requisitos no repositório. Configurações e operação aguardam verificação externa. |
