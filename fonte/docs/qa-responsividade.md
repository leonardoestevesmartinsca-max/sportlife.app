# Revisão de responsividade e modalidades

## Cobertura

Varredura do app web em Chromium via Playwright, com perfis de telefone, toque emulado e larguras 320, 390, 412 e 740 (paisagem). Foram verificadas 33 rotas, incluindo dados de exemplo e caminhos de entrada, com respostas controladas para catálogos que normalmente exigem autenticação. A varredura inspecionou erros de JavaScript, fallback de erro, imagens carregadas com falha e conteúdo que ultrapassava cartão ou viewport.

A suíte automatizada cobre também seletor de modalidades, gravação GPS simulada, pausa e retomada, estado pendente, navegação, nutrição, agenda e perfil. Os ícones esportivos são vetores Lucide e vetores próprios da mesma família, com rótulos textuais preservados. O feed mostra o vetor da modalidade e os exercícios de alongamento usam ícones relativos ao movimento.

## Ajustes

- Voltar visível e acionável na preparação da gravação, inclusive com toque.
- Estado de carregamento e tentativa local em links de clubes, evitando informar indisponibilidade antes da resposta.
- Contenção de nomes longos, quebra de textos e melhor separação entre rótulos e ações em Saúde, Feed, Perfil e Nutrição.
- Elementos decorativos dos exercícios ocultos de tecnologias assistivas. Os nomes dos exercícios permanecem como texto.

## Limites

Emulação Chromium verifica dimensões e toque, mas não reproduz Safari/WebKit, nem sensores ou permissões em aparelhos físicos. Dados de QA não foram inseridos em produção. Nenhuma regra, índice ou integração do Firebase foi alterada.
