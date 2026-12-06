# Responsividade mobile do SportLife

## Auditoria inicial

O SportLife usa uma PWA em React, TypeScript, React Router e Vite, com tema em tokens CSS. O painel administrativo tem sua própria entrada web. O app também gera um HTML portátil com navegação por hash. A gravação geográfica usa MapLibre e mantém o traçado separado das imagens do provedor. As APIs Express e o PostgreSQL fornecem as funções autenticadas. A revisão começou no commit `561b9af`, com árvore de trabalho limpa.

| Área revisada | Problema encontrado | Ajuste entregue |
| --- | --- | --- |
| Navegação, menu e início | A ação central era maior que a linha da grade da barra inferior. O retorno descartava a posição de rolagem. | Barra com espaço para o botão central, alvos de toque maiores, menu com rolagem própria e restauração de posição ao voltar. |
| Gravação de treino, histórico e recordes | Métricas e controles competiam por espaço em largura reduzida. O motor do mapa fazia parte da entrada inicial. | Dock do GPS com quatro métricas em grade adaptativa, controles com áreas de toque maiores e carregamento do mapa sob demanda. Mantido o traçado durante o carregamento e na falha do módulo. |
| Conta, login, cadastro, recuperação e perfil | Cabeçalhos de conta e modais usavam medidas que não consideravam todos os recortes. Campos do painel podiam induzir zoom no iOS. | Insets no topo, nas laterais e no rodapé. Campos de 16 px ou mais, teclados de e-mail, decimal e numérico nos campos aplicáveis. Modais deslocam para o viewport visível quando o teclado ocupa a tela. |
| Saúde e hidratação | Abas, etapas do check-in, grades de histórico e mapa corporal variavam pouco com o espaço disponível. | Abas quebram linha, escalas e gráficos usam colunas fluidas, os passos se reorganizam em telas estreitas e controles recebem espaço de toque. |
| Comunidade, clubes, desafios, notificações, perfil, metas e medalhas | Ações inline, nomes extensos e badges podiam comprimir o conteúdo. Imagens abaixo da dobra eram carregadas de imediato. | Cabeçalhos, listas, filtros e ações quebram linha. Imagens de publicações e clubes carregam sob demanda e têm espaço reservado. |
| Receitas, planos alimentares, compras, planos de treino, agenda, salvos, alongamento e assinatura | Colunas fixas e ações lado a lado competiam com valores e títulos em larguras pequenas. | Grades de uma coluna como base, formulários que criam colunas conforme o espaço disponível e ações sem largura intrínseca excessiva. |
| Painel administrativo | Tabelas largas exigiam arrastar para comparar campos e alcançar ações. Topo, login e diálogos tinham espaçamento parcial para áreas seguras. | Linhas empilhadas com rótulos visíveis em telas compactas, semântica de tabela explícita, controles maiores e espaço seguro no painel e no login. |
| Carregamento, ausência de dados, mensagens e modais | O esqueleto inicial não reservava áreas seguras. Mensagens e formas fixas podiam interferir em telas pequenas. | Skeletons, mensagens e diálogo usam largura fluida. Janelas têm nome acessível, botão de fechar e restauração de foco. Preferências de redução de movimento e ampliação de texto do navegador são respeitadas. |

## Compatibilidade e acessibilidade

As áreas seguras utilizam `env(safe-area-inset-*)`. A altura dinâmica utiliza `100dvh` com fallback `100vh`. A integração com `VisualViewport` atua quando um campo editável tem foco e a área visível diminui, preservando a ampliação por gesto. Sem a API, os formulários continuam roláveis e os diálogos usam as unidades CSS disponíveis. Os controles principais miram 48 px CSS. No mapa corporal, os pontos anatômicos mais próximos mantêm indicação visual compacta e o seletor de região oferece a alternativa de toque e teclado.

## Performance

O JavaScript inicial da web passou de aproximadamente **407 kB para 112 kB gzip**. A economia de cerca de 72% é no pacote inicial compilado. O motor MapLibre e seus estilos são carregados quando uma tela precisa do mapa. O service worker continua preparando os ativos locais em segundo plano para uso offline após a instalação. O HTML portátil é compilado em um único arquivo, com hash CSP do script e com o worker incorporado. As medidas de bytes compilados não incluem o tempo de abertura em redes móveis, WebGL ou tiles externos.

## Validação e limitações

- Passaram 89 testes automatizados em nove arquivos. A matriz de larguras de 320, 360, 375, 390, 393, 412, 414, 430, 440 e 480 px e a rotação foram exercitadas no DOM simulado para navegação e presença dos controles. Os testes exercitaram 34 rotas da PWA, nove módulos administrativos, teclado simulado, retorno de foco e de rolagem, login e cadastro. O DOM simulado não calcula geometria visual.
- Passaram os cinco testes de integração com PostgreSQL isolado e contas sintéticas. O build web, o HTML portátil, o build do painel, a checagem TypeScript e as verificações de segurança do repositório foram aprovados.
- A prévia gerenciada do Sites não conseguiu abrir a porta local. O navegador bloqueou a abertura direta do HTML portátil por URL de arquivo. Rolagem horizontal visual, sobreposições, teclado nativo, VoiceOver, TalkBack, WebViews e GPS com tiles externos ainda precisam de validação em navegador ou aparelho de teste.
- Após disponibilizar um ambiente de homologação, repetir o roteiro em Safari no iOS e Chrome no Android, incluindo retrato e paisagem, texto ampliado, telas com recorte, teclado aberto em formulário longo, GPS ativo e acesso offline após instalação.

## Arquivos

- Layout, entradas e controles compartilhados em `index.html`, `src/main.tsx`, `src/mobile.ts`, `src/mobile.css`, `src/style.css`, `src/ui.tsx` e `src/skeleton.css`.
- Fluxos do atleta em `src/athlete.tsx`, `src/account.tsx`, `src/dashboard.tsx`, `src/health/page.tsx`, `src/health/style.css`, `src/social.tsx`, `src/workout.tsx`, `src/satellite-map.tsx`, `src/workout-map.tsx` e `src/map-preview.tsx`.
- Painel em `src/admin/main.tsx`, `src/admin/modules.tsx`, `src/admin/ui.tsx` e `src/admin/style.css`.
- Entrega e testes em `package.json`, `public/sw.js`, `scripts/build-portable.mjs`, `tests/mobile.test.tsx`, `tests/mobile-routes.test.tsx` e `tests/workout-gps.test.tsx`.

A atualização usa os mesmos contratos de API, tecnologia de persistência, dependências diretas e ativos de marca.
