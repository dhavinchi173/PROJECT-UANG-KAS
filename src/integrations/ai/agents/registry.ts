import type { AiSpecialist } from '../../../types/finance';

export interface AgentDefinition {
  id: string;
  number: string;
  name: string;
  backendSpecialist: AiSpecialist;
  scope: string;
  dataPermission: string;
  readOnlyLedger: true;
  capabilities: string[];
}

export const AI_AGENT_REGISTRY: AgentDefinition[] = [
  {
    id: 'agent-01-personal',
    number: '01',
    name: 'Personal Financial Analyst',
    backendSpecialist: 'cashflow',
    scope: 'Pemasukan, pengeluaran, arus kas, anggaran, likuiditas, dan kesehatan keuangan pribadi.',
    dataPermission: 'Ringkasan agregat bulan aktif (tanpa nomor rekening atau kredensial).',
    readOnlyLedger: true,
    capabilities: ['Analisis Arus Kas', 'Rasio Pengeluaran', 'Evaluasi Anggaran'],
  },
  {
    id: 'agent-02-savings',
    number: '02',
    name: 'Smart Savings Strategist',
    backendSpecialist: 'savings',
    scope: 'Target tabungan, kapasitas setor, konsistensi, dana darurat, dan tenggat waktu.',
    dataPermission: 'Ringkasan target tabungan & cadangan bulanan.',
    readOnlyLedger: true,
    capabilities: ['Dana Darurat', 'Alokasi Tabungan Aman', 'Evaluasi Tenggat'],
  },
  {
    id: 'agent-03-macro',
    number: '03',
    name: 'Global Macroeconomic Analyst',
    backendSpecialist: 'market',
    scope: 'Inflasi, keputusan bank sentral (BI/BOJ/Fed), suku bunga, PDB, dan kebijakan moneter.',
    dataPermission: 'Konteks makro umum & referensi institusi resmi (tanpa transaksi mentah).',
    readOnlyLedger: true,
    capabilities: ['Analisis Kebijakan Moneter', 'Ringkasan Inflasi', 'Dampak Suku Bunga'],
  },
  {
    id: 'agent-04-micro',
    number: '04',
    name: 'Microeconomic News Analyst',
    backendSpecialist: 'market',
    scope: 'Perkembangan sektor industri, tren konsumsi, dan dinamika biaya hidup.',
    dataPermission: 'Konteks kategori pengeluaran teratas (nama & persentase saja).',
    readOnlyLedger: true,
    capabilities: ['Tren Biaya Konsumsi', 'Riset Sektor', 'Implikasi Anggaran'],
  },
  {
    id: 'agent-05-fx',
    number: '05',
    name: 'FX Intelligence Analyst',
    backendSpecialist: 'fx',
    scope: 'USD/IDR, JPY/IDR, USD/JPY, histori kurs ECB, dan skenario sensitivitas nilai tukar.',
    dataPermission: 'Snapshot kurs aktif Frankfurter + konteks tujuan valas pengguna.',
    readOnlyLedger: true,
    capabilities: ['Evaluasi Kurs', 'Skenario Valas', 'Risiko Konversi'],
  },
  {
    id: 'agent-06-market',
    number: '06',
    name: 'Market Research Agent',
    backendSpecialist: 'market',
    scope: 'Indeks global, emas, komoditas, obligasi, dan valas dari sumber resmi/edukasi.',
    dataPermission: 'Watchlist simbol pengguna (tanpa saldo rekening).',
    readOnlyLedger: true,
    capabilities: ['Edukasi Instrumen', 'Konteks Volatilitas', 'Peta Risiko'],
  },
  {
    id: 'agent-07-forecast',
    number: '07',
    name: 'Financial Forecasting Agent',
    backendSpecialist: 'forecast',
    scope: 'Interpretasi proyeksi deterministik, skenario Konservatif/Seimbang/Optimistis.',
    dataPermission: 'Ringkasan deret bulanan & hasil mesin statistik lokal.',
    readOnlyLedger: true,
    capabilities: ['Skenario 6–12 Bulan', 'Sensitivitas Biaya', 'Uji Asumsi'],
  },
  {
    id: 'agent-08-verify',
    number: '08',
    name: 'Financial News Verification Agent',
    backendSpecialist: 'auto',
    scope: 'Memeriksa kejelasan sumber, tanggal publikasi, status VERIFIED vs UNVERIFIED.',
    dataPermission: 'Teks berita atau klaim yang diberikan pengguna.',
    readOnlyLedger: true,
    capabilities: ['Cek Provenans', 'Identifikasi Klaim Spekulatif', 'Label Ketidakpastian'],
  },
  {
    id: 'agent-09-writer',
    number: '09',
    name: 'Financial Report Writer',
    backendSpecialist: 'auto',
    scope: 'Menyusun laporan bulanan, briefing harian, dan ringkasan untuk Research Notebook.',
    dataPermission: 'Snapshot keuangan terotorisasi sesuai periode pilihan.',
    readOnlyLedger: true,
    capabilities: ['Briefing Harian', 'Ringkasan Bulanan', 'Ekspor Catatan Riset'],
  },
  {
    id: 'agent-10-edu',
    number: '10',
    name: 'Financial Education Agent',
    backendSpecialist: 'education',
    scope: 'Menjelaskan inflasi, likuiditas, eksposur kurs, strategi menabung, dan risiko investasi.',
    dataPermission: 'Tidak memerlukan data transaksi pribadi.',
    readOnlyLedger: true,
    capabilities: ['Literasi Dasar', 'Manajemen Risiko', 'Pemisahan Tabungan vs Investasi'],
  },
];

export const ORCHESTRATOR_PIPELINE = [
  'Permintaan Pengguna',
  'Klasifikasi Intensi',
  'Cek Izin & Minimasi Data',
  'Pemilihan Agen Spesialis',
  'Validasi Silang & Sumber',
  'Laporan + Rekomendasi Read-Only',
];
