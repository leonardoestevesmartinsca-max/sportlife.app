# Saúde do SportLife

A aba Saúde reúne check-in, histórico e privacidade. Em `/wellness`, a demonstração usa registros locais do navegador. Na conta autenticada, `/account/wellness` usa a API e o Cloud Firestore. O app diferencia os dois ambientes na tela de consentimento.

## Configurar o ambiente autenticado

Use `ALLOW_DEMO_HEALTH=true` no backend de desenvolvimento, com dados de teste. Use um projeto de teste ou o emulador conforme o [guia do Firestore](firestore.md).

O consentimento `health-v2` é separado dos demais propósitos. Ele cobre registros de sono, humor e dor e o uso de hidratação e corridas verificadas para a análise pessoal. Registros anteriores são preservados após a renovação do consentimento. O titular pode exportar, excluir ou revogar, inclusive se o serviço estiver configurado para aceitar somente leituras. A revogação remove sono, humor e dor e bloqueia gravações novas. A hidratação já existente é independente. As rotas pessoais usam a sessão do titular, devolvem `Cache-Control: no-store` e não são acessíveis pelo Admin.

## Como o app calcula os indicadores

- O relógio compara horário de dormir e despertar, incluindo o cruzamento da meia-noite. Sem entrada válida em ambos os campos, o app não produz uma duração.
- O índice estimado vai de 0 a 100. A meta de sono vale até 45 pontos, a sensação ao acordar até 10, o humor até 15, a ausência de dor até 20 e a hidratação registrada até 10. São necessários sono, humor e dor no mesmo dia. Sono abaixo da meta ou dor leve limita o índice a 74. Menos de 5 h, dor moderada ou maior e dor persistente limitam o índice a 49. Dor ≥ 8 e sinais críticos têm prioridade sobre a pontuação.
- O aviso de apoio emocional aparece após três registros consecutivos na opção Mal. O aviso de persistência considera oito dias seguidos para a mesma região e um lado compatível.
- A dívida semanal soma as diferenças positivas entre a meta e as noites registradas. Dias sem registro ficam em branco nos gráficos. A comparação de corrida com GPS soma a distância por dia e exige ao menos dois dias de treino em cada faixa de sono. O resultado é uma comparação descritiva.
- A preferência de ilustração fica salva na conta ou no navegador. O perfil anterior não tinha gênero cadastrado. A aba permite escolher os modelos feminino e masculino, com uma ilustração padrão na ausência de escolha.

## API

| Método e caminho | Finalidade |
|---|---|
| GET /api/wellness/overview?month=AAAA-MM | Retorna configuração, hidratação, estado de consentimento e dados pessoais dos últimos 30 dias mais o mês solicitado. |
| PATCH /api/wellness/records/:day | Grava uma ou mais seções associadas à data local do check-in. Exige consentimento vigente. |
| PATCH /api/wellness/preferences | Configura meta de sono em minutos, meta de água em mililitros e ilustração do mapa. |
| GET /api/wellness/export | Exporta os registros do titular em JSON. |
| DELETE /api/wellness/records | Exclui sono, humor e dor do titular. |
| POST /api/consents | Aceita ou revoga o propósito `health_processing` na versão `health-v2`. |

A suíte `npm run test:integration` verifica as rotas no emulador do Firestore. Esta versão entrega um cálculo de bem-estar heurístico. A validação clínica e o tratamento de retenção em backups pertencem à homologação de produção.
