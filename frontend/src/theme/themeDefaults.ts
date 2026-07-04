export interface ThemeConfig {
  brandName: string;
  currency: string;
  colors: {
    brand: Record<string, string>;
    dark: Record<string, string>;
    accent: Record<string, string>;
  };
  receipt: {
    header: string;
    footer: string;
  };
}

export const defaultTheme: ThemeConfig = {
  brandName: "CafeOS",
  currency: "₹",
  colors: {
    brand: {
      "50": "#fff7ed",
      "100": "#ffedd5",
      "200": "#fed7aa",
      "300": "#fdba74",
      "400": "#fb923c",
      "550": "#f97316",
      "500": "#ec7d21",
      "600": "#ea580c",
      "700": "#c2410c",
      "800": "#9a3412",
      "900": "#7c2d12"
    },
    dark: {
      "950": "#030303",
      "900": "#07070a",
      "800": "#0f0f16",
      "700": "#171724",
      "600": "#202030",
      "500": "#2b2b3d",
      "400": "#474766"
    },
    accent: {
      "emerald": "#10b981",
      "rose": "#f43f5e",
      "violet": "#8b5cf6",
      "amber": "#f59e0b",
      "blue": "#3b82f6"
    }
  },
  receipt: {
    header: "CAFE OS",
    footer: "Official Receipt"
  }
};
