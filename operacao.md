# Operação da demonstração

A distribuição estática usa o conteúdo de `dist/` criado por `npm run build`. Hospede em HTTPS para habilitar a localização do navegador. Configure o roteamento para entregar `index.html` em rotas do aplicativo desconhecidas. O service worker mantém o aplicativo e seus ativos disponíveis após a primeira carga. Nenhum endpoint de API é colocado no cache.

O ambiente atual usa [Cloud Firestore](firestore.md). O procedimento abaixo documenta a base PostgreSQL de origem para operações de transição.

O Compose local histórico exige `POSTGRES_PASSWORD` no ambiente e inicializa as migrações em um volume isolado. Em outro banco PostgreSQL limpo, aplique os arquivos de `backend/migrations/` em ordem com `psql -v ON_ERROR_STOP=1 -f` e uma identidade de migração. Use dados sintéticos de desenvolvimento. Na implantação autenticada, configure a identidade de runtime dedicada da API, que assume `sportlife_auth_service` para identidade e `sportlife_data` para dados do titular. Em HTTPS, preserve `COOKIE_SECURE=true` e configure `APP_ORIGIN` para a origem externa.

## Verificação de backup de desenvolvimento

1. Use `pg_dump -Fc` no banco de desenvolvimento. Se a restauração for para outro cluster, inclua também os papéis com `pg_dumpall --globals-only --no-role-passwords`. Armazene os artefatos em local de acesso restrito.
2. Use clientes compatíveis com a versão do servidor. Restaure os papéis antes do banco em um cluster separado. Crie um banco limpo e restaure com `pg_restore --exit-on-error --dbname=<banco-teste> <arquivo>`.
3. Configure a API para o banco restaurado e verifique saúde, conta, histórico, consentimento e isolamento de titulares. Compare contagens com o ambiente de origem.
4. Registre duração, tamanho, versão do banco e resultado.

Para desfazer uma alteração de frontend, reaplique a versão anterior de `dist/`. Para desfazer uma migração em desenvolvimento, restaure um backup anterior em banco separado e valide dados e compatibilidade antes de trocar a conexão. Produção ainda exige provisionamento separado, estratégia formal de retenção e restauração, alertas, monitoramento e homologação.
