# Matriz de controles

| Controle | Implementação no repositório | Verificação exigida ou residual |
| --- | --- | --- |
| Identidade | scrypt versionado, salt aleatório, verificação em tempo constante e atualização de hashes legados no login do atleta | Medir sob concorrência real. MFA do atleta e recuperação verificada aguardam desenho operacional. |
| MFA e autorização | TOTP obrigatório no painel, verificação de papel e estado, step-up em operações críticas, refresh rotativo, RLS e projeções SQL | Rever periodicamente concessões, acesso ao provisionamento e cópias das chaves. |
| API | Origem e formato verificados, limites de corpo por rota, paginação limitada, limites por IP e identidade, limites HTTP/SQL e erros genéricos | Runtime com várias réplicas exige rate limiting coordenado e limites de borda. |
| Navegador | CSP, HSTS em modo seguro aplicável, Permissions-Policy, nosniff, proteção de framing, no-store nas APIs e cache explícito de ativos | Validar CSP no proxy e no Sites em staging. Para o PWA, blobs de worker são permitidos e estilos inline permanecem para estilos dinâmicos do app. |
| Integridade | Lockfile com integridade, origem npm permitida, instalação sem lifecycle scripts no CI, auditoria e testes depois da instalação | Verificar integridade de imagens do pipeline e configurar proteção de branches. |
| Telemetria | Eventos estruturados com IDs locais, auditoria administrativa e minimização de IP/UA em novos registros | Integrar alerta, retenção, controle do coletor e encaminhamento seguro. |
| Resposta | Procedimentos de incidente e recuperação com verificação de evidências | Aprovar métricas e executar exercícios em instalações representativas. |

Referências aplicadas ao desenho e à revisão de evidências incluem OWASP ASVS 5.0, OWASP API Security Top 10, NIST SSDF e NIST Zero Trust. SAMM, CSF, SLSA, CIS e ISO/IEC 27001/27002 orientam os itens organizacionais do roadmap. A arquitetura atual é web, portanto MASVS e controles Keychain/Keystore ficam para eventual app nativo. STRIDE é usado no modelo de ameaças. CWE e ATT&CK podem apoiar a classificação e detecção conforme surgirem sinais operacionais. [ASVS](https://asvs.owasp.org/) · [SSDF](https://csrc.nist.gov/pubs/sp/800/218/final) · [SLSA](https://slsa.dev/)
