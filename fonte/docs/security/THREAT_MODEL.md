# Modelagem de ameaças STRIDE

```mermaid
flowchart LR
  A["Atleta no navegador"] -->|HTTPS e cookie| API["API do atleta"]
  O["Administrador no navegador"] -->|HTTPS, senha e MFA| ADM["API administrativa"]
  A -->|Tiles da área visível| P["Provedores de mapas"]
  A -->|Demonstração e recuperação| L["Armazenamento local"]
  API -->|Autenticação de serviço e RLS por titular| DB[("PostgreSQL")]
  ADM -->|Papel administrativo e projeções| DB
  ADM -->|Eventos auditáveis| AUD[("Auditoria administrativa")]
  CI["Código, lockfile e CI"] -->|Artefato| WEB["Hospedagem estática"]
  WEB -->|PWA| A
```

Ativos críticos incluem identidade e chaves, dados de atividade, peso, localização e saúde, sessões, permissões administrativas e artefatos de publicação. A separação entre origens web, funções de processo, papéis SQL e serviços terceiros define fronteiras independentes de confiança.

| STRIDE | Ameaça e superfície | Controle e risco residual |
| --- | --- | --- |
| Spoofing | Credenciais reutilizadas, cookies roubados ou sessão administrativa capturada | KDF, limites, cookie restrito, MFA e rotação administrativa. Atleta depende de senha no baseline. |
| Tampering | Alterações em treinos, flags, registros de saúde e distribuição | Schemas, SQL parametrizado, propriedade, versões e idempotência. Plau­sibilidade não atesta um dispositivo físico. |
| Repudiation | Mudança administrativa ou revogação contestada | Auditoria com correlação, papel e ação. Coleta externa e integridade operacional aguardam configuração. |
| Information disclosure | Acesso entre titulares, logs, backups e tiles | RLS, projeções, no-store e consentimento. Armazenamento local e terceiros continuam fronteiras de confiança. |
| Denial of service | Excesso de autenticação, bloqueio de transações, indisponibilidade de dependências | Limites HTTP, concorrência do KDF, limites de tempo e pool. Rate limiting compartilhado depende da topologia. |
| Elevation of privilege | Papel indevido, movimentação lateral a partir da identidade SQL ou CI | MFA e autorização no backend, papéis separados, negação por padrão. Administrador de infraestrutura permanece altamente privilegiado. |

Um processo confiável valida o principal a cada chamada, e RLS restringe objetos persistidos. O modelo considera usuários autenticados maliciosos, operadores com privilégios limitados, dependências comprometidas e exposição acidental de credenciais. A tabela de riscos fornece o vínculo com os controles e os itens residuais.
