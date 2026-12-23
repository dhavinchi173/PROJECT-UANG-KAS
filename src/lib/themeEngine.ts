import { z } from 'zod';
import {
  DEFAULT_VISIBLE_WIDGETS,
  type CustomThemeTokens,
  type DashboardDensity,
  type ThemePresetId,
  type WidgetLayoutItem,
} from '../types/finance';

export const FONT_PRESETS: Record<
  CustomThemeTokens['fontPreset'],
  { label: string; display: string; body: string }
> = {
  jakarta_dm: {
    label: 'Plus Jakarta + DM Sans',
    display: '"Plus Jakarta Sans", "Noto Sans JP", ui-sans-serif, system-ui, sans-serif',
    body: '"DM Sans", "Plus Jakarta Sans", "Noto Sans JP", ui-sans-serif, system-ui, sans-serif',
  },
  mono_terminal: {
    label: 'Terminal Monospace (IBM Plex)',
    display: '"Plus Jakarta Sans", "Noto Sans JP", ui-sans-serif, system-ui, sans-serif',
    body: '"IBM Plex Mono", "JetBrains Mono", ui-monospace, monospace',
  },
  editorial_jp: {
    label: 'Editorial + Noto Sans JP',
    display: '"Noto Sans JP", "Plus Jakarta Sans", ui-sans-serif, sans-serif',
    body: '"DM Sans", "Noto Sans JP", ui-sans-serif, sans-serif',
  },
  archivo_inter: {
    label: 'Archivo Black + Inter (V4 Editorial)',
    display: '"Archivo Black", "Plus Jakarta Sans", "Noto Sans JP", ui-sans-serif, sans-serif',
    body: '"Inter", "Plus Jakarta Sans", "Noto Sans JP", ui-sans-serif, sans-serif',
  },
};

export const SHADOW_PRESETS: Record<CustomThemeTokens['shadowStyle'], string> = {
  flat: 'none',
  subtle: '0 1px 2px rgba(0, 0, 0, 0.05)',
  elevated: '0 6px 20px -6px rgba(0, 0, 0, 0.14)',
};

