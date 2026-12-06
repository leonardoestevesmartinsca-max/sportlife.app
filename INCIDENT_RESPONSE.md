# Resposta a incidentes

1. Classifique o evento por impacto em atletas, integridade, exposição a terceiros e continuidade. Encaminhe suspeitas de privilégio administrativo, dados sensíveis ou credenciais ao responsável pela segurança imediatamente.
2. Preserve horários UTC, IDs de requisição, versões, estado do banco, logs autorizados do proxy e hashes de artefatos. Registre origem, custodiante e acesso ao material.
3. Isole a superfície afetada. Restrinja rede, pause publicações e revogue sessões ou credenciais usando o canal administrativo autorizado. Coordene alterações em chaves com a recuperação do serviço.
4. Corrija causa e configuração em ambiente controlado. Valide com dados sintéticos e registre a decisão de retomada.
5. Recupere por versão conhecida e conferência da integridade dos dados. Monitore reconstrução de sessões, volume de erros, mudanças de perfil e anomalias.
6. Comunique o incidente pelo responsável designado e equipe de privacidade. Aplique o procedimento legal validado para prazos, escopo e contatos. Registre decisões e evidências.
7. Conduza análise pós-incidente com linha do tempo, causa, eficácia de controles e ações verificáveis. Atualize o threat model e o registro de riscos.

O runtime emite `authentication_denied`, `access_denied`, `rate_limit`, `service_error`, `session_logout` e `session_revoked`. Correlacione com `X-Request-Id`. Configure o coletor com acesso restrito, prevenção de alteração, alertas por tendência e retenção aprovada no staging. Trate campos de observabilidade como dados restritos.
