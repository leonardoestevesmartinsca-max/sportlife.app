# Checklist de lançamento

- [ ] Aprovar a versão e o destino. Requer aprovação explícita para produção.
- [ ] Separar os bancos de produção, staging e teste. Aplicar as migrações pendentes em ordem, incluindo a 013, com a identidade de migração. Aprovar o recadastro da equipe caso a migração 007 esteja pendente e ensaiar a recuperação antes da janela. [Migração de administradores](../admin.md#migração-de-administradores-existentes)
- [ ] Usar credenciais dedicadas dos logins `sportlife_athlete_runtime` e `sportlife_admin_runtime`, sem privilégio de proprietário. Configurar `DATABASE_URL` e `ADMIN_DATABASE_URL` no gerenciador de segredos com `sslmode=verify-full` para conexões remotas.
- [ ] Configurar `NODE_ENV=production`, `APP_ORIGIN` e `ADMIN_ORIGIN` como origens HTTPS distintas. Não desabilitar cookie Secure. Expor os runtimes apenas pelo perímetro autorizado.
- [ ] Configurar o gateway privado do painel com `ADMIN_GATEWAY_TOKEN`. Conferir cabeçalhos de entrada, acesso à origem, autenticação administrativa e separação das distribuições. [Perímetro privado](../admin.md#perímetro-privado)
- [ ] Se ativar a integração, conferir o par de origens HTTPS, as regras de enquadramento, o login com MFA dentro do app e a revogação do vínculo em navegador real. [Painel dentro do app](../admin.md#painel-dentro-do-app)
- [ ] Configurar TLS 1.3 e compatibilidade segura quando necessária no perímetro. Conferir HSTS, CSP, cabeçalhos e ausência de cache de resposta privada também no host estático.
- [ ] Em serviços atrás de proxy, configurar endereços ou CIDRs reais em `APP_TRUSTED_PROXIES` e `ADMIN_TRUSTED_PROXIES`. Restringir conexão direta aos runtimes, normalizar `X-Forwarded-For` na borda e verificar os limites com clientes distintos.
- [ ] Provisionar `ADMIN_TOTP_KEY` separada por ambiente e restringir credenciais de mapa à origem. Guardar as chaves de recuperação conforme o plano de resiliência aprovado.
- [ ] Rodar os gates de CI, verificar SBOM e checksums e revisar advisories novos. Proteger branches e exigir revisão independente.
- [ ] Ensaiar login, MFA do painel, mapa, PWA/offline, página portátil, exportação, revogação e recuperação em staging. Medir desempenho de autenticação e gerenciar limites da borda.
- [ ] Validar backup/restauração, alertas e retenção. Registrar janela de rollback compatível com o novo hash e papéis SQL.
- [ ] Homologar `/delete-account`, o remetente transacional, a confirmação de exclusão com dois aparelhos e o procedimento de reexclusão na restauração de backups. Confirmar política pública de privacidade e atendimento a contas com acesso suspenso. [Controles pré-lançamento](PRE_RELEASE_HARDENING.md)
