import type { Config } from 'tailwindcss';
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: { extend: {
    fontFamily: { sans: ['var(--font-inter)', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'], display: ['var(--font-sora)', 'Sora', 'var(--font-inter)', 'sans-serif'] },
    colors: {
      background: 'hsl(var(--background))', foreground: 'hsl(var(--foreground))', border: 'hsl(var(--border))', input: 'hsl(var(--input))', ring: 'hsl(var(--ring))',
      primary: { DEFAULT: 'hsl(var(--primary))', foreground: 'hsl(var(--primary-foreground))' },
      muted: { DEFAULT: 'hsl(var(--muted))', foreground: 'hsl(var(--muted-foreground))' },
      card: { DEFAULT: 'hsl(var(--card))', foreground: 'hsl(var(--card-foreground))' },
      'surface-1': 'hsl(var(--surface-1))', 'surface-2': 'hsl(var(--surface-2))', 'surface-3': 'hsl(var(--surface-3))',
      'neural-violet': 'hsl(var(--neural-violet))', 'neural-blue': 'hsl(var(--neural-blue))', 'neural-cyan': 'hsl(var(--neural-cyan))',
      'neural-success': 'hsl(var(--neural-success))', 'neural-warning': 'hsl(var(--neural-warning))', 'neural-danger': 'hsl(var(--neural-danger))',
    },
    borderRadius: { lg: 'var(--radius)', md: 'calc(var(--radius) - 2px)', sm: 'calc(var(--radius) - 4px)' },
  } },
  plugins: [],
};
export default config;
