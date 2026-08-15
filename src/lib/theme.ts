import { useCallback, useEffect, useState } from 'react';

export type ThemeMode = 'system' | 'light' | 'dark';

const KEY = 'jt-theme';

function apply(mode: ThemeMode) {
  if (mode === 'system') {
    delete document.documentElement.dataset.theme;
    localStorage.removeItem(KEY);
  } else {
    document.documentElement.dataset.theme = mode;
    localStorage.setItem(KEY, mode);
  }
}

export function useTheme() {
  const [mode, setMode] = useState<ThemeMode>(
    () => (localStorage.getItem(KEY) as ThemeMode | null) ?? 'system',
  );

  const set = useCallback((next: ThemeMode) => {
    apply(next);
    setMode(next);
  }, []);

  return { mode, setMode: set };
}

const TOKEN_NAMES = [
  'surface',
  'plane',
  'ink',
  'ink-2',
  'muted',
  'grid',
  'axis',
  'series-1',
  'series-2',
  'good',
  'warning',
  'serious',
  'critical',
] as const;

export type Tokens = Record<(typeof TOKEN_NAMES)[number], string>;

function read(): Tokens {
  const cs = getComputedStyle(document.documentElement);
  const out = {} as Tokens;
  for (const name of TOKEN_NAMES) {
    out[name] = cs.getPropertyValue(`--${name}`).trim();
  }
  return out;
}

/**
 * Resolved token values as literal colors. Recharts writes colors as SVG
 * presentation attributes, which don't accept `var()`, so charts need the
 * concrete hex — re-read whenever the theme changes.
 */
export function useTokens(mode: ThemeMode): Tokens {
  const [tokens, setTokens] = useState<Tokens>(read);

  useEffect(() => {
    // Wait a frame so the data-theme attribute has landed before reading.
    const id = requestAnimationFrame(() => setTokens(read()));
    return () => cancelAnimationFrame(id);
  }, [mode]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setTokens(read());
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return tokens;
}
