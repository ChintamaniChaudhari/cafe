export interface ThemeConfig {
  theme_id: string;
  name: string;
  colors: {
    primary: string;
    background: string;
    surface: string;
    text_main: string;
    text_muted: string;
  };
  typography: {
    heading_font: string;
    body_font: string;
  };
  ui_geometry: {
    border_radius: string;
    button_style: 'solid' | 'outline' | 'ghost';
  };
  motion_profile: 'snappy' | 'smooth' | 'elegant' | 'bouncy';
  
  // Business identity fields
  brandName?: string;
  currency?: string;

  // Legacy / fallback properties
  receipt?: any;
  meta?: any;
}

export const defaultTheme: ThemeConfig = {
  theme_id: 'artisan_base',
  name: 'The Artisan',
  colors: {
    primary: '#8B5A2B', // Warm earth tone (brown/amber)
    background: '#FDFBF7', // High whitespace, warm off-white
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
  brandName: 'My Cafe',
  currency: '₹',
};