export const BUILT_IN_THEMES: Record<ThemePresetId, { label: string; desc: string; category: string; tokens: CustomThemeTokens }> = {
  light: {
    label: 'Institutional Light',
    desc: 'Ivory bersih, kontras tinggi, aksen Burgundy klasik.',
    category: 'Institutional Finance',
    tokens: {
      canvas: '#F8F6F0',
      surface: '#FFFFFF',
      surfaceMuted: '#F1EFEA',
      border: '#E2DDD4',
      text: '#171614',
      muted: '#625D54',
      accent: '#6D001A',
      accentText: '#FFFFFF',
      radiusPx: 10,
      fontPreset: 'jakarta_dm',
      shadowStyle: 'flat',
      isDarkBase: false,
    },
  },
  dark: {
    label: 'Charcoal Terminal',
    desc: 'Charcoal hangat untuk analisis fokus jangka panjang.',
    category: 'Dark Terminal',
    tokens: {
      canvas: '#171614',
      surface: '#201F1C',
      surfaceMuted: '#292723',
      border: '#33312C',
      text: '#F4F2EE',
      muted: '#A6A096',
      accent: '#6D001A',
      accentText: '#FFFFFF',
      radiusPx: 10,
      fontPreset: 'jakarta_dm',
      shadowStyle: 'flat',
      isDarkBase: true,
    },
  },
  oled: {
    label: 'OLED Pure Black',
    desc: 'Hitam murni hemat daya layar OLED dengan aksen Emas.',
    category: 'Dark Terminal',
    tokens: {
      canvas: '#000000',
      surface: '#0D0D0D',
      surfaceMuted: '#161616',
      border: '#262626',
      text: '#FAFAFA',
      muted: '#9B9B9B',
      accent: '#C49A50',
      accentText: '#171614',
      radiusPx: 6,
      fontPreset: 'mono_terminal',
      shadowStyle: 'flat',
      isDarkBase: true,
    },
  },
  editorial: {
    label: 'V4 Editorial Brutalist',
    desc: 'Kertas hangat #F7F3EA/#F1E8D5, tinta #171614, aksen Oranye #F06432.',
    category: 'Editorial Finance',
    tokens: {
      canvas: '#F7F3EA',
      surface: '#FBF8F2',
      surfaceMuted: '#F1E8D5',
      border: '#CBBFA7',
      text: '#171614',
      muted: '#5C5345',
      accent: '#F06432',
      accentText: '#FFFFFF',
      radiusPx: 4,
      fontPreset: 'archivo_inter',
      shadowStyle: 'flat',
      isDarkBase: false,
    },
  },
  burgundy: {
    label: 'Burgundy Institutional',
    desc: 'Nuansa institusional Deep Burgundy dengan aksen Emas #C49A50.',
    category: 'Luxury Financial',
    tokens: {
      canvas: '#1A0409',
      surface: '#26070E',
      surfaceMuted: '#330A14',
      border: '#4D1523',
      text: '#F8F2EC',
      muted: '#C6A9AE',
      accent: '#C49A50',
      accentText: '#1A0409',
      radiusPx: 8,
      fontPreset: 'jakarta_dm',
      shadowStyle: 'subtle',
      isDarkBase: true,
    },
  },
  custom: {
    label: 'Custom User Theme',
    desc: 'Palet warna, tipografi, dan sudut yang Anda rancang sendiri.',
    category: 'Minimal Finance',
    tokens: {
      canvas: '#F5F6F8',
      surface: '#FFFFFF',
      surfaceMuted: '#EAECEF',
      border: '#D5D9E0',
      text: '#14171A',
      muted: '#5A6472',
      accent: '#3975DB',
      accentText: '#FFFFFF',
      radiusPx: 8,
      fontPreset: 'jakarta_dm',
      shadowStyle: 'flat',
      isDarkBase: false,
    },
  },
};

export interface MarketplaceTemplate {
  id: string;
  name: string;
  category: string;
  basePreset: ThemePresetId;
  density: DashboardDensity;
  description: string;
  tokens: CustomThemeTokens;
}

