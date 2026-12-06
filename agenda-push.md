# Agenda e lembretes de atividades

A Agenda mensal lê as sessões individuais e as sessões adicionadas pelos planos de treino. A API, quando disponível e autenticada, salva as sessões no Cloud Firestore e as recupera em outros dispositivos. Os registros existentes deste navegador continuam disponíveis em modo local. A tela de uma conta oferece importação explícita desses registros.

As datas e horas são interpretadas no fuso IANA do perfil no momento do agendamento. A sessão guarda esse fuso para edições posteriores. A API rejeita horários locais inexistentes em mudanças de horário de verão. As datas selecionadas pelo usuário e os horários exibidos no calendário representam o compromisso no fuso em que ele foi agendado.

## Ativação em ambiente hospedado

1. Publique a interface e a API no mesmo domínio HTTPS. Encaminhe `/api/*` ao Express e sirva `/sw.js` na raiz. Verifique o login e a política de cache dos endpoints privados. A hospedagem estática executa o calendário local, mas precisa da API para sincronização e Web Push.
2. Configure o mesmo projeto e banco Firestore na API e no worker. Use credenciais ADC no runtime, conforme o [guia do Firestore](firestore.md).
3. Gere um par VAPID no ambiente autorizado com `npm exec -- web-push generate-vapid-keys --json`. Configure `PUSH_VAPID_PUBLIC_KEY` na API e no worker, e `PUSH_VAPID_PRIVATE_KEY` e `PUSH_VAPID_SUBJECT` (e-mail de contato no formato `mailto:`) apenas no worker. Guarde a chave privada e as credenciais no gerenciador de segredos do provedor. Ao trocar o par, quem já ativou os lembretes precisará renovar a inscrição.
4. Mantenha `npm run push:worker` em execução e monitore reinícios e falhas. A Agenda mostra a opção de inscrição quando o worker confirma atividade recente para a chave configurada. O worker consulta o banco a cada 15 segundos em condições normais e envia pelo serviço Web Push do navegador.
5. Em homologação, use contas sintéticas em Chrome no Android e Safari no iOS. No iOS/iPadOS 16.4 ou posterior, instale o app pela Tela de Início antes de ativar. Encerre a interface e confira a entrega e o redirecionamento, depois repita com edição, cancelamento e agendamento com menos de uma hora de antecedência.

Cada navegador deve conceder permissão durante uma ação explícita. Os lembretes de cada atividade têm dois horários, 60 e 30 minutos antes. O worker só envia horários que ainda estavam no futuro quando a sessão ou a inscrição foi criada ou reprogramada. A entrega é registrada por sessão, horário, antecedência e dispositivo. O envio para quando a sessão de login expira ou é revogada. O título do treino e o horário podem estar visíveis na tela bloqueada, conforme as configurações do dispositivo.

O serviço do navegador e o sistema operacional controlam a entrega, e notificações já enviadas podem permanecer no dispositivo. O worker revalida cancelamentos antes do envio. Há uma tolerância de dois minutos para indisponibilidade breve. Depois disso, o lembrete expira. Para evitar alertas duplicados após uma resposta de entrega ambígua, um envio já reservado não é repetido automaticamente.

## Verificação

- `npm test` verifica o calendário, navegação, ícones, persistência local, edição e cancelamento.
- `FIRESTORE_EMULATOR_HOST=127.0.0.1:8180 npm run test:integration` valida a Agenda e a deduplicação dos lembretes no emulador. O teste substitui a entrega Web Push por um destino sintético.
- Antes de anunciar o recurso, confirme uma entrega real com a interface fechada em cada plataforma suportada no domínio publicado.
