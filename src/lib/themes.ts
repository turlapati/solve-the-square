import type { ThemeId } from '../game/types';

export interface ThemeOption {
  id: ThemeId;
  label: string;
  tagline: string;
  swatchBackground: string;
  metaColor: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'warm-machine',
    label: 'Warm Machine',
    tagline: 'Tactile & Human',
    swatchBackground: 'radial-gradient(circle, #C85A32 0 46%, #F6F4F0 48% 100%)',
    metaColor: '#F6F4F0',
  },
  {
    id: 'signal',
    label: 'Signal',
    tagline: 'High-Contrast Dark',
    swatchBackground: 'radial-gradient(circle, #6366F1 0 46%, #0F1115 48% 100%)',
    metaColor: '#0F1115',
  },
  {
    id: 'clear-reasoning',
    label: 'Clear Reasoning',
    tagline: 'Editorial & Focused',
    swatchBackground: 'radial-gradient(circle, #2563EB 0 46%, #F8FAFC 48% 100%)',
    metaColor: '#F8FAFC',
  },
  {
    id: 'lab-notes',
    label: 'Lab Notes',
    tagline: 'Technical & Crisp',
    swatchBackground: 'radial-gradient(circle, #10B981 0 46%, #F4F6F4 48% 100%)',
    metaColor: '#F4F6F4',
  },
];

const LEGACY_THEME_MAP: Record<string, ThemeId> = {
  bauhaus: 'warm-machine',
  obsidian: 'signal',
  blueprint: 'clear-reasoning',
  matcha: 'lab-notes',
};

export function normalizeThemeId(saved: string | null): ThemeId {
  if (!saved) return 'warm-machine';
  if (
    saved === 'warm-machine' ||
    saved === 'signal' ||
    saved === 'clear-reasoning' ||
    saved === 'lab-notes'
  ) {
    return saved;
  }
  return LEGACY_THEME_MAP[saved] ?? 'warm-machine';
}

export function getThemeMetaColor(theme: ThemeId): string {
  return THEME_OPTIONS.find((t) => t.id === theme)?.metaColor ?? '#F6F4F0';
}