export const THEME_MARKETPLACE: MarketplaceTemplate[] = [
  {
    id: 'minimal-finance',
    name: 'Monolith Minimal',
    category: 'Minimal Finance',
    basePreset: 'light',
    density: 'comfortable',
    description: 'Ruang kosong lega dengan garis tipis 1px.',
    tokens: { ...BUILT_IN_THEMES.light.tokens, canvas: '#FAFAFA', border: '#E4E4E7', accent: '#171614', radiusPx: 4 },
  },
  {
    id: 'institutional-desk',
    name: 'Institutional Desk',
    category: 'Institutional Finance',
    basePreset: 'light',
    density: 'compact',
    description: 'Grid rapat untuk pemantauan arus kas harian.',
    tokens: { ...BUILT_IN_THEMES.light.tokens },
  },
  {
    id: 'editorial-paper',
    name: 'V4 Editorial Brutalist',
    category: 'Editorial Finance',
    basePreset: 'editorial',
    density: 'comfortable',
    description: 'Palet #F7F3EA, #F1E8D5, Ink #171614 & Orange #F06432.',
    tokens: { ...BUILT_IN_THEMES.editorial.tokens },
  },
  {
    id: 'v4-command-dark',
    name: 'Command Center Dark (V4)',
    category: 'Dark Terminal',
    basePreset: 'dark',
    density: 'compact',
    description: 'Terminal gelap #0E0E0F dengan aksen Oranye Fintech #F06432.',
    tokens: {
      canvas: '#0E0E0F',
      surface: '#161618',
      surfaceMuted: '#202023',
      border: '#2D2D32',
      text: '#F4F2EE',
      muted: '#9A968F',
      accent: '#F06432',
      accentText: '#FFFFFF',
      radiusPx: 6,
      fontPreset: 'archivo_inter',
      shadowStyle: 'flat',
      isDarkBase: true,
    },
  },
  {
    id: 'dark-terminal-pro',
    name: 'Charcoal Terminal',
    category: 'Dark Terminal',
    basePreset: 'dark',
    density: 'compact',
    description: 'Kanvas gelap rendah silau untuk riset malam hari.',
    tokens: { ...BUILT_IN_THEMES.dark.tokens },
  },
  {
    id: 'modern-brutalist',
    name: 'Sharp Brutalist',
    category: 'Modern Brutalist',
    basePreset: 'light',
    density: 'compact',
    description: 'Sudut tajam 0px dengan kontras hitam-burgundy.',
    tokens: { ...BUILT_IN_THEMES.light.tokens, radiusPx: 0, border: '#262626', accent: '#6D001A' },
  },
  {
    id: 'japanese-minimal',
    name: 'Kanso (Japanese Minimal)',
    category: 'Japanese Minimalist',
    basePreset: 'light',
    density: 'comfortable',
    description: 'Harmoni abu-hangat lembut dan aksen tinta gelap.',
    tokens: {
      canvas: '#F4F1EC',
      surface: '#FFFFFF',
      surfaceMuted: '#EAE5DC',
      border: '#D8D1C5',
      text: '#22201D',
      muted: '#6E685F',
      accent: '#2B3A42',
      accentText: '#FFFFFF',
      radiusPx: 6,
      fontPreset: 'editorial_jp',
      shadowStyle: 'flat',
      isDarkBase: false,
    },
  },
  {
    id: 'retro-industrial',
    name: 'Amber Instrument',
    category: 'Retro Industrial',
    basePreset: 'oled',
    density: 'compact',
    description: 'Terinspirasi instrumen kuantitatif era analog.',
    tokens: { ...BUILT_IN_THEMES.oled.tokens, canvas: '#11100E', surface: '#191815', border: '#322F28' },
  },
  {
    id: 'luxury-burgundy',
    name: 'Burgundy Reserve',
    category: 'Luxury Financial',
    basePreset: 'burgundy',
    density: 'comfortable',
    description: 'Deep Burgundy #3B0010 dengan aksen Gold #C49A50.',
    tokens: { ...BUILT_IN_THEMES.burgundy.tokens },
  },
];

export const DEFAULT_WIDGET_LAYOUT: WidgetLayoutItem[] = DEFAULT_VISIBLE_WIDGETS.map((id) => ({
  id,
  visible: true,
  span: id === 'cashflow_chart' || id === 'summary_cards' || id === 'recent_transactions' ? 2 : 1,
  chartType: id === 'cashflow_chart' ? 'bar' : id === 'category_chart' ? 'pie' : undefined,
}));

