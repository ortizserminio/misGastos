const themes = ['pino', 'violeta', 'cobalto', 'menta'] as const;
export const modes = ['auto', 'light', 'dark'] as const;
export type Mode = typeof modes[number];
const MODE_KEY = 'misgastos-mode';
// Fondo de cada color en claro, para la barra de estado del iPhone (theme-color). En oscuro todos usan el mismo.
const lightBg: Record<typeof themes[number], string> = { pino: '#E9EDEB', violeta: '#e9e9f0', cobalto: '#e7ecf3', menta: '#e8efec' };

export function storedMode(): Mode {
  try { const value = localStorage.getItem(MODE_KEY); return modes.find(mode => mode === value) ?? 'auto'; } catch { return 'auto'; }
}
export function saveMode(mode: Mode) { try { localStorage.setItem(MODE_KEY, mode); } catch { /* sin almacenamiento: vale para esta sesión */ } }
const systemDark = () => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;

// Aplica el color y el modo. «auto» sigue el modo claro u oscuro del iPhone.
export function applyTheme(name: string | null | undefined, mode: Mode = storedMode()): typeof themes[number] {
  const theme = themes.find(value => value === name) ?? 'pino', root = document.documentElement, dark = mode === 'dark' || (mode === 'auto' && systemDark());
  root.dataset.theme = theme;
  root.dataset.mode = mode;
  root.classList.toggle('dark', dark);
  document.querySelectorAll('meta[name="theme-color"]').forEach(meta => meta.setAttribute('content', dark ? '#0F1312' : lightBg[theme]));
  return theme;
}
