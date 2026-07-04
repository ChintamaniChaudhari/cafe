/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50: 'rgb(var(--rgb-brand-50) / <alpha-value>)',
          100: 'rgb(var(--rgb-brand-100) / <alpha-value>)',
          200: 'rgb(var(--rgb-brand-200) / <alpha-value>)',
          300: 'rgb(var(--rgb-brand-300) / <alpha-value>)',
          400: 'rgb(var(--rgb-brand-400) / <alpha-value>)',
          550: 'rgb(var(--rgb-brand-550) / <alpha-value>)',
          500: 'rgb(var(--rgb-brand-500) / <alpha-value>)',
          600: 'rgb(var(--rgb-brand-600) / <alpha-value>)',
          700: 'rgb(var(--rgb-brand-700) / <alpha-value>)',
          800: 'rgb(var(--rgb-brand-800) / <alpha-value>)',
          900: 'rgb(var(--rgb-brand-900) / <alpha-value>)',
        },
        dark: {
          950: 'rgb(var(--rgb-dark-950) / <alpha-value>)',
          900: 'rgb(var(--rgb-dark-900) / <alpha-value>)',
          800: 'rgb(var(--rgb-dark-800) / <alpha-value>)',
          700: 'rgb(var(--rgb-dark-700) / <alpha-value>)',
          600: 'rgb(var(--rgb-dark-600) / <alpha-value>)',
          500: 'rgb(var(--rgb-dark-500) / <alpha-value>)',
          400: 'rgb(var(--rgb-dark-400) / <alpha-value>)',
        },
        accent: {
          emerald: 'rgb(var(--rgb-accent-emerald) / <alpha-value>)',
          rose: 'rgb(var(--rgb-accent-rose) / <alpha-value>)',
          violet: 'rgb(var(--rgb-accent-violet) / <alpha-value>)',
          amber: 'rgb(var(--rgb-accent-amber) / <alpha-value>)',
          blue: 'rgb(var(--rgb-accent-blue) / <alpha-value>)',
        }
      },
      animation: {
        'slide-in': 'slideIn 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
        'slide-up': 'slideUp 0.5s cubic-bezier(0.16, 1, 0.3, 1)',
        'fade-in': 'fadeIn 0.3s ease-out',
        'pulse-glow': 'pulseGlow 2.5s infinite ease-in-out',
        'float-slow': 'floatSlow 8s infinite ease-in-out',
        'spin-slow': 'spinSlow 20s linear infinite',
      },
      keyframes: {
        slideIn: {
          '0%': { transform: 'translateX(30px)', opacity: '0' },
          '100%': { transform: 'translateX(0)', opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(20px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        pulseGlow: {
          '0%, 100%': { boxShadow: '0 0 10px rgba(236, 125, 33, 0.2)', borderColor: 'rgba(236, 125, 33, 0.15)' },
          '50%': { boxShadow: '0 0 25px rgba(236, 125, 33, 0.45)', borderColor: 'rgba(236, 125, 33, 0.4)' },
        },
        floatSlow: {
          '0%, 100%': { transform: 'translateY(0px) scale(1)' },
          '50%': { transform: 'translateY(-15px) scale(1.05)' },
        },
        spinSlow: {
          '0%': { transform: 'rotate(0deg)' },
          '100%': { transform: 'rotate(360deg)' },
        }
      },
    },
  },
  plugins: [],
}
