import 'dotenv/config';
import * as bcrypt from 'bcryptjs';
import { PrismaClient, Role } from '@prisma/client';
import { uuid7 } from './common';

// Dados de DESENVOLVIMENTO/HOMOLOGAÇÃO. Nunca execute em produção.
export const DEV_PASSWORD = 'Walletz#Dev2026!';

export async function seed(prisma: PrismaClient) {
  const pass = await bcrypt.hash(DEV_PASSWORD, 10);
  const mk = async (slug: string, name: string, users: { email: string; name: string; role: Role }[]) => {
    const org = await prisma.organization.upsert({ where: { slug }, update: {}, create: { id: uuid7(), slug, name } });
    for (const u of users) {
      const ex = await prisma.user.findUnique({ where: { email: u.email } });
      const user = ex ?? await prisma.user.create({ data: { id: uuid7(), email: u.email, name: u.name, passwordHash: pass } });
      await prisma.membership.upsert({ where: { userId_orgId: { userId: user.id, orgId: org.id } }, update: {}, create: { id: uuid7(), userId: user.id, orgId: org.id, role: u.role } });
    }
    return org;
  };
  await mk('walletz-agencia', 'Walletz Corp — Agência', [
    { email: 'admin@walletz.test', name: 'Admin Walletz', role: 'AGENCY_ADMIN' },
    { email: 'editor@walletz.test', name: 'Designer Walletz', role: 'EDITOR' },
    { email: 'revisor@walletz.test', name: 'Revisor Walletz', role: 'REVIEWER' },
    { email: 'publicador@walletz.test', name: 'Publicador Walletz', role: 'PUBLISHER' },
  ]);
  await mk('agencia-beta', 'Agência Beta (isolamento)', [{ email: 'admin@beta.test', name: 'Admin Beta', role: 'AGENCY_ADMIN' }]);
}

if (require.main === module) {
  const p = new PrismaClient();
  seed(p).then(() => { console.info('Seed concluído (dev).'); return p.$disconnect(); }).catch((e) => { console.error(e); process.exit(1); });
}
