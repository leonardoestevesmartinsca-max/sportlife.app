# Atualização do Feed SportLife

O Feed de Comunidade usa GitHub Pages, Firebase Authentication e Cloud Firestore. Publique `firestore.rules` e crie o índice composto de `sportlife_messages` no Cloud Firestore, com `athlete` ascendente e `published` descendente. A consulta de transição lê até 100 publicações por autor enquanto o índice não estiver pronto.

Curtidas são documentos únicos por combinação de publicação e usuário. As contagens usam agregações do Firestore e são carregadas ao abrir a publicação ou após uma ação. Comentários são paginados em 20 por vez. Seguir um perfil público é imediato. Perfis privados exigem aprovação e os controles de pedidos ficam em Atletas e seguidores. A política de leitura usa a privacidade vigente no diretório e os bloqueios dos dois perfis. Publicações antigas salvas só na conta continuam privadas. Autores antigos sincronizam o indicador de privacidade ao entrar no app.

O feed consulta publicações por autor, dentro das regras de leitura. O consumo de leituras aumenta conforme o número de autores e publicações. O plano gratuito está sujeito à cota do Firebase. O aviso de privacidade do autor e as solicitações dependem da sincronização do perfil. Contadores globais materializados e moderação automática não fazem parte desta versão.

Para publicar os arquivos juntos pela CLI do Firebase, execute `firebase deploy --only firestore:rules,firestore:indexes --project sportlife-app-5cb98` na pasta do código-fonte. Para reversão, restaure a compilação anterior do GitHub Pages. Restaure as regras anteriores caso também precise suspender as novas operações de curtidas e comentários. Preserve os dados escritos durante a atualização.

## Feed unificado e comentários

A Comunidade intercala mensagens, atividades publicadas na Comunidade e registros anteriores visíveis só para a própria conta. Treinos enviados a clubes continuam nas páginas dos clubes. Use as regras atualizadas e os índices compostos das duas coleções, `sportlife_messages` e `sportlife_feed`, com `athlete` ascendente e `published` descendente. Os comentários são gravados em subcoleções com as mesmas permissões de leitura da publicação. O envio espera a confirmação do Firestore e preserva o texto se a gravação falhar.

### Comentários de treino e métricas

O diálogo de comentários mostra o novo comentário assim que o Firestore confirma a gravação. Atividades de clubes também aceitam comentários quando as regras atualizadas estiverem publicadas. A autorização verifica o vínculo com o clube e os bloqueios nos dois sentidos. Esta revisão usa os índices existentes. O cartão de um treino com trajeto mostra distância, pace médio em min/km e tempo total, com base nas métricas gravadas na atividade.
