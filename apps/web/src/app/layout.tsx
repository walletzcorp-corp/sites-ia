import type { Metadata } from 'next';
import { Inter, Sora } from 'next/font/google';
import './globals.css';
import { Providers } from '@/components/ui';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const sora = Sora({ subsets: ['latin'], variable: '--font-sora', display: 'swap' });
export const metadata: Metadata = { title: 'Walletz Sites AI', description: 'Sua empresa na internet. Criada com inteligência.', icons: { icon: '/favicon.svg' } };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="pt-BR" className={`${inter.variable} ${sora.variable}`}><body className="font-sans"><Providers>{children}</Providers></body></html>);
}
