# Arquitetura de segurança

```mermaid
sequenceDiagram
  participant N as Navegador do atleta
  participant A as API do atleta
  participant S as Papel SQL de autenticação
  participant D as Papel SQL do titular
  N->>A: Requisição e cookie de sessão
  A->>A: Política de origem, tamanho e limite
  A->>S: Validar digest, validade e estado da conta
  S-->>A: Identificador do titular
  A->>D: Transação com ator local e RLS
  D-->>A: Projeção de dados autorizada
  A-->>N: Resposta privada com ID de correlação
```

A demonstração estática e o HTML portátil mantêm o armazenamento local previsto no produto. No modo com servidor, dois serviços Express separam as origens e as identidades do atleta e do administrador. O administrador recebe acesso curto após senha e TOTP. A API verifica papel e sessão por chamada, aplica reautenticação às operações críticas e registra alterações.

| Identidade | Acesso esperado |
| --- | --- |
| Proprietário de migração | DDL e concessões. Usado fora dos processos de runtime. |
| `sportlife_athlete_runtime` | Login PostgreSQL com NOINHERIT. Assume apenas os papéis de autenticação e dados do atleta. |
| `sportlife_auth_service` | Projeções de identidade, provisionamento de conta, sessões e atualização de digest. |
| `sportlife_data` | Acesso por titular definido na transação e pelas políticas RLS. Seleção limitada para configurações de interface. |
| `sportlife_admin_runtime` | Login PostgreSQL com NOINHERIT. Assume apenas o papel administrativo. |
| `sportlife_admin_service` | Projeções e operações administrativas, sem acesso a pontos GPS privados, peso ou registros de saúde. |

Prazos de conexão, consultas e transações limitam consumo por instância. Sessões e tokens administrativos são opacos e armazenados pelo digest. A topologia de produção deve separar o terminador TLS, os runtimes e o banco por regras de rede. [NIST SP 800-207](https://csrc.nist.gov/pubs/sp/800/207/final)
