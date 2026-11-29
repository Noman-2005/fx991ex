// Theme registry + persistence
// a = body color, b = key color (used for the dock swatches)
export const THEMES = [
  { id: 'classic', name: 'Classic Black', page: '#e9e9ec', a: '#2b2b2e', b: '#e8e6df' },
  { id: 'rose',    name: 'Rose Pink',     page: '#f3e6e8', a: '#d9bfc3', b: '#b5959b' },
  { id: 'slate',   name: 'Slate Blue',    page: '#dde3ea', a: '#a9b5c1', b: '#7f8a9a' },
];

const KEY = 'fx991-theme';

export function loadTheme() {
  try {
    const id = localStorage.getItem(KEY);
    return THEMES.some((t) => t.id === id) ? id : 'classic';
  } catch {
    return 'classic';
  }
}

export function applyTheme(id) {
  const t = THEMES.find((x) => x.id === id) || THEMES[0];
  document.documentElement.setAttribute('data-theme', t.id);

  // Mobile browser bar follows the theme
  let m = document.querySelector('meta[name="theme-color"]');
  if (!m) {
    m = document.createElement('meta');
    m.name = 'theme-color';
    document.head.appendChild(m);
  }
  m.content = t.page;

  try { localStorage.setItem(KEY, t.id); } catch {}
}