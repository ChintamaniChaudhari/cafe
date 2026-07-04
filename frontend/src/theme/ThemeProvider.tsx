import React, { createContext, useContext, useEffect, useState } from 'react';
import { ThemeConfig, defaultTheme } from './themeDefaults';

interface ThemeContextType {
  theme: ThemeConfig;
  loading: boolean;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: defaultTheme,
  loading: true,
});

export const useTheme = () => useContext(ThemeContext).theme;

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setTheme] = useState<ThemeConfig>(defaultTheme);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/theme.json')
      .then((res) => {
        if (!res.ok) throw new Error('Theme not found');
        return res.json();
      })
      .then((data: ThemeConfig) => {
        setTheme(data);
        applyThemeVariables(data);
        setLoading(false);
      })
      .catch((err) => {
        console.warn('Failed to load theme.json, falling back to defaults:', err);
        applyThemeVariables(defaultTheme);
        setLoading(false);
      });
  }, []);

  const applyThemeVariables = (t: ThemeConfig) => {
    const root = document.documentElement;

    // Apply brand colors
    Object.entries(t.colors.brand).forEach(([shade, hex]) => {
      root.style.setProperty(`--color-brand-${shade}`, hex);
      // For rgba functions in tailwind, also provide rgb values
      root.style.setProperty(`--rgb-brand-${shade}`, hexToRgb(hex));
    });

    // Apply dark colors
    Object.entries(t.colors.dark).forEach(([shade, hex]) => {
      root.style.setProperty(`--color-dark-${shade}`, hex);
      root.style.setProperty(`--rgb-dark-${shade}`, hexToRgb(hex));
    });

    // Apply accent colors
    Object.entries(t.colors.accent).forEach(([name, hex]) => {
      root.style.setProperty(`--color-accent-${name}`, hex);
      root.style.setProperty(`--rgb-accent-${name}`, hexToRgb(hex));
    });
  };

  const hexToRgb = (hex: string) => {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? 
      `${parseInt(result[1], 16)} ${parseInt(result[2], 16)} ${parseInt(result[3], 16)}` : 
      '0 0 0';
  };

  return (
    <ThemeContext.Provider value={{ theme, loading }}>
      {!loading && children}
    </ThemeContext.Provider>
  );
};
