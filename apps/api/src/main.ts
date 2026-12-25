import 'dotenv/config';
import { createApp } from './bootstrap';
async function main() {
  if (process.env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) throw new Error('JWT_SECRET forte é obrigatório em produção');
  const app = await createApp({ swagger: true });
  await app.listen(+(process.env.PORT ?? 3020));
  console.info(`Walletz Sites AI API em :${process.env.PORT ?? 3020}`);
}
void main();
