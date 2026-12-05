# SportLife

O SportLife tem uma demonstração web responsiva em pt-BR e uma API de desenvolvimento com PostgreSQL. A demonstração abre com uma atleta fictícia e permite explorar os módulos, gravar com GPS em primeiro plano ou sem trajeto e editar registros. O GPS do aparelho desenha o percurso sobre o mapa e o histórico reabre o trajeto salvo. Se a imagem falhar, o SportLife tenta exibir o mapa de ruas e mantém o traçado capturado. Os dados da demonstração ficam no navegador. A área de conta, acessível em `/login` com a API local, usa banco e sessões próprios.

No celular, abra o SportLife em HTTPS e use a opção do navegador para instalá-lo ou adicioná-lo à tela inicial. Ao iniciar um treino com GPS, o SportLife reaproveita a autorização de localização que o navegador ou aparelho guardou. Durante a gravação, o mapa ocupa a tela e o rodapé mostra pace, distância, tempo ativo e calorias estimadas. A estimativa usa a modalidade, a velocidade dos trechos em movimento e o peso privado do perfil. Quando o peso não está cadastrado, a estimativa aparece como indisponível. [Adult Compendium of Physical Activities](https://pacompendium.com/)

A referência oficial de identidade visual está no [Manual de marca do SportLife](docs/marca.md).

## Executar

Use Node.js 24 LTS, npm, `tar` e Docker com Compose. Em um terminal no projeto, execute:

```sh
npm ci
npm run dev
```

O Vite imprime a URL local da demonstração. Caso precise acessar o servidor de outro dispositivo na rede, inicie explicitamente com `npm run dev -- --host 0.0.0.0`. A compilação gera também `dist/SportLife.html`, um arquivo para abrir diretamente no navegador. A cópia portátil mantém os dados no navegador e permite gravar treinos sem trajeto. Para usar contas e dados no servidor, copie `.env.example` para `.env` e preencha `POSTGRES_PASSWORD` e a `DATABASE_URL` correspondente. Use uma credencial exclusiva de desenvolvimento ou a credencial vigente do seu volume local.

```sh
docker compose up -d db
npm run build
npm run api
```

Abra `http://localhost:8788/login`. As migrações rodam no primeiro provisionamento do volume. Para dados existentes, consulte o guia do Admin antes de aplicar a migração 007, que requer recadastro da equipe. A área de conta registra treinos com GPS, treinos manuais e hidratação no servidor. A versão publicada em Sites contém a demonstração estática. [Migração de administradores](docs/admin.md#migração-de-administradores-existentes)

## Publicar a interface web

Para o GitHub Pages em `/sportlife.app/`, envie o projeto completo ao repositório e selecione **Settings → Pages → Source → GitHub Actions**. O fluxo em `.github/workflows/pages.yml` compila a interface com o prefixo do repositório e publica a pasta `dist`. A aba Actions permite executar o fluxo manualmente após configurar Pages.

Para o Firebase Hosting em um domínio próprio ou na raiz de um domínio Firebase, execute `npm ci` e `npm run build` sem definir `SPORTLIFE_BASE`. Com a CLI do Firebase autenticada, execute `firebase deploy --only hosting --project ID_DO_PROJETO`. O arquivo `firebase.json` aponta para `dist`. O arquivo `dist/SportLife.html` abre a demonstração também por download e usa rotas com `#`.

A demonstração armazena os treinos no navegador. Contas e sincronização dependem da API e do PostgreSQL descritos acima. A publicação estática cobre a interface.

## Imagens de satélite

A gravação e o histórico usam **MapLibre GL JS** com o estilo **Mapbox Satellite v9** pela **Static Tiles API**. Defina `VITE_MAPBOX_PUBLIC_TOKEN` em `.env.local` ou nas variáveis de compilação. Use somente um token público `pk.` da conta responsável pelo app. Em produção, configure um token dedicado e restrinja as URLs ao domínio do SportLife. [API](https://docs.mapbox.com/api/maps/static-tiles/) · [Tokens](https://docs.mapbox.com/accounts/guides/tokens/)

Para avaliação sem cartão, o Mapbox oferece acesso de demonstração com limites. A Static Tiles API tem limite de 20 mil solicitações no acesso de demonstração. A conta padrão exige método de pagamento e cobra pelo consumo acima da faixa gratuita. [Acesso de demonstração](https://docs.mapbox.com/accounts/guides/demo-access/) · [Faixas e preços](https://www.mapbox.com/pricing)

Até configurar o token ou se a API ficar indisponível, o app usa **EOxCloudless Sentinel‑2**. O mapa de ruas segue disponível. O percurso fica salvo conforme o modo de uso do SportLife.


## Verificar

```sh
npm test
npm run build
npm run security:check
npm run test:integration
```

Defina `SPORTLIFE_TEST_DATABASE_URL` com um banco descartável e todas as migrações. Os testes de integração criam contas sintéticas temporárias e as removem ao concluir.

- [Cobertura da especificação e decisões de liberação](docs/entrega.md)
- [API de desenvolvimento](docs/api.md)
- [Agenda e lembretes Web Push](docs/agenda-push.md)
- [Acesso ao SportLife Premium](docs/premium.md)
- [Operação e publicação](docs/operacao.md)
- [Configurar login, Google e e-mails de conta](docs/autenticacao.md)
- [Origem dos ativos e dados de exemplo](docs/fontes.md)

## SportLife Admin

O painel usa PostgreSQL e identidade administrativa própria com MFA, permissões por perfil, sessão isolada e auditoria. O guia cobre a migração 007, os convites e a configuração da origem privada. [Guia do SportLife Admin](docs/admin.md)

A aba [Saúde](docs/saude.md) documenta check-ins, prontidão, histórico e consentimento.
