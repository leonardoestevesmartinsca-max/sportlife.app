# Redesign do Feed da Comunidade

A fonte canônica do GitHub é fonte/. Os arquivos na raiz usados pelo Pages vêm de npm run build:pages. A versão continua 1.0.0. A entrega mantém os IDs, coleções e links antigos. Não há migração de documentos nem serviços adicionais.

## Consultas e cotas

A primeira página tem até 12 publicações remotas. O cliente abre fluxos de consulta por coleção e autor, com lotes de quatro e cursor published/document ID. Em cada página, mescla os fluxos preservando a ordem e busca novamente somente quando consome o lote de um fluxo. O recorte padrão inclui a própria conta e uma seleção de 11 perfis. A abertura de um perfil ou link identifica o autor diretamente.

No desenho anterior, o Feed mantinha um listener para o diretório e até dois listeners de publicações por atleta elegível. Cada expansão trocava o limite do listener e podia reler as páginas anteriores. Agora, o recorte padrão tem até 24 consultas iniciais de publicações (quatro documentos por consulta), além dos lotes adicionais necessários caso os itens mais recentes estejam concentrados em poucos perfis. A contagem de curtidas e comentários é atualizada quando o usuário abre os comentários ou confirma uma ação. A visibilidade de cada publicação em tela é revalidada pelo Firestore. Os números acima são limites de consultas e documentos retornados, não métricas faturadas. Dependências de regras, reconexão e outros módulos também consomem cota. A instrumentação com 20, 100 e 500 atletas no Firebase Console permanece pendente.

Explorar consulta uma amostra de até 50 perfis. A busca de publicações usa até dez desses perfis públicos. Seguidores aprovados continuam habilitados por autor. Não há timeline global, filtro dedicado Seguindo nem migração de mídias.

## Homologação e publicação

1. Compare o arquivo firestore.rules do PR com a versão ativa do projeto e guarde a versão ativa para reversão. Publique as regras completas. As mudanças mantêm a leitura de fotos legadas, limitam fotos novas a WebP de até 195 KiB e permitem a checagem da própria publicação antes de um reenvio.
2. Confira que os índices de athlete e published de sportlife_messages e sportlife_feed existem e estão ativos. O manifesto já contém ambos. Os índices não mudaram neste PR.
3. Homologue com contas distintas para confirmar Feed, privacidade, bloqueios, comentários, links antigos, imagens e funcionamento após voltar da navegação. Faça o merge apenas após o aceite visual e operacional.
4. Monitore cotas de leituras e gravações e erros de permissão. Para reverter, use um commit de reversão da camada de frontend. Reaplique a política anterior somente se necessário, preservando todos os dados criados.

Os testes automatizados do projeto, os fluxos de autorização e paginação no emulador e o compositor em Chromium nas larguras 320, 360, 390, 430, 768 e 1280 foram executados. Safari/iOS físico, Android físico e duas contas em homologação online ainda aguardam validação.
