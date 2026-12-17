# SportLife Admin

Aplicação interna independente com interface web responsiva e API `/admin/v1`. O app do atleta e o Admin compartilham o Cloud Firestore por meio das APIs de servidor. A equipe usa uma identidade administrativa com credenciais, MFA, origem e sessão próprios.

## Iniciar no ambiente de desenvolvimento

1. Instale Node.js 24 LTS, Docker Compose e as dependências com `npm ci`. Copie `.env.example` para `.env` e configure a credencial do banco local.
2. Configure o [Cloud Firestore](firestore.md) e as credenciais ADC no servidor. Use `FIRESTORE_EMULATOR_HOST=127.0.0.1:8180` no ambiente local.
3. Defina `ADMIN_ORIGIN`, `ADMIN_TOTP_KEY`, `ADMIN_COOKIE_SECURE` e a origem separada conforme o ambiente.
4. Compile com `npm run admin:build` e inicie o painel com `npm run admin:serve`. A inicialização provisiona as configurações iniciais.
5. No terminal privado, emita o convite do primeiro Super Administrador com `npm run admin:provision -- --email nome@exemplo.com --name "Nome da equipe" --role super_admin`. Use o e-mail administrativo aprovado. O comando imprime um link de uso único.
6. Abra o convite na origem administrativa. Crie a senha e cadastre a chave exibida em um autenticador TOTP de seis dígitos, período de 30 segundos e SHA-1. Confirme o código para ativar a conta.

O provisionamento exige acesso autorizado ao banco. Na interface, um Super Administrador pode convidar integrantes para papéis inferiores, revogar acessos e alterar papéis. O vínculo com uma conta de atleta é dispensado. O convite vale 48 horas e a configuração do MFA deve ser concluída em até 10 minutos após criar a senha. Reemitir invalida o anterior. O operador entrega o link por canal privado. O papel de Super Administrador é provisionado pelo operador do banco.

## Migração de administradores existentes

Na base histórica PostgreSQL, a migração 007 preserva os IDs históricos, papéis e eventos de auditoria. Ela desativa os vínculos administrativos anteriores, revoga sessões e fecha convites e desafios do modelo anterior. Planeje a janela e prepare a lista de administradores aprovados antes de aplicá-la.

Após importar o principal histórico para o Firestore, emita um novo convite com `npm run admin:provision -- --email nome@exemplo.com --name "Nome da equipe" --role super_admin --migrate-id UUID_ANTERIOR`, usando o UUID e o papel original de cada administrador aprovado. A ativação com senha própria e novo MFA reaproveita o mesmo ID de auditoria. Faça primeiro o ensaio em homologação. A aplicação anterior depende de colunas e privilégios do modelo antigo. Combine versão e plano de recuperação antes da virada, com snapshot, ensaio de restauração e aprovação da janela.

## Perímetro privado

Em homologação e produção, configure `ADMIN_ORIGIN` como origem HTTPS do painel e configure a identidade ADC do runtime. Restrinja o servidor de origem ao gateway autorizado. Gere `ADMIN_GATEWAY_TOKEN` com 32 bytes aleatórios em base64url e armazene-o no cofre do Admin e do gateway. Configure o gateway para remover o cabeçalho `X-SportLife-Gateway` enviado pelo navegador e inserir o próprio valor depois de autenticar o acesso da equipe. Evite registrar esse cabeçalho no proxy. O servidor confere o valor antes de servir páginas, ativos ou API e o painel continua exigindo sessão e MFA próprios.

O download `sportlife-fonte.tar.gz` da demonstração contém o frontend web e os arquivos de build necessários. O repositório autorizado continua sendo a fonte do painel, das APIs e das migrações.

## Painel dentro do app

O atalho **Painel administrativo** aparece em **Minha conta** para a conta de atleta que o operador vinculou a um administrador ativo. O vínculo concede acesso à página integrada. O quadro carrega na origem privada, com autenticação de equipe, sessão e MFA próprios. Desativar o administrador revoga a sessão administrativa e remove o vínculo.

