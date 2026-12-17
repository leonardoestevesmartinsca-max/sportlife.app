# Roadmap de segurança

| Ordem | Entrega pendente | Dependência e aceite |
| --- | --- | --- |
| 1 | Staging representativo e controles de borda | Validar TLS 1.3, cabeçalhos de estático, CSP do PWA/MapLibre, rede privada, configuração de proxy e teste visual em celular. |
| 2 | Backup, restauração e retenção | Provisionar backup cifrado e coletor, executar exercício com RTO/RPO, aprovar política de retenção e atendimento ao titular. |
| 3 | Identidade de atleta | Verificação de e-mail, recuperação com tokens de uso único, MFA/passkeys com RP ID e origem estáveis, notificações e fluxo de recuperação acessível. |
| 4 | Operação multi-instância | Limites compartilhados, alertas, rotação de segredos e proteção de branch no hospedeiro autorizado. Medir custo de autenticação e comportamento sob concorrência. |
| 5 | Supply chain ampliada | SAST abrangente, varredura de imagem/IaC, DAST defensivo autorizado em staging e atestação assinada. |
| 6 | Minimização e integridade | Desenhar checkpoint local com retenção consentida, avaliar cifragem por campo e antifraude de telemetria do cliente. |

A implementação não habilitou serviços pagos. Coletor, armazenamento cifrado, verificação de e-mail, provedor de identidade, execução de CI e retenção podem gerar custo conforme o ambiente escolhido. Faça proposta e aprovação separadas.
