import { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import toast from 'react-hot-toast';
import { useTheme } from '../theme/ThemeProvider';
import { Check } from 'lucide-react';

interface ThemeInfo {
  id: string;
  displayName: string;
  description: string;
  previewColor: string;
  filename: string;
}

export default function ThemePicker() {
  const [themes, setThemes] = useState<ThemeInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const theme = useTheme();

  useEffect(() => {
    loadThemes();
  }, []);

  const loadThemes = async () => {
    try {
      setLoading(true);
      const res = await apiFetch(`/api/v1/admin/themes?t=${Date.now()}`);
      setThemes(res.data || []);
    } catch (e: any) {
      toast.error('Failed to load themes');
    } finally {
      setLoading(false);
    }
  };

  const applyTheme = async (filename: string) => {
    try {
      await apiFetch('/api/v1/admin/theme', {
        method: 'PUT',
        body: JSON.stringify({ filename }),
      });
      toast.success('Theme applied! Reloading...');
      setTimeout(() => {
        window.location.reload();
      }, 500);
    } catch (e: any) {
      toast.error('Failed to apply theme');
    }
  };

  if (loading) {
    return <div className="text-gray-400">Loading themes...</div>;
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {themes.map((t) => {
        const isActive = theme.meta?.id === t.id;
        
        return (
          <button
            key={t.id}
            onClick={() => !isActive && applyTheme(t.filename)}
            className={`relative flex flex-col items-start p-6 rounded-2xl border text-left transition-all ${
              isActive 
                ? 'border-theme-primary bg-theme-primary/10 shadow-lg shadow-theme-primary/20' 
                : 'border-white/10 bg-theme-surface hover:bg-theme-surface/80 hover:border-white/20'
            }`}
          >
            <div className="flex w-full justify-between items-start mb-4">
              <div 
                className="w-12 h-12 rounded-full shadow-md"
                style={{ backgroundColor: t.previewColor }}
              />
              {isActive && (
                <div className="bg-theme-primary text-theme-background p-1 rounded-full">
                  <Check size={16} />
                </div>
              )}
            </div>
            
            <h3 className="text-lg font-bold text-theme-main mb-2">{t.displayName}</h3>
            <p className="text-sm text-theme-muted leading-relaxed">
              {t.description}
            </p>
            
            {isActive && (
              <span className="mt-4 text-xs font-bold text-theme-primary uppercase tracking-wider">
                Current Theme
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
