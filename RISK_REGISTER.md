# Inventário e plano de remediação

Impacto (I) e probabilidade (P) são estimativas contextuais de 1 a 4. I considera alcance e sensibilidade. P considera exposição, controles existentes e pré-condições. Produto I × P define Critical 16, High 9–12, Medium 4–8, Low 1–3. Informational registra lacunas de evidência. A gravidade publicada no relatório de dependências é mantida separadamente.

| ID | Risco e evidência | I × P | Nível contextual | Prioridade e remediação planejada |
| --- | --- | --- | --- | --- |
| A01 | Dependências com advisories no PWA, API e toolchain | 4 × 3 | High | Corrigir versões apontadas pelo lockfile, migrar APIs de build e executar regressão. |
| A02 | Processos podem iniciar com identidade proprietária do banco | 4 × 3 | High | Limitar papéis por serviço e verificar identidade em produção. Preservar migração separada. |
| A03 | Scrypt implícito na autenticação e limitação por endereço isolada | 4 × 3 | High | Versionar hashes, aumentar custo com limite de concorrência, limitar tentativas por conta e validar migração compatível. |
| A04 | Parâmetros de transporte, origem e políticas do navegador incompletos na API do atleta | 3 × 3 | High | Configurar origem explícita, cookies, headers CSP, HSTS, Permissions-Policy e limites HTTP em produção. |
| A05 | Erro na consulta do controle de treinos manuais cai no valor padrão permissivo | 3 × 2 | Medium | Executar em transação restrita e propagar erro. Preservar valor padrão documentado quando a flag não existe. |
| A06 | Sessões do atleta sem console de revogação por dispositivo e sem telemetria operacional suficiente | 3 × 2 | Medium | Adicionar visão e revogação por sessão e eventos sanitizados. |
| A07 | Ausência de pipeline de segurança e de SBOM reproduzível | 4 × 3 | High | Gates de dependências, segredos, testes e build. Registrar limites da análise. |
| A08 | Saúde e GPS persistem no navegador para modo local e recuperação | 4 × 2 | Medium | Minimizar retenção e documentar o limite de segurança de um dispositivo compartilhado. |
| A09 | Auditoria guarda IP e user-agent brutos. Nenhum coletor ou retenção verificados | 3 × 2 | Medium | Reduzir coleta futura e definir integração ao coletor existente quando houver. |
| A10 | MFA/passkeys de atleta, recuperação verificada e notificações dependem de fluxos ausentes | 4 × 2 | Medium | Planejar implementação com recuperação, verificação de e-mail e origem RP estável. |
| A11 | Dependência de tiles públicos, credenciais de navegador e limites externos | 3 × 2 | Medium | Restringir chaves por origem, inventariar domínios no CSP e verificar operação no staging. |
| A12 | TLS no perímetro, cifragem do volume, retenção, RTO/RPO e restauração aguardam avaliação operacional | 4 × 2 | Medium | Documentar responsáveis, pré-requisitos e evidências exigidas. |
| A13 | Integridade de ranking depende de telemetria enviada pelo cliente | 3 × 2 | Medium | Manter validação de plausibilidade e tratar atestação como projeto separado. |
| A14 | Configuração do banco de desenvolvimento inclui senha demonstrativa | 3 × 2 | Medium | Exigir credencial de ambiente, conservar instruções de migração e evitar alterar dados do volume existente. |

## Situação após a implementação

| ID | Evidência e pendências |
| --- | --- |
| A01 | Atualizações e regressão verificadas. Auditoria npm final sem entradas no lockfile consultado. |
| A02 | Papéis, migração e permissões efetivas verificados no banco de teste. Provisione logins e identidades separadas em staging. |
| A03 | scrypt, hash legado e limite local exercitados. Faltam capacidade sob carga e coordenação entre réplicas. |
| A04 | Configuração, origem, cabeçalhos dos serviços e políticas dos builds exercitados. Falta o teste do perímetro em staging. |
| A05 | Erros da consulta são propagados, com preservação do comportamento para flag ausente. |
| A06 | Listagem, revogação e evento de auditoria testados. |
| A07 | Gates e SBOM exercitados localmente. Falta configurar o workflow remoto como verificação obrigatória. |
| A08–A11 | Retenção no navegador, descarte histórico e alertas seguem abertos. Novos registros administrativos minimizam dados. MFA do atleta, recuperação verificada e verificação das fontes de mapa dependem do roadmap. |
| A12 | Backup lógico sintético recuperado com testes de integração. TLS de borda, cifragem, retenção, RTO e RPO operacionais aguardam staging. |
| A13 | Integridade do ranking permanece um risco residual da telemetria fornecida pelo cliente. |
| A14 | Compose exige credencial do ambiente e mantém compatibilidade com volumes existentes quando a credencial vigente é usada. |
