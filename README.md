# SportLife no GitHub Pages

Use Node 24, execute `npm ci` e depois `npm run build:pages`. Publique o conteúdo de `pages-dist/` na raiz do GitHub Pages, com o index.html junto de assets/. Para instalar a PWA, abra o endereço HTTPS do Pages. A versão portátil SportLife.html é uma demonstração independente.

A versão Pages usa Firebase Authentication por e-mail, confirmação de endereço e recuperação de senha. Cada atleta tem documentos privados em `sportlife_private_v1/{uid}/entries`. A sincronização começa após a verificação de e-mail. Os dados de exemplo do navegador ficam separados. No mesmo registro, a última gravação prevalece. Em dispositivo compartilhado, saia da conta e limpe os dados do site para remover o cache local.

A versão Pages mantém registros pessoais e não publica informações entre atletas. Contas do servidor Express têm autenticação e armazenamento próprios. A administração, assinatura Premium, notificações agendadas e serviços compartilhados precisam do servidor. Não use suas credenciais administrativas no aplicativo web. O JSON de inicialização contém apenas configuração pública do SDK.

## Edição com servidor Express

# SportLife

O SportLife tem uma demonstração web responsiva em pt-BR e uma API Express com Cloud Firestore. A demonstração abre com uma atleta fictícia e permite explorar os módulos, gravar com GPS em primeiro plano ou sem trajeto e editar registros. O GPS do aparelho desenha o percurso sobre o mapa e o histórico reabre o trajeto salvo. Se a imagem falhar, o SportLife tenta exibir o mapa de ruas e mantém o traçado capturado. Os dados da demonstração ficam no navegador. A área de conta, acessível em `/login` com a API local, usa banco e sessões próprios.

No celular, abra o SportLife em HTTPS e use a opção do navegador para instalá-lo ou adicioná-lo à tela inicial. Ao iniciar um treino com GPS, o SportLife reaproveita a autorização de localização que o navegador ou aparelho guardou. Durante a gravação, o mapa ocupa a tela e o rodapé mostra pace, distância, tempo ativo e calorias estimadas. A estimativa usa a modalidade, a velocidade dos trechos em movimento e o peso privado do perfil. Quando o peso não está cadastrado, a estimativa aparece como indisponível. [Adult Compendium of Physical Activities](https://pacompendium.com/)

A referência oficial de identidade visual está no [Manual de marca do SportLife](docs/marca.md).

## Executar

Use Node.js 24 LTS, npm e `tar`. Para desenvolver a API localmente, use Java 21 e o emulador do Firestore. Em um terminal no projeto, execute:

```sh
npm ci
npm run dev
```

O Vite imprime a URL local da demonstração. Caso precise acessar o servidor de outro dispositivo na rede, inicie explicitamente com `npm run dev -- --host 0.0.0.0`. A compilação gera também `dist/SportLife.html`, um arquivo para abrir diretamente no navegador. A cópia portátil mantém os dados no navegador e permite gravar treinos sem trajeto. Para usar contas e dados no servidor, copie `.env.example` para `.env` e configure `APP_ORIGIN=http://localhost:8788` e `FIRESTORE_EMULATOR_HOST=127.0.0.1:8180`.

```sh
npx firebase-tools@15.38.1 emulators:start --only firestore --project demo-sportlife
```

Em outro terminal, execute `npm run build` e `npm run api`. Abra `http://localhost:8788/login`. O [guia do Firestore](docs/firestore.md) cobre contas, credenciais e a transição de dados entre bancos.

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

Execute os testes de integração com `FIRESTORE_EMULATOR_HOST=127.0.0.1:8180` em um emulador descartável. As contas geradas pelos testes são sintéticas.

- [Cobertura da especificação e decisões de liberação](docs/entrega.md)
- [API de desenvolvimento](docs/api.md)
- [Agenda e lembretes Web Push](docs/agenda-push.md)
- [Acesso ao SportLife Premium](docs/premium.md)
- [Operação e publicação](docs/operacao.md)
- [Configurar login, Google e e-mails de conta](docs/autenticacao.md)
- [Origem dos ativos e dados de exemplo](docs/fontes.md)

## SportLife Admin

O painel usa o mesmo Cloud Firestore e mantém identidade administrativa própria, MFA, permissões por perfil, sessão isolada e auditoria. Configure o banco pelo guia do Firestore e a origem privada pelo guia administrativo. [Guia do SportLife Admin](docs/admin.md)

A aba [Saúde](docs/saude.md) documenta check-ins, prontidão, histórico e consentimento.