export const WORKSPACE_PRESETS: Array<{
  id: string;
  name: string;
  desc: string;
  density: DashboardDensity;
  themePreset: ThemePresetId;
  layout: WidgetLayoutItem[];
}> = [
  {
    id: 'personal_finance',
    name: 'Personal Finance',
    desc: 'Seimbang untuk pemantauan harian saldo, anggaran, dan transaksi.',
    density: 'comfortable',
    themePreset: 'light',
    layout: DEFAULT_WIDGET_LAYOUT,
  },
  {
    id: 'savings_focus',
    name: 'Savings Focus',
    desc: 'Menonjolkan target tabungan, batas harian, dan arus kas.',
    density: 'comfortable',
    themePreset: 'editorial',
    layout: [
      { id: 'summary_cards', visible: true, span: 2 },
      { id: 'goals_preview', visible: true, span: 2 },
      { id: 'daily_limit', visible: true, span: 1 },
      { id: 'priorities', visible: true, span: 1 },
      { id: 'cashflow_chart', visible: true, span: 2, chartType: 'area' },
      { id: 'category_chart', visible: false, span: 1, chartType: 'pie' },
      { id: 'recent_transactions', visible: true, span: 2 },
    ],
  },
  {
    id: 'global_market',
    name: 'Global Market',
    desc: 'Tampilan terminal gelap rapat untuk pemantauan kurs dan grafik.',
    density: 'compact',
    themePreset: 'dark',
    layout: [
      { id: 'summary_cards', visible: true, span: 2 },
      { id: 'cashflow_chart', visible: true, span: 2, chartType: 'area' },
      { id: 'category_chart', visible: true, span: 1, chartType: 'pie' },
      { id: 'priorities', visible: true, span: 1 },
      { id: 'recent_transactions', visible: true, span: 2 },
      { id: 'daily_limit', visible: false, span: 1 },
      { id: 'goals_preview', visible: true, span: 1 },
    ],
  },
  {
    id: 'financial_analyst',
    name: 'Financial Analyst',
    desc: 'Kepadatan tinggi dengan semua grafik & peringatan aktif.',
    density: 'compact',
    themePreset: 'oled',
    layout: DEFAULT_WIDGET_LAYOUT.map((w) => ({ ...w, visible: true })),
  },
  {
    id: 'minimalist',
    name: 'Minimalist',
    desc: 'Fokus hanya pada saldo, batas harian, dan transaksi terbaru.',
    density: 'comfortable',
    themePreset: 'light',
    layout: [
      { id: 'summary_cards', visible: true, span: 2 },
      { id: 'daily_limit', visible: true, span: 1 },
      { id: 'recent_transactions', visible: true, span: 2 },
      { id: 'cashflow_chart', visible: false, span: 2 },
      { id: 'category_chart', visible: false, span: 1 },
      { id: 'goals_preview', visible: false, span: 1 },
      { id: 'priorities', visible: false, span: 1 },
    ],
  },
  {
    id: 'shared_savings',
    name: 'Shared Savings',
    desc: 'Sorotan target bersama dan prioritas komitmen rutin.',
    density: 'comfortable',
    themePreset: 'burgundy',
    layout: [
      { id: 'summary_cards', visible: true, span: 2 },
      { id: 'goals_preview', visible: true, span: 2 },
      { id: 'priorities', visible: true, span: 1 },
      { id: 'daily_limit', visible: true, span: 1 },
      { id: 'cashflow_chart', visible: true, span: 2, chartType: 'bar' },
      { id: 'category_chart', visible: true, span: 1 },
      { id: 'recent_transactions', visible: true, span: 2 },
    ],
  },
  {
    id: 'investor_edu',
    name: 'Investor Education',
    desc: 'Kombinasi arus kas historis dan ringkasan aset aman.',
    density: 'comfortable',
    themePreset: 'editorial',
    layout: [
      { id: 'summary_cards', visible: true, span: 2 },
      { id: 'cashflow_chart', visible: true, span: 2, chartType: 'area' },
      { id: 'category_chart', visible: true, span: 1, chartType: 'pie' },
      { id: 'goals_preview', visible: true, span: 1 },
      { id: 'priorities', visible: true, span: 1 },
      { id: 'daily_limit', visible: true, span: 1 },
      { id: 'recent_transactions', visible: true, span: 2 },
    ],
  },
];

const hexSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const CustomThemeSchema = z.object({
  canvas: hexSchema,
  surface: hexSchema,
  surfaceMuted: hexSchema,
  border: hexSchema,
  text: hexSchema,
  muted: hexSchema,
  accent: hexSchema,
  accentText: hexSchema,
  radiusPx: z.number().int().min(0).max(20),
  fontPreset: z.enum(['jakarta_dm', 'mono_terminal', 'editorial_jp', 'archivo_inter']),
  shadowStyle: z.enum(['flat', 'subtle', 'elevated']),
  isDarkBase: z.boolean(),
});

