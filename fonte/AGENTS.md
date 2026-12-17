# Diretrizes do SportLife

## Marca e interface

- Use o [manual de marca](docs/marca.md) como referência oficial. Preserve a assinatura, as proporções, a área de proteção, as variantes e os ícones do app.
- Use a paleta e os tokens existentes. Preto-meia-noite `#0A0A0A`, branco-puro `#FFFFFF` e verde-limão `#C6F432` seguem a proporção de referência 60/30/10.
- Reutilize a tipografia, os componentes e os padrões responsivos do app. Mudanças na identidade ou no design exigem autorização do proprietário.
- Mantenha ações primárias fáceis de encontrar e respeite foco visível, teclado, leitores de tela, áreas de toque e preferências de movimento.

## Textos e feedback

- Escreva em português brasileiro. Prefira verbos diretos para ações, termos consistentes entre telas e mensagens com a próxima ação quando houver falha.
- Use títulos e descrições que acrescentem informação. Evite frases promocionais genéricas, emojis decorativos, jargão e repetição. Preserve sinais necessários, o tom da marca e o conteúdo escrito pelos usuários.
- Identifique a demonstração e seus dados de exemplo. Descreva recursos, preços e estados de disponibilidade de acordo com a implementação.
- Diferencie carregamento, ausência de dados, erro e sucesso. Inclua nomes acessíveis específicos para ações que se repetem em listas.

## Código e validação

- Confira o estado do Git antes de editar e preserve alterações locais. Faça mudanças pequenas, reaproveite padrões existentes e remova código apenas após verificar os usos e a compatibilidade.
- Preserve rotas, regras de negócio, validações, permissões, integrações e contratos de dados. Mudanças em mecanismos críticos exigem autorização.
- Use mensagens de falha acionáveis. Preserve dados e operações em andamento quando uma etapa auxiliar falhar.
- Execute a compilação, a verificação de tipos e os testes existentes. Use o banco descartável nos testes de integração. Confira rotas afetadas em larguras compactas e amplas e registre o que foi verificado.