1. Configure o Firestore e compile com `npm run build` e `npm run admin:build`.
2. Nos dois serviços, configure `STAFF_PANEL_EMBED=true` com os mesmos valores de `APP_ORIGIN` e `ADMIN_ORIGIN`. Em desenvolvimento, use `http://localhost:8788` e `http://localhost:8789`, com as opções de cookies exclusivos de loopback previstas acima. Em produção, use hosts HTTPS distintos sob o mesmo domínio registrável, como `https://app.exemplo.com` e `https://admin.exemplo.com`, para os cookies de sessão funcionarem dentro da página. O gateway privado deve permitir sua sessão em contexto incorporado e respeitar a política de enquadramento do servidor. Valide essa combinação nos navegadores de destino.
3. No terminal autorizado do Admin, execute `npm run admin:link-athlete -- --staff-email equipe@exemplo.com --athlete-id UUID_DO_ATLETA`. Você pode obter o UUID na ficha do atleta no painel. Use a conta de atleta controlada pelo próprio integrante da equipe. O vínculo é explícito e auditado. Para desfazer, execute o mesmo comando com `--revoke`.
4. Entre na conta de atleta vinculada, abra o painel pelo atalho e entre com a credencial administrativa e o MFA. Se o gateway pedir autenticação em uma página de nível superior ou o navegador bloquear os cookies incorporados, use **Abrir em outra aba**.

O quadro só é permitido na origem exata do app e no documento `/embedded`. A página que o contém exige autorização do servidor, usa o cookie normal da conta de atleta e não é armazenada no cache da PWA. A demonstração estática do Sites usa armazenamento local e depende da API autenticada para oferecer a integração.

## O que funciona

| Módulo | Cobertura |
|---|---|
| M00 e M03 | Login com senha e TOTP, step-up separado, sessão administrativa de curta duração, renovação rotativa, convites com MFA, papéis iniciais e revogação de sessões ao editar acesso. |
| M01 | Contagem real de contas, novos cadastros e variação, atividades por modalidade, janela de atividade configurável e cartões visíveis por papel. Os filtros usam calendário de São Paulo. |
| M02 | Busca, filtro, paginação por cursor, e-mail mascarado, intervenções, suspensão com vencimento, bloqueio, reativação e encerramento das sessões de atletas. |
| M04 | Listagem administrativa de modalidade, origem, qualidade e data. A API administrativa retorna somente esses campos da atividade. |
| M05 | Planos comerciais com preço/promoção em centavos, periodicidade, benefícios versionados e cortesias com validade. Valores promocionais permanecem sem definição. |
| M08 | Publicações textuais no ambiente autenticado, denúncia por conta, fila e decisão auditada. Conteúdo oculto ou removido logicamente sai do feed do servidor. |
| M10 | Flags booleanas com percentual determinístico, histórico e controle de concorrência. O app autenticado lê a configuração e o servidor aplica `manual_workout`. A demonstração local continua independente. |
| M13 | Valores versionados para janela de atividade e aviso de manutenção. |
| M14 | Registro append-only de ações, autenticação e negativas de permissão. Leitura limitada ao papel, com antes/depois para Super Administrador. |

O Administrador não recebe nascimento, valores de saúde, senha, tokens, rotas GPS ou cartão. As operações sensíveis exigem motivo e MFA recente. Sessões app e Admin são incompatíveis. Contas suspensas voltam a poder entrar na data de vencimento. A API invalida as sessões existentes em uma transação com o log de auditoria.

## Provedores e decisão de lançamento

- D2 e D3. Configurar provedor de cobrança, assinatura, webhooks e reconciliação após a escolha. O painel não altera status de pagamento. Assinaturas de provedor e financeiro seguem pendentes.
- D4 e D5. Fluxo de exclusão/anonimização, expurgo e retenção dependem de política aprovada.
- D6. Push, e-mail e campanhas aguardam canal e credenciais. Convite atual tem entrega manual.
- D7. Esta implementação exige TOTP para todos os administradores. WebAuthn e SSO ficam para uma próxima integração.
- D8. A moderação é textual e manual. Comentários, mídias, strikes e automação dependem do modelo e da política aprovados.
- D9. Publicação da demonstração SportLife e entrega do código são estáticas. Hospedar o serviço Admin exige origem separada HTTPS, Cloud Firestore, segredos e ambiente de homologação.
- O dashboard consulta a base de desenvolvimento em tempo real. Agregação pré-computada, teste de carga, alertas, backup e testes de segurança/aceitação ficam para homologação.
- Comunidades administrativas, suporte, campanhas, relatórios avançados, papéis customizáveis e demais funções de V1.1/V2 seguem no roadmap do anexo.

## Validação

```sh
npm test
npm run build
npm run admin:build
FIRESTORE_EMULATOR_HOST=127.0.0.1:8180 npm run test:integration
```

O emulador deve ser dedicado e conter dados sintéticos. Os testes executam as duas APIs em portas temporárias. Na homologação, execute a compilação, os testes e a validação em origens separadas. Antes de liberar o painel em produção, ensaie a estratégia de backup e restauração do Firestore em ambiente restrito. Preserve a chave MFA correspondente em armazenamento seguro.
