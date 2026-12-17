# Cobertura da especificação

| Requisitos | Entregue | Pendente para produção |
|---|---|---|
| RF-01–05 | Identidade Dark Sporty, desktop e mobile, rotas, estados vazios, recuperação de erro, painel e hidratação | Pull-to-refresh, avaliação formal WCAG e testes com leitor de tela |
| RF-06–11 | E-mail e senha no ambiente local, sessão, onboarding básico, perfil privado, preferências, exportação e limpeza da demonstração | Google, confirmação e recuperação por e-mail, onboarding completo, direitos do titular no servidor, aprovação jurídica |
| RF-12–20 | Seleção de 4 esportes, GPS em primeiro plano quando autorizado, checkpoints, pausa/retomada, hidratação separada, descanso, salvamento privado, histórico, recordes de corrida, desenho local do percurso, cálculo de distância no servidor e envio idempotente | Bridge nativa, tela bloqueada, natação homologada, sincronização automática da demonstração com contas, fornecedor de mapas, validação de métricas/calorias e publicação compartilhada |
| RF-21–25 | Hidratação, check-in local, sono e humor, registro manual de dor e consentimento revogável. API protegida por consentimento separado | Ilustração anatômica, exportação de saúde no servidor, análise histórica avançada e prontidão validada |
| RF-26–29 | Metas com múltiplos critérios, contribuições, sequência por dia e 84 medalhas em 12 grupos em catálogo experimental | Catálogo oficial, concessões e XP no servidor, eventos e notificações de medalha |
| RF-30–39 | Feed, filtros, curtidas, comentários, fotos recodificadas, bloqueio, denúncias locais, notificações, clubes, feed interno, eventos, RSVP e desafio de exemplo | Backend multiusuário, armazenamento privado de mídia, vídeo, aprovação de seguidores, convites, transferência de papéis, moderação e homologação |
| RF-40–43 | Cinco receitas, treze alimentos de referência, porções, macros, planos alimentares e lista de compras editável | Catálogo aprovado com 121+ alimentos e revisão nutricional. Consolidação por período de múltiplas fontes |
| RF-44–48 | Três planos de exemplo, adoção idempotente por data, agenda, alongamentos com contador e salvos | Catálogos e conteúdo revisados, lembretes por servidor e push, integrações nativas |
| RF-49–54 | Tela comparativa, estados de acesso negado para admin e Premium na API | Produto e ofertas aprovadas, Paddle, homologação de webhooks, admin com MFA e trilha de auditoria |

A API usa PostgreSQL e validação no servidor para contas, perfis, treinos, pontos, hidratação e consentimento/check-in de desenvolvimento. A interface da demonstração e o ambiente autenticado têm armazenamento independente. Os limiares de qualidade, medalhas e conteúdo editorial são exemplos para avaliação.

## Condições de liberação registradas no PRD

- DEC-01. Idade, menores, retenção, bases legais e visibilidade de idade.
- DEC-02. Dispositivos, GPS em segundo plano, piscina e águas abertas.
- DEC-03 e DEC-04. Hidratação, MET, zonas de frequência cardíaca e prontidão.
- DEC-05 e DEC-06. Conquistas, critérios esportivos, bloqueios e moderação.
- DEC-07 e DEC-08. Fontes, licenças e revisão de nutrição, planos e exercícios.
- DEC-09 e DEC-10. Plano comercial, preço, renovação, regras das lojas e cobrança.
- DEC-11. Mapas, notificações e infraestrutura.

A homologação requer staging com serviços configurados, a matriz T01–T18, testes em dispositivos físicos, avaliação de privacidade e metas operacionais RNF-04–08.
