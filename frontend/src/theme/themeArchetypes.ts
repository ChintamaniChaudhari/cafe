import { ThemeConfig } from './themeDefaults';

export const themeArchetypes: Record<string, ThemeConfig> = {
  artisan: {
    theme_id: 'artisan_base',
    name: 'The Artisan',
    colors: {
      primary: '#8B5A2B',
      background: '#FDFBF7',
      surface: '#FFFFFF',
      text_main: '#2C2C2C',
      text_muted: '#7A7A7A',
    },
    typography: {
      heading_font: 'Montserrat, sans-serif',
      body_font: 'Inter, sans-serif',
    },
    ui_geometry: {
      border_radius: '0.5rem',
      button_style: 'solid',
    },
    motion_profile: 'smooth',
  },
  fast_casual: {
    theme_id: 'fast_casual_base',
    name: 'Fast Casual',
    colors: {
      primary: '#E63946',
      background: '#F1FAEE',
      surface: '#FFFFFF',
      text_main: '#1D3557',
      text_muted: '#457B9D',
    },
    typography: {
      heading_font: 'Oswald, sans-serif',
      body_font: 'Roboto, sans-serif',
    },
    ui_geometry: {
      border_radius: '0.25rem',
      button_style: 'solid',
    },
    motion_profile: 'snappy',
  },
  fine_dining: {
    theme_id: 'fine_dining_base',
    name: 'Fine Dining',
    colors: {
      primary: '#D4AF37',
      background: '#1A1A1A',
      surface: '#2C2C2C',
      text_main: '#F8F8FF',
      text_muted: '#A9A9A9',
    },
    typography: {
      heading_font: 'Playfair Display, serif',
      body_font: 'Lora, serif',
    },
    ui_geometry: {
      border_radius: '0rem',
      button_style: 'outline',
    },
    motion_profile: 'elegant',
  },
  quirky: {
    theme_id: 'quirky_base',
    name: 'The Quirky',
    colors: {
      primary: '#FF9CEE',
      background: '#FFF5FA',
      surface: '#FFFFFF',
      text_main: '#4A4A4A',
      text_muted: '#9B9B9B',
    },
    typography: {
      heading_font: 'Quicksand, sans-serif',
      body_font: 'Nunito, sans-serif',
    },
    ui_geometry: {
      border_radius: '1.5rem',
      button_style: 'solid',
    },
    motion_profile: 'bouncy',
  },
  festive_glow: {
    theme_id: 'festive_glow_base',
    name: 'Festive Glow',
    colors: {
      primary: '#D4AF37', // Gold
      background: '#2d0a0f', // Deep Maroon/Crimson
      surface: '#3b0d14',
      text_main: '#FDF8F5',
      text_muted: '#E2C792',
    },
    typography: {
      heading_font: 'Playfair Display, serif',
      body_font: 'Inter, sans-serif',
    },
    ui_geometry: {
      border_radius: '1rem',
      button_style: 'solid',
    },
    motion_profile: 'elegant',
  },
  winter_frost: {
    theme_id: 'winter_frost_base',
    name: 'Winter Frost',
    colors: {
      primary: '#064E3B', // Deep Pine Green
      background: '#F8FAFC', // Frost White
      surface: '#FFFFFF',
      text_main: '#1E293B',
      text_muted: '#64748B',
    },
    typography: {
      heading_font: 'Playfair Display, serif',
      body_font: 'Inter, sans-serif',
    },
    ui_geometry: {
      border_radius: '1rem',
      button_style: 'solid',
    },
    motion_profile: 'smooth',
  },
};