export function applyThemeToDocument(
  preset: ThemePresetId,
  customTokens?: CustomThemeTokens | null,
  density: DashboardDensity = 'comfortable',
  sidebarCollapsed = false,
) {
  const root = document.documentElement;
  const activeTokens =
    preset === 'custom' && customTokens
      ? customTokens
      : BUILT_IN_THEMES[preset]?.tokens ?? BUILT_IN_THEMES.light.tokens;

  root.dataset.theme = preset;
  root.dataset.density = density;
  root.classList.toggle('dark', activeTokens.isDarkBase);

  root.style.setProperty('--uk-canvas', activeTokens.canvas);
  root.style.setProperty('--uk-surface', activeTokens.surface);
  root.style.setProperty('--uk-surface-muted', activeTokens.surfaceMuted);
  root.style.setProperty('--uk-border', activeTokens.border);
  root.style.setProperty('--uk-text', activeTokens.text);
  root.style.setProperty('--uk-muted', activeTokens.muted);
  root.style.setProperty('--uk-accent', activeTokens.accent);
  root.style.setProperty('--uk-accent-hover', activeTokens.accent);
  root.style.setProperty('--uk-accent-text', activeTokens.accentText);
  root.style.setProperty('--uk-radius', `${activeTokens.radiusPx}px`);
  root.style.setProperty('--uk-shadow', SHADOW_PRESETS[activeTokens.shadowStyle]);
  root.style.setProperty('--uk-sidebar-width', sidebarCollapsed ? '68px' : '240px');

  const fonts = FONT_PRESETS[activeTokens.fontPreset] ?? FONT_PRESETS.jakarta_dm;
  root.style.setProperty('--uk-font-display', fonts.display);
  root.style.setProperty('--uk-font-body', fonts.body);
}

const STUDIO_STORAGE_KEY = 'uang_kas_studio_v2';

export interface LocalStudioState {
  themePreset: ThemePresetId;
  customTokens: CustomThemeTokens;
  widgetLayout: WidgetLayoutItem[];
  density: DashboardDensity;
  sidebarCollapsed: boolean;
}

export function loadLocalStudioState(): LocalStudioState {
  try {
    const raw = localStorage.getItem(STUDIO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalStudioState>;
      const validTokens = CustomThemeSchema.safeParse(parsed.customTokens);
      return {
        themePreset: parsed.themePreset && parsed.themePreset in BUILT_IN_THEMES ? parsed.themePreset : 'light',
        customTokens: validTokens.success ? validTokens.data : BUILT_IN_THEMES.custom.tokens,
        widgetLayout: Array.isArray(parsed.widgetLayout) && parsed.widgetLayout.length > 0 ? parsed.widgetLayout : DEFAULT_WIDGET_LAYOUT,
        density: parsed.density === 'compact' ? 'compact' : 'comfortable',
        sidebarCollapsed: Boolean(parsed.sidebarCollapsed),
      };
    }
  } catch {
    // Fallback to clean defaults
  }
  return {
    themePreset: 'light',
    customTokens: BUILT_IN_THEMES.custom.tokens,
    widgetLayout: DEFAULT_WIDGET_LAYOUT,
    density: 'comfortable',
    sidebarCollapsed: false,
  };
}

export function saveLocalStudioState(state: LocalStudioState) {
  try {
    localStorage.setItem(STUDIO_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues
  }
}

export function parseImportedThemeJson(raw: string): { ok: true; tokens: CustomThemeTokens; name?: string } | { ok: false; error: string } {
  try {
    const obj = JSON.parse(raw) as { name?: unknown; tokens?: unknown };
    const candidate = obj?.tokens ?? obj;
    const res = CustomThemeSchema.safeParse(candidate);
    if (!res.success) {
      return { ok: false, error: 'Skema JSON tema tidak valid. Pastikan kode warna format #RRGGBB.' };
    }
    const name = typeof obj?.name === 'string' ? obj.name.slice(0, 60) : undefined;
    return { ok: true, tokens: res.data, name };
  } catch {
    return { ok: false, error: 'Berkas JSON tidak dapat dibaca.' };
  }
}
