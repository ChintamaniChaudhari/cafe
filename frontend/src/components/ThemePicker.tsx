import { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import toast from 'react-hot-toast';
import { useTheme, useThemeActions } from '../theme/ThemeProvider';
import { THEME_CATALOG, ThemeInfo } from '../theme/themes';
import { Check } from 'lucide-react';

export default function ThemePicker() {
  const [themes, setThemes] = useState<ThemeInfo[]>(THEME_CATALOG);
  const [activeThemeId, setActiveThemeId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const theme = useTheme();
  const { setThemeById } = useThemeActions();

  useEffect(() => {
    loadThemes();
  }, []);

  const loadThemes = async () => {
    try {
      setLoading(true);
      const res = await apiFetch('/api/v1/admin/themes');
      setThemes(Array.isArray(res.data) && res.data.length > 0 ? res.data : THEME_CATALOG);
      if (res.active_theme_id) {
        setActiveThemeId(res.active_theme_id);
      }
    } catch {
      setThemes(THEME_CATALOG);
      toast.error('Failed to load themes');
    } finally {
      setLoading(false);
    }
  };

  const applyTheme = async (themeId: string) => {
    try {
      setSavingId(themeId);
      await apiFetch('/api/v1/admin/theme', {
        method: 'PUT',
        body: JSON.stringify({ theme_id: themeId }),
      });
      await setThemeById(themeId);
      setActiveThemeId(themeId);
      toast.success('Theme applied!');
    } catch (e: any) {
      toast.error(e.message || 'Failed to apply theme');
    } finally {
      setSavingId(null);
    }
  };

  if (loading) {
    return <div className="text-gray-400">Loading themes...</div>;
  }

  const currentId = activeThemeId || theme.meta?.id || theme.theme_id;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {themes.map((t) => {
        const isActive = currentId === t.id;
        const isSaving = savingId === t.id;

        return (
          <button
            key={t.id}
            disabled={isSaving}
            onClick={() => !isActive && applyTheme(t.id)}
            className={`relative flex flex-col items-start p-6 rounded-2xl border text-left transition-all ${
              isActive
                ? 'border-theme-primary bg-theme-primary/10 shadow-lg shadow-theme-primary/20'
                : 'border-white/10 bg-theme-surface hover:bg-theme-surface/80 hover:border-white/20'
            } ${isSaving ? 'opacity-60 cursor-wait' : ''}`}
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
