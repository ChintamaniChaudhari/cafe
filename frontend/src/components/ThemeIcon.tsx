import { ShoppingBag, Gift, Sparkles } from 'lucide-react';
import { useTheme } from '../theme/ThemeProvider';

interface ThemeIconProps {
  name: 'cart';
  size?: number;
  className?: string;
}

export function ThemeIcon({ name, ...props }: ThemeIconProps) {
  const { theme_id } = useTheme();
  
  if (name === 'cart') {
    if (theme_id === 'winter_frost_base') {
      return <Gift {...props} />;
    }
    if (theme_id === 'festive_glow_base') {
      return <Sparkles {...props} />;
    }
    return <ShoppingBag {...props} />;
  }
  
  return null;
}
