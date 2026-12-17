# Changelog do Project Aegis

## 25/11/2026

- Registrados baseline, riscos contextuais, advisories e modelagem STRIDE antes das alterações.
- Atualizados MapLibre GL JS, Zod, React Router, express-rate-limit, Vite, Vitest e plugin React. Adaptado o worker do mapa.
- Criados papéis PostgreSQL separados, limite de transações e verificação da identidade de runtime. Sessões receberam identificadores e metadados operacionais sem apagar registros existentes.
- Aumentado o custo de scrypt e implementada migração de digests legados no login do atleta. Adicionados limites e revogação de sessões no portal da conta.
- Reforçados cabeçalhos de navegador, isolamento de origem, cache da PWA e telemetria minimizada.
- Adicionados gates de código, lockfile, advisories, testes e builds, com SBOM e checksums gerados no workflow de verificação.
