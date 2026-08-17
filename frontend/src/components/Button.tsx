import { ButtonHTMLAttributes } from 'react';
import { useTheme } from '../theme/ThemeProvider';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost';
}

export function Button({ variant = 'primary', className = '', children, ...props }: ButtonProps) {
  const { theme_id } = useTheme();
  
  const isFestive = theme_id === 'festive_glow_base' || theme_id === 'winter_frost_base';
  
  let variantClasses = '';
  if (variant === 'primary') {
    variantClasses = 'bg-theme-primary text-white border border-white/10 hover:opacity-90';
  } else if (variant === 'secondary') {
    variantClasses = 'bg-theme-surface text-theme-main border border-white/5 hover:bg-white/5';
  } else if (variant === 'outline') {
    variantClasses = 'bg-transparent text-theme-primary border border-theme-primary/20 hover:bg-theme-primary hover:text-white';
  } else if (variant === 'ghost') {
    variantClasses = 'bg-transparent text-theme-muted hover:text-theme-main';
  }

  const shimmerClass = (variant === 'primary' && isFestive && !props.disabled) ? 'theme-shimmer' : '';

  return (
    <button 
      className={`font-bold transition-all active:scale-[0.99] disabled:opacity-50 disabled:cursor-wait ${variantClasses} ${shimmerClass} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
