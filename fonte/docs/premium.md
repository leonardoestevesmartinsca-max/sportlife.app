# Acesso ao SportLife Premium

Os catálogos de treino e nutrição são entregues pela API às contas autorizadas. O servidor também valida o acesso ao adicionar um plano de treino em lote, consultar o arquivo mensal ou carregar o histórico e as análises de saúde. A Agenda manual, o registro e histórico básico de treinos, os clubes, a comunidade e a hidratação ficam disponíveis no plano Gratuito. Consentimento, avisos de saúde e controles para consultar, exportar e excluir os próprios dados ficam fora da assinatura.

## Ativação

1. Hospede o Express com [Cloud Firestore](firestore.md). Sirva a aplicação e `/api/*` na mesma origem HTTPS. Inicie o painel administrativo para provisionar os planos iniciais. Preserve a autenticação e o cache privado da API.
2. Confirme no cadastro autenticado o UUID da conta SportLife do titular, por exemplo, pelo `user_id` de `GET /api/profile` na própria conta ou pelo cadastro correspondente no painel autorizado. Configure `SPORTLIFE_OWNER_ATHLETE_ID` só no ambiente do servidor. O acesso do titular exige sessão válida e o UUID exato. Alterar ou remover a variável revoga a exceção na próxima inicialização. O vínculo não concede privilégios administrativos.
3. Para concessões temporárias, use o benefício `premium_access` no painel administrativo e informe a validade. A API verifica a validade a cada operação protegida. A concessão não dispara cobrança.
4. Confira em homologação, com contas sintéticas, a tela de cada plano, receitas, treino, histórico de saúde, hidratação gratuita, expiração de cortesia e o preço. Confirme o acesso do titular antes de publicar os bloqueios na versão usada pelo público.

A oferta definida é de R$ 4,90 por mês durante a promoção e R$ 19,90 por mês no preço normal. A aquisição pela página pública depende de uma integração de pagamento. Até lá, os preços são informativos e o acesso pode ser concedido pelo painel quando a API estiver ativa.
