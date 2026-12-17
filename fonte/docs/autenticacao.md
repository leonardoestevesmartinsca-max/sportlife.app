# Autenticação dos atletas

O login do SportLife usa a API Express e o Cloud Firestore. A publicação estática em Sites serve a demonstração. Para liberar contas, sirva o frontend e a API no mesmo domínio HTTPS, com o runtime do atleta atrás de um gateway.

## Configuração

1. Configure o projeto Firestore e a identidade do runtime conforme o [guia de configuração](firestore.md). Reserve um projeto separado para homologação.
2. Defina `NODE_ENV=production`, `APP_ORIGIN` com a origem HTTPS exata e `COOKIE_SECURE=true`. O navegador precisa alcançar as páginas de confirmação e `/api/auth/*` na mesma origem. Exclua as rotas de identidade da análise de URLs e do cache no gateway.
3. Para enviar mensagens transacionais, verifique o domínio remetente no Resend e salve `RESEND_API_KEY` e `AUTH_EMAIL_FROM` nas variáveis privadas do runtime. Use uma chave restrita ao envio pelo domínio configurado. [Configurar domínio de envio](https://resend.com/docs/dashboard/domains/introduction)
4. Crie um cliente OAuth do tipo Aplicativo da Web no Google Cloud. Configure a tela de consentimento e cadastre `/api/auth/google/callback` ao final da origem HTTPS exata. Salve `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` no runtime. Cadastre ambientes distintos com clientes distintos. [Configurar o cliente Google](https://developers.google.com/identity/openid-connect/openid-connect)
5. Compile com `npm run build` e execute `npm run api` no runtime. Valide as mensagens e os redirecionamentos em homologação com contas de teste antes de habilitar o acesso público.

## Comportamento da conta

- O cadastro por e-mail confirma o controle da caixa de entrada antes de ativar a conta. Nome, sexo, altura, peso e a origem do cadastro são registrados no perfil.
- O Google confirma a identidade e preenche a etapa inicial. O fluxo aceita endereços Gmail e Google Workspace cuja titularidade é atestada pelo Google. A conta é vinculada ao identificador estável do Google. Se um e-mail já pertence a uma conta SportLife, mantenha o método de acesso original.
- A troca e a recuperação de senha usam um link temporário. Após a confirmação, as sessões existentes são encerradas. Contas antigas sem e-mail confirmado podem iniciar a confirmação pela área autenticada.
- O preenchimento do perfil continua no SportLife após entrar com Google pela primeira vez. Os dados informados ficam sob a política de acesso do titular.
- Na tela `/delete-account`, o titular autenticado pode pedir um código por e-mail. O código dura 15 minutos, é vinculado à sessão que o solicitou e vai no corpo da confirmação. A operação confirmada remove a conta, os dados associados e todas as sessões do atleta. [Escopo e retenção](security/DATA_PROTECTION.md)

## Verificação antes de liberar

Confirme a entrega real dos e-mails, o redirecionamento Google em domínio autorizado, a revogação de sessões e o retorno da aplicação após falhas dos provedores. Preserve as respostas genéricas onde a API recebe um endereço de e-mail. Configure limites por origem e conta no gateway para instalações com múltiplos processos. Configure o gateway para omitir query strings no retorno do Google e registre eventos sem senhas, códigos OAuth, cookies ou URLs de confirmação. Monitore falhas de entrega, limitação e alertas de autenticação.

Configure a retenção do Firestore para os documentos vencidos de registro, recuperação, login Google e exclusão. Use o campo `expires_at` nas respectivas coleções do SportLife. A aplicação rejeita registros vencidos. A tarefa programada mantém a retenção limitada em períodos de pouco uso.

Para reverter uma liberação, volte à compilação anterior em homologação primeiro. Preserve as tabelas e contas existentes. Confirme a compatibilidade com os perfis e modos de login que já foram usados antes de trocar o runtime.
