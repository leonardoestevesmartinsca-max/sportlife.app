# Manual de marca do SportLife

A referência oficial para o app é o Brand Kit V1.0 de novembro de 2026 enviado pelo proprietário. Ele contém as pranchas “Nova Versão da Marca”, “Sistema de Variantes de Cor” e “Favicon / App Icon”. O símbolo desta versão é o **S integrado a um traçado de pulso**.

## Cores

| Cor | Valor | Aplicação |
| --- | --- | --- |
| Preto-meia-noite | `#0A0A0A` | Base escura e fundo dos ícones instaláveis |
| Branco-puro | `#FFFFFF` | Texto, superfícies claras e assinatura sobre a base escura |
| Verde-limão | `#C6F432` | Símbolo e acentos de interação |

No app, use a proporção de referência 60/30/10 nessa ordem e os tokens de `src/tokens.css`. Nas assinaturas, preserve as cores exatas, a proporção e o contraste apropriado ao fundo.

## Assinaturas e proteção

- [Assinatura horizontal em fundo escuro](../src/assets/brand-horizontal.svg) e [em fundo claro](../src/assets/brand-horizontal-light.svg). Use na navegação, nos cabeçalhos do app e nas interfaces. No cabeçalho móvel, reduza a assinatura inteira, com o símbolo e o nome.
- [Assinatura empilhada](../src/assets/brand-stacked.svg). Use em capas e peças principais com espaço para a composição.
- [Wordmark](../src/assets/brand-wordmark.svg). Use em peças textuais e espaços reduzidos previstos no manual.
- [Monocromática preta](../src/assets/brand-horizontal-black.svg) para fundo claro e [monocromática branca](../src/assets/brand-horizontal-white.svg) para fundo escuro.
- [Símbolo](../src/assets/brand-symbol.svg). A altura do símbolo define a área de proteção mínima ao redor da assinatura que o utiliza. Preserve a escala proporcional ao posicionar a marca e mantenha textos e botões fora dessa área.

O símbolo foi vetorizado a partir das pranchas fornecidas. O lettering em curvas reaproveita o wordmark do projeto. As assinaturas utilizam preenchimentos sólidos e não dependem de fontes instaladas.

## Favicon e ícone do app

Os ícones em `public/assets/` usam o S verde-limão sobre preto-meia-noite. Há arquivos PNG de 16, 32, 48, 64, 128, 256 e 512 px para a escala de ícones, com pulso simplificado no favicon de 16 px. O app instalado usa os ícones de 192 e 512 px do manifesto PWA, a versão com área segura para máscaras do Android e o ícone de 180 px para iOS. O sistema aplica o arredondamento do ícone.
