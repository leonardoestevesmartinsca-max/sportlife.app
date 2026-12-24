# Provas, eventos e desafios

O app continua no GitHub Pages e Firebase Spark. Publique o arquivo firestore.rules completo antes de usar os novos cadastros. Não há índices compostos novos. As agendas e presenças de clubes continuam no modelo anterior.

## Autorização de organizadores

No Firestore, a conta administradora do projeto cria manualmente o documento sportlife_event_publishers/{UID} com enabled igual a true (booleano). Use o UID exibido em Firebase Authentication. Alterar enabled para false ou remover o documento revoga a publicação de novas provas. Essa autorização não concede administração de clubes, acesso a perfis ou acesso a dados privados. Clientes do app não conseguem publicar permissões. Contas verificadas podem publicar desafios da comunidade.

## Provas públicas

O organizador informa local e coordenadas da prova, modalidades, total de atletas informado pela organização e uma foto autorizada de um ponto turístico, com crédito. O layout mostra o total informado, sem contá-lo por inscrições feitas no app. A imagem WebP fica em documento separado, carregado quando o cartão se aproxima da tela. O link oficial pode ser cadastrado, e o botão de inscrição permanece desativado nesta versão. O carrossel filtra provas futuras dos primeiros 100 resultados em um raio de 100 km em linha reta usando a posição autorizada do navegador. A posição do visitante não é gravada.

## Clubes

A exclusão fica disponível ao proprietário, inclusive para clubes antigos salvos apenas na própria conta. Para clubes compartilhados, o documento recebe o marcador de exclusão já previsto nas regras. O clube sai das listas e seus dados internos deixam de ser acessíveis por membros. A operação não concede a membros ou atletas externos direito de excluir um clube.
