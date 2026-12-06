# Proteção de dados

| Dados | Coleta e uso | Acesso, retenção e proteção |
| --- | --- | --- |
| E-mail, senha e sessão | Login e titularidade | Senha em scrypt, tokens opacos com digest e validade. O console do titular retorna apenas IDs de sessão e datas. |
| Saúde e peso | Check-ins, indicadores e métricas do atleta | RLS do titular e consentimento para registros de saúde. Projeções administrativas excluem peso e check-ins. Exportação e exclusão seguem as rotas existentes. |
| Localização | Gravação de trajeto e visualização de mapa | GPS privado por titular no banco. O navegador consulta tiles da região visível nos domínios autorizados. Chaves de navegador devem ser restritas à origem. |
| Demonstração e recuperação | Continuidade no navegador, inclusive portátil | Dados persistidos no dispositivo pelo modelo atual. O titular pode usar as opções de exportação e limpeza oferecidas. Avaliar riscos em dispositivos compartilhados e o checkpoint autenticado local antes de implantar. |
| Auditoria | Controle de acesso e responsabilização | Identidade administrativa, ação, resultado e correlação. Novas entradas deixam de gravar IP/UA brutos. Operadores devem evitar dados pessoais nos motivos. |

Admin TOTP é protegido em AES-256-GCM no banco com chave de ambiente. A operação deve configurar gestão e rotação de chaves, criptografia de volumes/backups e TLS do banco conforme sua topologia. Cifragem adicional de campos sensíveis exige projeto de chaves, migração e compatibilidade de consultas. O responsável pelo tratamento ainda precisa validar retenção, base legal, menores de idade, transferências a terceiros e atendimento à LGPD/GDPR. Este documento registra controles técnicos e não substitui avaliação jurídica.

## Exclusão da conta

A confirmação consome uma prova de uso único e remove em uma transação a conta do atleta, perfil, sessões, saúde, treinos, agenda, inscrições push, publicações e vínculos associados. Denúncias sobre publicações removidas e denúncias feitas pelo titular também saem. A auditoria administrativa preserva sua trilha, e identidades administrativas são separadas. O código vence em 15 minutos e desaparece com a revogação da sessão que o solicitou. [Migração e função de exclusão](../../backend/migrations/013_account_deletion.sql)

A tela limpa o checkpoint GPS da conta no navegador em que a exclusão foi confirmada. Outros dispositivos e dados independentes da demonstração usam armazenamento local próprio. O provedor OAuth continua responsável pela conta Google, e os provedores transacionais seguem os prazos contratados para suas próprias cópias.

Para homologação, a proposta operacional é manter backups cifrados por até 30 dias e eliminar as cópias ao fim do prazo. O responsável pelo tratamento deve aprovar ou ajustar esse prazo, confirmar retenção da auditoria e dos provedores e testar a reexclusão de contas antes de religar uma restauração ao público. A expiração automática de backups e o procedimento de reexclusão ainda dependem de configuração e ensaio no ambiente de deploy.
