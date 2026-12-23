export interface OfficialSourceEntry {
  id: string;
  name: string;
  country: 'Indonesia' | 'Jepang' | 'Amerika Serikat' | 'Internasional';
  category: 'Bank Sentral' | 'Statistik' | 'Regulator' | 'Fiskal' | 'Multilateral' | 'Pasar';
  url: string;
  feedHint: string;
  reliability: 'Tinggi (Institusi Resmi)';
}

export const OFFICIAL_ECONOMIC_SOURCES: OfficialSourceEntry[] = [
  // Indonesia
  { id: 'bi', name: 'Bank Indonesia (BI)', country: 'Indonesia', category: 'Bank Sentral', url: 'https://www.bi.go.id/', feedHint: 'Suku bunga BI-Rate, inflasi, kurs JISDOR', reliability: 'Tinggi (Institusi Resmi)' },
  { id: 'bps', name: 'Badan Pusat Statistik (BPS)', country: 'Indonesia', category: 'Statistik', url: 'https://www.bps.go.id/', feedHint: 'IHK / inflasi bulanan, pertumbuhan PDB, ketenagakerjaan', reliability: 'Tinggi (Institusi Resmi)' },
  { id: 'ojk', name: 'Otoritas Jasa Keuangan (OJK)', country: 'Indonesia', category: 'Regulator', url: 'https://www.ojk.go.id/', feedHint: 'Regulasi perbankan, literasi & perlindungan konsumen', reliability: 'Tinggi (Institusi Resmi)' },
  { id: 'kemenkeu', name: 'Kementerian Keuangan RI', country: 'Indonesia', category: 'Fiskal', url: 'https://www.kemenkeu.go.id/', feedHint: 'APBN, SBN ritel, kebijakan fiskal', reliability: 'Tinggi (Institusi Resmi)' },
  // Japan
  { id: 'boj', name: 'Bank of Japan (BOJ)', country: 'Jepang', category: 'Bank Sentral', url: 'https://www.boj.or.jp/en/', feedHint: 'Kebijakan suku bunga JPY & stabilitas harga', reliability: 'Tinggi (Institusi Resmi)' },
  { id: 'stat-jp', name: 'Statistics Bureau of Japan', country: 'Jepang', category: 'Statistik', url: 'https://www.stat.go.jp/english/', feedHint: 'CPI Jepang, data tenaga kerja, konsumsi rumah tangga', reliability: 'Tinggi (Institusi Resmi)' },
  { id: 'mof-jp', name: 'Ministry of Finance Japan', country: 'Jepang', category: 'Fiskal', url: 'https://www.mof.go.jp/english/', feedHint: 'Kebijakan valas, neraca perdagangan Jepang', reliability: 'Tinggi (Institusi Resmi)' },
  // United States
  { id: 'fed', name: 'Federal Reserve (Fed)', country: 'Amerika Serikat', category: 'Bank Sentral', url: 'https://www.federalreserve.gov/', feedHint: 'FOMC rate decisions, pernyataan moneter USD', reliability: 'Tinggi (Institusi Resmi)' },
  { id: 'bls', name: 'Bureau of Labor Statistics (BLS)', country: 'Amerika Serikat', category: 'Statistik', url: 'https://www.bls.gov/', feedHint: 'CPI, Non-Farm Payrolls, tingkat pengangguran AS', reliability: 'Tinggi (Institusi Resmi)' },
  { id: 'bea', name: 'Bureau of Economic Analysis (BEA)', country: 'Amerika Serikat', category: 'Statistik', url: 'https://www.bea.gov/', feedHint: 'GDP AS, PCE inflation index', reliability: 'Tinggi (Institusi Resmi)' },
  { id: 'treasury', name: 'U.S. Department of the Treasury', country: 'Amerika Serikat', category: 'Fiskal', url: 'https://home.treasury.gov/', feedHint: 'Imbal hasil Treasury yield curve', reliability: 'Tinggi (Institusi Resmi)' },
  // International
  { id: 'imf', name: 'International Monetary Fund (IMF)', country: 'Internasional', category: 'Multilateral', url: 'https://www.imf.org/', feedHint: 'World Economic Outlook & proyeksi makro global', reliability: 'Tinggi (Institusi Resmi)' },
  { id: 'wb', name: 'World Bank', country: 'Internasional', category: 'Multilateral', url: 'https://www.worldbank.org/', feedHint: 'Data pembangunan ekonomi & komoditas global', reliability: 'Tinggi (Institusi Resmi)' },
  { id: 'oecd', name: 'OECD', country: 'Internasional', category: 'Multilateral', url: 'https://www.oecd.org/', feedHint: 'Indikator ekonomi negara anggota & proyeksi', reliability: 'Tinggi (Institusi Resmi)' },
  { id: 'bis', name: 'Bank for International Settlements (BIS)', country: 'Internasional', category: 'Multilateral', url: 'https://www.bis.org/', feedHint: 'Statistik bank sentral & stabilitas keuangan global', reliability: 'Tinggi (Institusi Resmi)' },
  { id: 'adb', name: 'Asian Development Bank (ADB)', country: 'Internasional', category: 'Multilateral', url: 'https://www.adb.org/', feedHint: 'Asian Development Outlook (ASEAN & Asia)', reliability: 'Tinggi (Institusi Resmi)' },
  { id: 'ecb-fx', name: 'Frankfurter (ECB Reference Rates)', country: 'Internasional', category: 'Pasar', url: 'https://www.frankfurter.app/', feedHint: 'Sumber kurs referensi aktif USD/IDR/JPY pada UANG KAS', reliability: 'Tinggi (Institusi Resmi)' },
];

export const LICENSED_MEDIA_SOURCES = [
  { name: 'TradingView', status: 'Widget publik resmi tersemat', note: 'Data candlestick/grafik bergantung keterlambatan penyedia.' },
  { name: 'Reuters / Bloomberg / FT / Nikkei Asia', status: 'Tautan referensi eksternal (memerlukan lisensi API)', note: 'Tidak dilakukan scraping otomatis demi menghormati lisensi & hak cipta.' },
];
