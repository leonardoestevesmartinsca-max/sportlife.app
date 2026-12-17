# Auditoria e refinamento do SportLife

## Escopo e diagnóstico

A referência foi o estado local da branch `security/project-aegis`, incluindo as alterações preexistentes. O projeto usa React, TypeScript e Vite para a PWA e o painel Admin, Express para as APIs e PostgreSQL para os dados de conta. A demonstração estática guarda seus registros no navegador. As integrações incluem MapLibre com imagens de satélite, login com Google, e-mail e Web Push.

O [manual de marca](marca.md) orientou a revisão. A inspeção cobriu os componentes, as rotas públicas e privadas, os estados de carregamento, erro e ausência de dados, os contratos usados pelas telas e as ferramentas de verificação do repositório. A prioridade considerou o impacto na tarefa do usuário, o risco de regressão e a frequência de exposição.

| Prioridade | Achado | Correção |
| --- | --- | --- |
| Alta | O Escape podia fechar o diálogo nativo enquanto a operação ainda impedia o fechamento na aplicação. | O Escape agora passa pelo mesmo controle de fechamento usado pelas outras ações. O foco retorna ao controle que abriu a janela quando ela fecha. |
| Média | A edição de uma sessão omitia falhas ao buscar treinos vinculáveis. | A Agenda informa a falha no campo correspondente e permite salvar com o vínculo existente. |
| Média | O Perfil mostrava `Atleta Free` também para contas com Premium e o catálogo de medalhas usava o total fixo de 84. | Cabeçalho e Perfil usam o estado de acesso existente. O catálogo calcula o total a partir dos níveis disponíveis. |
| Média | Ações repetidas da Agenda e alguns dados do gráfico eram difíceis de identificar com tecnologias assistivas. | Ações anunciam a sessão e o horário. O gráfico tem um resumo por dia e o campo de peso associa sua própria descrição. |
| Média | O feed de um clube podia ficar sem conteúdo nem mensagem quando todas as publicações visíveis eram de autores bloqueados. | O mesmo filtro decide o conteúdo exibido e o estado vazio. |
| Baixa | Subtítulos genéricos, inconsistência de termos e uma indicação de treino inexistente nos dados de exemplo. | Revisão de textos em português, uso de `Pace` e dos nomes dos planos, estados vazios por contexto e aviso de exemplo coerente com a Agenda inicial. |
| Baixa | Os filtros da Saúde duplicavam a lógica dos filtros do app. O gráfico calculava a data de cada treino para cada barra. | A Saúde reaproveita o componente de filtros com seu estilo atual. O gráfico soma os treinos em uma passagem e reaproveita formatadores de data. |
| Baixa | Os testes do satélite assumiam a ausência de configuração local e falhavam com um token Mapbox configurado. | Os testes de fallback fixam a condição a validar e restauram o ambiente após cada execução. |

## Alterações

- Estrutura visual, CSS, tokens, fontes, logotipo, imagens, ícones instaláveis e navegação foram preservados. A revisão de UX atuou em textos, nomes acessíveis, foco, feedback e estados vazios.
- [Componentes compartilhados](../src/ui.tsx), [controles de Saúde](../src/health/controls.tsx) e [diálogos do Admin](../src/admin/ui.tsx). Padronização de filtros, descrições de campos e comportamento dos modais.
- [Início](../src/dashboard.tsx), [Histórico e gravação](../src/workout.tsx), [navegação](../src/main.tsx), [Perfil, medalhas e planos](../src/athlete.tsx). Métricas, termos e rótulos acessíveis revisados.
- [Agenda](../src/schedule-page.tsx), [lembretes](../src/schedule-push.tsx), [Saúde](../src/health/page.tsx) e [check-in](../src/health/editor.tsx). Mensagens operacionais mais precisas e tratamento de erro na lista de treinos.
- [Conta](../src/account.tsx), [autenticação](../src/auth.tsx), [entrada do Admin](../src/admin/main.tsx), [rotinas e nutrição](../src/routine.tsx), [comunidade](../src/social.tsx), [dados de exemplo](../src/model.ts) e [estado local](../src/store.tsx). Ajustes de redação e consistência, com dados de exemplo revisados para novas inicializações.
- [Testes de interface móvel](../tests/mobile.test.tsx), [Agenda](../tests/schedule.test.tsx) e [satélite](../tests/satellite-map.test.tsx). Regressões para Escape e falha de busca, além do isolamento do cenário de fallback.
- [Diretrizes permanentes](../AGENTS.md). Registro das regras de marca, redação, implementação e validação.

## Verificação

| Verificação | Resultado |
| --- | --- |
| `npm test` | 104 testes antes e 106 depois, todos aprovados nas execuções comparáveis. |
| `npm run test:integration` | 10 antes e 10 depois em instâncias descartáveis do PostgreSQL 16 com as migrações existentes. |
| `npm run build` e `npm run admin:build` | Compilação da PWA, do arquivo portátil e do Admin aprovada. O alerta de tamanho do módulo de mapas já existia. |
| `tsc --noEmit --noUnusedLocals --noUnusedParameters` | 13 diagnósticos de imports não usados antes, nenhum depois. |
| Lint e análise estática | O projeto não define script de lint. As verificações de fonte e a análise estática existentes passaram. |
| `npm audit` | Zero vulnerabilidades reportadas pelo npm para o lockfile consultado. |
| Navegador | 32 rotas comparadas em 320×740, 390×844, 768×1024, 844×390 e 1440×900 no Chromium. As 320 renderizações da comparação não apresentaram rolagem horizontal indevida nem erro de renderização. |
| Fluxo da Agenda no Chromium | Navegação mensal, Escape e retorno de foco, criação, persistência após recarga, edição e cancelamento aprovados. |
| Identidade e compatibilidade | Inspeção visual antes e depois e comparação por SHA-256 de 75 arquivos, incluindo CSS, ativos oficiais, backend, scripts e configurações de build. |

## Limites e manutenção

- As alterações estão no repositório local. A comparação usou builds isolados, dados de teste e emulação de tamanhos de tela. Safari no iOS, Chrome no Android em aparelho físico e serviços externos em produção ficaram fora desta rodada.
- O aviso de exemplo da Agenda foi corrigido na inicialização. Instalações que já tenham dados da demonstração preservam os registros armazenados.
- A redução do tamanho do módulo de mapas merece uma avaliação separada, com testes de GPS, satélite, fallback e versão portátil, antes de mexer no empacotamento. Alterações visuais e mudanças em contratos ou integrações exigem autorização específica.
- Use os cenários da Agenda, as larguras comparadas e a verificação de imports na revisão de mudanças futuras. Confirme textos comerciais e estados vazios com os dados que cada tela realmente usa.
