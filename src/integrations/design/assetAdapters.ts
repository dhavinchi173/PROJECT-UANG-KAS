export interface DesignPlatformAdapter {
  id: 'pinterest' | 'canva' | 'photoshop' | 'figma';
  name: string;
  integrationStatus: 'Local Export Import' | 'Adapter Ready (OAuth Required)';
  supportedFormats: string[];
  honestNote: string;
  referenceUrl: string;
}

export const DESIGN_PLATFORM_ADAPTERS: DesignPlatformAdapter[] = [
  {
    id: 'pinterest',
    name: 'Pinterest',
    integrationStatus: 'Adapter Ready (OAuth Required)',
    supportedFormats: ['Referensi moodboard eksternal', 'Palet inspirasi manual'],
    honestNote: 'Tidak ada koneksi API otomatis atau scraping board privat. Gunakan sebagai referensi visual orisinal.',
    referenceUrl: 'https://developers.pinterest.com/',
  },
  {
    id: 'canva',
    name: 'Canva',
    integrationStatus: 'Local Export Import',
    supportedFormats: ['PNG', 'JPG', 'SVG'],
    honestNote: 'Ekspor aset resmi Anda dari Canva lalu unggah lokal di UANG KAS Studio. Pengeditan proyek Canva native memerlukan SDK resmi.',
    referenceUrl: 'https://www.canva.dev/',
  },
  {
    id: 'photoshop',
    name: 'Adobe Photoshop',
    integrationStatus: 'Local Export Import',
    supportedFormats: ['PNG (transparan)', 'JPG', 'SVG', 'WebP'],
    honestNote: 'Tidak mengedit berkas native PSD di browser. Ekspor aset web terkompresi (≤ 2 MB) untuk mengganti logo/latar brand lokal.',
    referenceUrl: 'https://www.adobe.com/products/photoshop.html',
  },
  {
    id: 'figma',
    name: 'Figma',
    integrationStatus: 'Local Export Import',
    supportedFormats: ['JSON Design Tokens', 'SVG', 'PNG'],
    honestNote: 'Impor token warna/radius JSON secara lokal atau hubungkan token resmi bila FIGMA_ACCESS_TOKEN dikonfigurasi di server.',
    referenceUrl: 'https://www.figma.com/developers',
  },
];

const LOCAL_BRAND_ASSET_KEY = 'uang_kas_brand_asset_preview';

export function validateLocalBrandAsset(file: File): { ok: true } | { ok: false; error: string } {
  const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
  if (!allowed.includes(file.type)) {
    return { ok: false, error: 'Format tidak didukung. Gunakan PNG, JPG, WebP, atau SVG hasil ekspor.' };
  }
  if (file.size > 1.5 * 1024 * 1024) {
    return { ok: false, error: 'Ukuran berkas melebihi 1,5 MB. Optimalkan aset terlebih dahulu.' };
  }
  return { ok: true };
}

export function saveLocalBrandLogoDataUrl(dataUrl: string): void {
  if (!dataUrl.startsWith('data:image/')) return;
  try {
    localStorage.setItem(LOCAL_BRAND_ASSET_KEY, dataUrl);
  } catch {
    // ignore storage quota
  }
}

export function loadLocalBrandLogoDataUrl(): string | null {
  try {
    const val = localStorage.getItem(LOCAL_BRAND_ASSET_KEY);
    return val && val.startsWith('data:image/') ? val : null;
  } catch {
    return null;
  }
}

export function clearLocalBrandLogo(): void {
  try {
    localStorage.removeItem(LOCAL_BRAND_ASSET_KEY);
  } catch {
    // ignore
  }
}
