# PROJECT_STATE — Walletz Sites AI

Atualizado: 2026-12-25 · Branch `feat/sites-ai-p0` · **Veredito atual: NO GO — PENDÊNCIA DE HOMOLOGAÇÃO**

## Pronto e verificado
- site-engine (schema, 5 templates, renderer estático, SEO/links quebrados): 12/12 testes.
- API NestJS + Prisma/Postgres (multi-tenant, papéis, clientes, sites, versões, mídia, aprovação por versão, publicação/rollback, domínios, formulários, analytics, auditoria, IA): 56/56 testes e2e (Postgres real; publicação/rollback com HTTP real).
- Painel web Next.js (login, dashboard, clientes, wizard, templates, editor visual com dnd-kit/undo/autosave, gestão do site, aprovação, domínios, versões, mídia, contatos, equipe, auditoria, revisão pública): `next build` ok; login e dashboard verificados no navegador.
- 3 sites demo (restaurante, clínica, oficina) criados e publicados pelos endpoints da plataforma (`scripts/seed-demos.mjs`), verificação HTTP 200 em homologação local.

## Pendências (honestas)
- IA real: sem `ANTHROPIC_API_KEY` no ambiente; geração por IA/edição por comando só testadas com StubLlm (simulação). Demos foram geradas pelo gerador estrutural, sem texto de IA.
- Destino de publicação externo/HTTPS/DNS: não configurado (somente homologação local HTTP).
- Playwright E2E de UI, screenshots nas 8 resoluções, Lighthouse (3 execuções), teste de tempo comercial, matriz CT001–CT160 completa: NÃO executados ainda.
- Documentação obrigatória (README, ARCHITECTURE, etc.) e evidências em docs/qa: pendentes.
- Efeito colateral a informar: `prisma generate`/`pnpm install` iniciais escreveram no store global `C:\pnpmvs\watergo` (npmrc global do usuário); pode ter sobrescrito o client Prisma de outro projeto. Revisar/regenerar lá.
