import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { BASE } from '../api/client';
import { ThemeConfig, defaultTheme } from './themeDefaults';
import { getThemeEntryById } from './themes';

const THEME_CACHE_KEY = 'cafeos_theme_id';

export type AppMode = 'full_os' | 'menu_only';

interface ThemeContextType {
  theme: ThemeConfig;
  mode: AppMode;
  isMenuOnly: boolean;
  tenantSlug: string | null;
  loading: boolean;
  setThemeById: (themeId: string) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: defaultTheme,
  mode: 'full_os',
  isMenuOnly: false,
  tenantSlug: null,
  loading: true,
  setThemeById: async () => {},
});

export const useTheme = () => useContext(ThemeContext).theme;
export const useThemeActions = () => {
  const { setThemeById, loading } = useContext(ThemeContext);
  return { setThemeById, loading };
};
export const useAppConfig = () => {
  const { mode, isMenuOnly, tenantSlug, theme, loading } = useContext(ThemeContext);
  return {
    mode,
    isMenuOnly,
    tenantSlug,
    brandName: theme.brandName,
    currency: theme.currency,
    loading,
  };
};

const hexToRgb = (hex: string) => {
  if (!hex) return '0 0 0';
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? `${parseInt(result[1], 16)} ${parseInt(result[2], 16)} ${parseInt(result[3], 16)}`
    : '0 0 0';
};

const applyThemeVariables = (t: ThemeConfig) => {
  const root = document.documentElement;

  root.style.setProperty('--color-primary', t.colors.primary);
  root.style.setProperty('--rgb-primary', hexToRgb(t.colors.primary));

  root.style.setProperty('--color-background', t.colors.background);
  root.style.setProperty('--rgb-background', hexToRgb(t.colors.background));

  root.style.setProperty('--color-surface', t.colors.surface);
  root.style.setProperty('--rgb-surface', hexToRgb(t.colors.surface));

  root.style.setProperty('--color-text-main', t.colors.text_main);
  root.style.setProperty('--rgb-text-main', hexToRgb(t.colors.text_main));

  root.style.setProperty('--color-text-muted', t.colors.text_muted);
  root.style.setProperty('--rgb-text-muted', hexToRgb(t.colors.text_muted));

  root.style.setProperty('--font-heading', t.typography.heading_font);
  root.style.setProperty('--font-body', t.typography.body_font);

  root.style.setProperty('--radius-base', t.ui_geometry.border_radius);
};

function mergeTheme(data: Partial<ThemeConfig>, overrides?: { brandName?: string; currency?: string }): ThemeConfig {
  return {
    ...defaultTheme,
    ...data,
    colors: { ...defaultTheme.colors, ...(data.colors || {}) },
    typography: { ...defaultTheme.typography, ...(data.typography || {}) },
    ui_geometry: { ...defaultTheme.ui_geometry, ...(data.ui_geometry || {}) },
    brandName: overrides?.brandName || data.brandName || defaultTheme.brandName,
    currency: overrides?.currency || data.currency || defaultTheme.currency,
  };
}

function getSlugFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const match = window.location.pathname.match(/^\/m\/([^/]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setTheme] = useState<ThemeConfig>(defaultTheme);
  const [mode, setMode] = useState<AppMode>('full_os');
  const [tenantSlug, setTenantSlug] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadThemeJson = useCallback(
    async (
      url: string,
      overrides?: { brandName?: string; currency?: string },
      cacheId?: string,
    ) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Theme file not found: ${url}`);
      const data = await res.json();
      const parsed = mergeTheme(data, overrides);
      setTheme(parsed);
      applyThemeVariables(parsed);
      if (cacheId) {
        try {
          localStorage.setItem(THEME_CACHE_KEY, cacheId);
        } catch {}
      }
      return parsed;
    },
    [],
  );

  const setThemeById = useCallback(
    async (themeId: string) => {
      const entry = getThemeEntryById(themeId);
      if (!entry) return;
      await loadThemeJson(
        `/themes/${entry.filename}`,
        { brandName: theme.brandName, currency: theme.currency },
        entry.id,
      );
    },
    [loadThemeJson, theme.brandName, theme.currency],
  );

  useEffect(() => {
    let cancelled = false;
    applyThemeVariables(defaultTheme);

    const bootstrap = async () => {
      // 1. Fast local cache apply to minimize theme flicker
      const cachedId = (() => {
        try {
          return localStorage.getItem(THEME_CACHE_KEY);
        } catch {
          return null;
        }
      })();

      if (cachedId) {
        const cachedEntry = getThemeEntryById(cachedId);
        if (cachedEntry) {
          try {
            await loadThemeJson(`/themes/${cachedEntry.filename}`);
          } catch {}
        }
      }

      // 2. Fetch authoritative tenant theme & mode from backend
      try {
        const slug = getSlugFromLocation();
        const themeUrl = slug
          ? `${BASE}/theme?slug=${encodeURIComponent(slug)}`
          : `${BASE}/theme`;
        const apiRes = await fetch(themeUrl, slug ? undefined : { credentials: 'include' });
        if (apiRes.ok) {
          const payload = await apiRes.json();
          if (!cancelled) {
            setMode(payload?.mode === 'menu_only' ? 'menu_only' : 'full_os');
            if (payload?.slug) setTenantSlug(payload.slug);
          }
          const entry = getThemeEntryById(payload?.theme_id);
          if (entry && !cancelled) {
            await loadThemeJson(
              `/themes/${entry.filename}`,
              {
                brandName: payload.brand_name,
                currency: payload.currency,
              },
              entry.id,
            );
            return;
          }
        }
      } catch (err) {
        console.warn('Failed to fetch active theme from API, falling back to static theme.json:', err);
      }

      // 3. Fallback to static /theme.json when API is unreachable (e.g. cold start)
      if (!cancelled) {
        try {
          await loadThemeJson('/theme.json');
        } catch (err) {
          console.warn('Failed to load theme.json, falling back to defaults:', err);
        }
      }
    };

    bootstrap().finally(() => {
      if (!cancelled) setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [loadThemeJson]);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        mode,
        isMenuOnly: mode === 'menu_only',
        tenantSlug,
        loading,
        setThemeById,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};
