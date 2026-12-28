export type TrialCategory = 'new_product' | 'existing_issue' | 'recomposition';

export type ReportLanguage = 'en' | 'id';

export type JudgementType = 'OK' | 'OK (Conditional)' | 'NG' | 'On Progress' | '';

export interface ReportPhoto {
  id: string;
  dataUrl: string;
  caption: string;
  mimeType: string;
  name?: string;
}

export interface MaterialRow {
  id: string;
  name: string;
  percent: string;
}

export interface MetricRow {
  id: string;
  label: string;
  value: string;
}

export interface CompositionBlock {
  id: string;
  label: string;
  materials: MaterialRow[];
  parameterPhotos: ReportPhoto[];
  parameterNote: string;
  resultText: string;
  judgement: JudgementType;
  metrics: MetricRow[];
  resultPhotos: ReportPhoto[];
}

export interface SignatureBlock {
  label: string;
  role: string;
  name: string;
  signatureDataUrl: string;
}

export interface TrialReport {
  id: string;
  updatedAt: string;
  createdAt: string;
  isExample?: boolean;

  // Header metadata
  companyName: string;
  companyLogoUrl: string;
  reportTitle: string;
  reportId: string;
  testingDate: string;
  logbookNo: string;
  machine: string;
  productName: string;
  language: ReportLanguage;

  // 1. Background Category (3 choices)
  category: TrialCategory;

  // 2. Background & Objective (brief -> AI expanded)
  backgroundBrief: string;
  objectiveText: string;

  // 3. Global Parameter Photos & Notes
  parameterMode: 'shared' | 'per_composition';
  processIntroText: string;
  parameterPhotos: ReportPhoto[];
  extractedParametersText: string;

  // 4. Compositions & Results
  compositions: CompositionBlock[];
  showMetricsSummary: boolean;
  metricsSummaryIntro: string;

  // 5. Conclusion & Recommendation
  conclusionBrief: string;
  conclusionText: string;

  // Sign-off footer
  preparedBy: SignatureBlock;
  approvedBy: SignatureBlock;
}

export const CATEGORY_META: Record<
  TrialCategory,
  {
    id: TrialCategory;
    label: string;
    shortLabel: string;
    subtitle: string;
    briefPlaceholder: string;
    examples: string[];
  }
> = {
  new_product: {
    id: 'new_product',
    label: 'Produk Baru',
    shortLabel: 'Produk Baru',
    subtitle: 'Uji kelayakan bahan baku baru, grade baru, atau sample supplier baru sebelum masuk produksi rutin.',
    briefPlaceholder:
      'Contoh: Trial bahan baku virgin HDPE ACP 9255 grade Kunlun dari supplier baru untuk melihat apakah cocok dipakai di proses produksi dan stabilitas filmnya bagus.',
    examples: [
      'Uji kelayakan virgin HDPE grade baru dari supplier baru',
      'Evaluasi sample material baru dari pameran / vendor',
    ],
  },
  existing_issue: {
    id: 'existing_issue',
    label: 'Produk Existing Bermasalah',
    shortLabel: 'Existing Bermasalah',
    subtitle: 'Validasi & penyelesaian masalah produk aktif seperti bau, bintik, warna, MFI, gembos, atau stok slow moving.',
    briefPlaceholder:
      'Contoh: Stok material Printing 1 kategori slow moving dan datanya masih terbatas. Coba naikkan pemakaiannya di 611A dari 15% ke 50% untuk memastikan masih aman atau muncul gembos.',
    examples: [
      'Validasi kenaikan % material slow moving yang dicurigai bikin gembos',
      'Evaluasi masalah bau kimia / bintik / warna keabu-abuan pada produk existing',
    ],
  },
  recomposition: {
    id: 'recomposition',
    label: 'Rekomposisi Bahan',
    shortLabel: 'Rekomposisi Bahan',
    subtitle: 'Alternatif formula untuk efisiensi harga/biaya atau optimasi stok, bukan karena adanya problem mutu.',
    briefPlaceholder:
      'Contoh: Mencari alternatif komposisi untuk produk Hitam Ekonomis agar harga HPP lebih efisien dengan tetap menjaga output stabil, tidak gembos, dan penampilan masuk standar.',
    examples: [
      'Substitusi sebagian bahan utama ke grade lebih ekonomis untuk turun harga',
      'Uji komposisi alternatif untuk mengoptimalkan pemakaian stok gudang',
    ],
  },
};

export const COMMON_MACHINES = [
  'PL03G03',
  'PL02G03',
  'PL02G02',
  'PL0102G03',
  'BL03G01',
  'BLXXG01',
  'WG03',
  'DCP RnD',
  'DCP G2',
  'LAB RND',
];
