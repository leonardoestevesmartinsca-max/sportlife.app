# SL-07 | Decisão antes da integração

Critério do teste 1.0.0+build.001 para o Brasil. Somente mapa de ruas online, em escala de teste. Exigir uso comercial permitido, sem cartão e sem cobrança automática. Sem prova dessas condições para o serviço de imagens, a fonte fica excluída. Créditos de uma captura ou licença de um conjunto de dados não autorizam acesso a servidores de terceiros.

| Fonte e referência | Uso comercial e créditos | Cota, cartão e cobrança automática | Decisão |
|---|---|---|---|
| [OpenStreetMap](https://www.openstreetmap.org/copyright) e [servidor padrão OSMF](https://operations.osmfoundation.org/policies/tiles/) | ODbL permite uso comercial com atribuição. Mostrar © OpenStreetMap contributors com link. | Sem chave, cartão ou cobrança automática. Sem franquia numérica garantida ou SLA. Uso interativo moderado sujeito a bloqueio. | Usar só ruas em HTTPS com Referer de origem, cache HTTP normal, sem pré-busca ou download offline. Reavaliar antes de crescer. |
| [Mapbox Satellite](https://www.mapbox.com/pricing) | Comercial sob contrato e atribuições de marca e fornecedores | Franquias e excedentes variáveis, sem garantia de custo zero permanente | Excluído |
| [EOX Sentinel-2](https://cloudless.eox.at/) | As licenças dependem da edição. Atribuição EOX e Copernicus. Sem confirmação da hospedagem comercial gratuita aplicável. | Cota, cartão e ausência de cobrança comercial não garantidos | Excluído |
| [Maxar](https://www.maxar.com/) | Imagens sob licença e créditos do fornecedor | Sem cota comercial confirmada sem cartão e sem cobrança | Excluído |
| [Intermap](https://www.intermap.com/) | Relevo licenciado, não é mapa base. Crédito conforme contrato | Sem franquia comercial gratuita confirmada ou garantia de ausência de cobrança | Excluído |
| [EarthEnv](https://www.earthenv.org/) | Dados ambientais, termos por produto, citar os autores | Nenhum serviço de ruas ou satélite comercial sem cobrança e cartão comprovado | Excluído |
| [ESA WorldCover](https://esa-worldcover.org/en/data-access) | Cobertura do solo CC BY 4.0 com crédito ao consórcio, não é fotografia | Download aberto não comprova franquia de tiles comerciais sem cartão ou cobrança | Excluído |

MapLibre GL JS permanece como renderizador. A OSMF recebe endereço IP e região consultada, não recebe o registro do treino. O traçado vetorial e o GPS independem das imagens. Sem provedor de satélite elegível confirmado. Aguardando decisão de produto.
