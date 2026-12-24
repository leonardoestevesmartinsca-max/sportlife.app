# Catálogo de Nutrição

O catálogo aumentou de 8 para 38 receitas. As oito originais mantêm seus IDs e continuam compatíveis com os favoritos. A categoria Emagrecimento foi removida e a receita que a utilizava foi reclassificada como Pratos principais.

| Categoria | Total |
| --- | ---: |
| Café da manhã | 7 |
| Lanches | 5 |
| Pratos principais | 6 |
| Sucos | 10 |
| Vitaminas | 10 |

As 38 receitas têm título, categoria, ingredientes em gramas, porções, tempo e etapas. Os campos foram conferidos com testes automatizados. As receitas não foram preparadas em cozinha de teste. As imagens são ilustrações fotorrealistas produzidas especificamente para o SportLife com ImageGen, com uma composição por receita. Não são fotografias de preparos realizados. Os créditos dos 76 derivados WebP (320/640 px) são SportLife e OpenAI ImageGen. Não há fotografias de terceiros. Cada imagem foi revisada por correspondência visual com o título e os ingredientes.

O build estático usa o catálogo de leitura existente e publica as imagens em recipes/. A lista carrega a variante menor de cada imagem quando ela entra na área visível. Os arquivos de imagem não integram o pré-cache obrigatório do service worker. O Firestore e as regras atuais continuam responsáveis pelos dados da conta, incluindo favoritos e lista de compras. Nenhuma escrita no catálogo foi concedida a usuários. Não há novos índices, Storage, dependências ou serviços pagos. A seção nutricional legada continua disponível para receitas com composição cadastrada. Nenhum valor nutricional foi estimado para novos ingredientes sem dados de composição.

A segunda edição amplia o catálogo de 38 para 50 receitas. Inclui oito refeições e lanches, dois sucos e duas vitaminas. As 12 novas ilustrações também foram produzidas especificamente para o SportLife com ImageGen, com arquivos WebP em 320 e 640 px. Os IDs anteriores permanecem.
