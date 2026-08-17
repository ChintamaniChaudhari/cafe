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
    // Apply defaults instantly to avoid blank flash
    applyThemeVariables(defaultTheme);

    fetch('/theme.json')
      .then((res) => {
        if (!res.ok) throw new Error('Theme not found');
        return res.json();
      })
      .then((data: any) => {
        let parsedData: ThemeConfig = data;
        
        // Fallback merging for new format — always ensure required fields have values
        parsedData = {
          ...defaultTheme,
          ...data,
          colors: { ...defaultTheme.colors, ...(data.colors || {}) },
          typography: { ...defaultTheme.typography, ...(data.typography || {}) },
          ui_geometry: { ...defaultTheme.ui_geometry, ...(data.ui_geometry || {}) },
          brandName: data.brandName || defaultTheme.brandName,
          currency: data.currency || defaultTheme.currency,
        };

        setTheme(parsedData);
        applyThemeVariables(parsedData);
        setLoading(false);
      })
      .catch((err) => {
        console.warn('Failed to load theme.json, falling back to defaults:', err);
        setLoading(false);
      });
  }, []);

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

  const hexToRgb = (hex: string) => {
    if (!hex) return '0 0 0';
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? 
      `${parseInt(result[1], 16)} ${parseInt(result[2], 16)} ${parseInt(result[3], 16)}` : 
      '0 0 0';
  };

  return (
    <ThemeContext.Provider value={{ theme, loading }}>
      {children}
    </ThemeContext.Provider>
  );
};
