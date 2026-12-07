const themes = ['pino', 'violeta', 'cobalto', 'menta'] as const;

export function applyTheme(name: string | null | undefined): typeof themes[number] {
  const theme = themes.find(value => value === name) ?? 'pino';
  document.documentElement.dataset.theme = theme;
  document.documentElement.classList.toggle('dark',theme==='pino'&&matchMedia('(prefers-color-scheme: dark)').matches);
  return theme;
}
