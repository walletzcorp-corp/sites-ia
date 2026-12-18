# PROJECT_STATE — Walletz Sites AI

## Estado atual (2026-12-18)
Fase 01–03 em andamento: auditoria concluída, estrutura independente criada. Nenhuma funcionalidade P0 entregue ainda.

## Auditoria (Fase 01)
- Repo remoto https://github.com/walletzcorp-corp/sites-ia: **vazio** (git ls-remote sem refs). Nada a preservar.
- Projetos locais em ~/Desktop: nenhum relacionado a geração de sites (existem walletz-med [Agent Studio], walletz-leads-ai, walletz-growth-ai, walletz-omnichannel-ai, walletzcorp-site, site-walletzcorp-luna). Somente leitura.
- Ambiente: Node 24, pnpm 9.12, PostgreSQL 18.6 e Redis 8 locais. **Sem Docker e sem gh CLI**.
- Código local: ~/Desktop/walletz-sites-ai, branch feat/sites-ai-p0, remote origin = sites-ia. Nada enviado ao remoto.

## Identidade visual (Fase 02)
Fonte: walletz-med/apps/web (Neural Design System, tema dark): fundo #070B14, card #162033, borda #243146, primária violeta #6D4AFF (hover #7C5CFF), azul #3B82F6, ciano #22D3EE, sucesso #10B981, alerta #F59E0B, perigo #EF4444; fontes Inter + Sora; raio 0.625rem. Referência em brand/. Sites de clientes NÃO usam esta identidade.
Pendente: conferir walletzcorp.com / walletzcorp.com.br (logomarca oficial).

## Próxima atividade
Fase 04: NestJS + Prisma (Postgres local) + auth + multitenancy; Next.js admin com tokens Walletz.
