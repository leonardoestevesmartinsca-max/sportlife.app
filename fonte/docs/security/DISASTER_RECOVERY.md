# Recuperação e continuidade

RTO e RPO são metas propostas para discussão operacional. Para o piloto autenticado, comece com RTO de 4 horas e RPO de 24 horas. Revise com dados de volume, janela de backup, necessidades de login e sensibilidade dos registros. O ambiente estático tem estratégia separada de reinstalação de artefatos.

## Procedimento de validação

1. Inventarie serviços, versões de migração e credenciais. Proteja chaves de TOTP em armazenamento separado e controlado.
2. Gere backup em canal autorizado e cifrado. Use clientes de backup e restauração compatíveis com a versão do destino. Inclua papéis, ACLs e o artefato do banco. Calcule o hash e teste acesso com a identidade de recuperação.
3. Restaure em PostgreSQL isolado. Compare schema, contagens, índices e permissões. Execute testes de login, administração, RLS, sessões e exportação com fixtures.
4. Meça duração e perda de dados frente às metas. Registre resultado, responsável e janela. Só depois trate o mecanismo como operacional.
5. Para rollback, compare versão do artefato, compatibilidade de migração e formato de hash. Prefira reverter mudanças aplicacionais pontuais que preservem leitura de scrypt-v2 e os papéis SQL atuais. Ensaie qualquer alteração de esquema em uma cópia.

Não conceda acesso de proprietário ao serviço para contornar incompatibilidade de rollback. Para uma falha em produção, mantenha a origem protegida, preserve dados recentes e coordene recuperação isolada antes de comutar tráfego.

## Ensaio local de 25/11/2026 UTC

O backup lógico sintético foi restaurado em um cluster PostgreSQL 16.16 separado. Primeiro foram restauradas as identidades e concessões sem credenciais. Em seguida foram verificados o SHA-256 do artefato, um registro sintético, 23 tabelas e 47 políticas. Os cinco testes de integração passaram no banco restaurado. A exportação do banco levou 106 ms e a restauração levou 424 ms, excluindo provisionamento do cluster, papéis e testes.

A primeira tentativa de restaurar papéis exigiu que a identidade bootstrap tivesse o mesmo nome do grantor original. O cliente disponível era 17.12 e emitiu a diretiva `transaction_timeout`, que foi retirada do SQL sintético para o servidor 16. Use cliente da mesma versão principal no exercício de staging. As medidas do ensaio local são independentes dos objetivos operacionais de RTO e RPO. Cifragem, retenção, agendamento e recuperação em ambiente representativo continuam pendentes.
