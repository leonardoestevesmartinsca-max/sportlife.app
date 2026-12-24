# Perfil e progresso do atleta

A tela interna usa /profile?view=progress, com HashRouter no GitHub Pages. Treinos e metas continuam privados no Firestore. As estatísticas são calculadas em memória, sem novas consultas por gráfico, sem coleção de agregados e sem serviços pagos.

| Indicador | Fórmula | Exemplo |
| --- | --- | --- |
| Distância | Metros de modalidades com distância ÷ 1.000 | 3.200 m + 1.800 m = 5,00 km |
| Tempo ativo | Soma de seconds dos treinos salvos | 1.200 s + 600 s = 30 min |
| Elevação | Soma de ascent válido, mantendo a falta de dado | 80 m e null = 80 m medidos. Somente null = sem dado |
| RP | Uma marca por critério, limitada a três por modalidade | Em corrida, 1 km contínuo GPS, maior distância e elevação ou duração disponível |
| Meta | Menor percentual entre os critérios da meta | Distância 75% e frequência 50% = 50% |

A semana começa na segunda no fuso configurado pelo atleta. Para os RPs, atividades em revisão não são elegíveis. O melhor tempo de 1 km usa bestContinuous apenas com GPS verificado. Outras marcas aceitam registros manuais identificados. O empate privilegia a atividade mais antiga. Nas modalidades sem distância, as marcas incluem maior duração, tempo semanal e frequência semanal.

No novo cadastro, a data aguarda a verificação na sessão do navegador. Se o atleta mudar de dispositivo, a etapa de completar perfil solicita a data novamente. O Firestore confirma a data e o perfil no mesmo lote. A data integral fica em sportlife_profile_birthdays e não entra nos resumos. Aniversário em 29 de fevereiro usa 1º de março nos anos comuns. Contas antigas podem preencher a data mais tarde.

## Publicação e reversão

Build estático com npm run build:pages. firestore.rules e índices são os mesmos da versão anterior. Se o ambiente ainda não possui as regras da aba Perfil para sportlife_profile_birthdays, use a versão integral de firestore.rules que já acompanha o repositório. Para rollback, reverta o commit na main e aguarde o Pages publicar o service worker anterior. Os dados salvos continuam no Firestore.
