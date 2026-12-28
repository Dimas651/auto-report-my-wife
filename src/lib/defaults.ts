import {type CompositionBlock, type TrialReport} from '../types';
import {makeId} from './image';

export function suggestReportId(dateIso?: string, seq = 1): string {
  const d = dateIso ? new Date(dateIso) : new Date();
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  const yy = String(safe.getFullYear()).slice(-2);
  const mm = String(safe.getMonth() + 1).padStart(2, '0');
  return `RAD/ETR/${yy}${mm}-${String(seq).padStart(2, '0')}`;
}

export function todayIsoDate(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function createEmptyComposition(index: number): CompositionBlock {
  return {
    id: makeId('comp'),
    label: `Composition ${index}`,
    materials: [
      {id: makeId('mat'), name: '', percent: ''},
      {id: makeId('mat'), name: '', percent: ''},
    ],
    parameterPhotos: [],
    parameterNote: '',
    resultText: '',
    judgement: '',
    metrics: [],
    resultPhotos: [],
  };
}

export function createBlankReport(seq = 1): TrialReport {
  const now = new Date().toISOString();
  const today = todayIsoDate();
  return {
    id: makeId('rpt'),
    createdAt: now,
    updatedAt: now,
    isExample: false,
    companyName: 'PAN ERA',
    companyLogoUrl: '',
    reportTitle: 'Trial Report',
    reportId: suggestReportId(today, seq),
    testingDate: today,
    logbookNo: '',
    machine: 'PL03G03',
    productName: '',
    language: 'en',
    category: 'existing_issue',
    backgroundBrief: '',
    objectiveText: '',
    parameterMode: 'shared',
    processIntroText: '',
    parameterPhotos: [],
    extractedParametersText: '',
    compositions: [createEmptyComposition(1)],
    showMetricsSummary: false,
    metricsSummaryIntro:
      'The use of additives is intended to improve the MFI value. The following are the MFI test results after the trial:',
    conclusionBrief: '',
    conclusionText: '',
    preparedBy: {
      label: 'Dibuat Oleh:',
      role: 'R&D Staff.',
      name: '',
      signatureDataUrl: '',
    },
    approvedBy: {
      label: 'Diketahui Oleh:',
      role: 'R&D Manager',
      name: '',
      signatureDataUrl: '',
    },
  };
}

export function createExampleReports(): TrialReport[] {
  const now = new Date().toISOString();

  const existingIssueExample: TrialReport = {
    id: 'example_rad_etr_2604_03',
    createdAt: now,
    updatedAt: now,
    isExample: true,
    companyName: 'PAN ERA',
    companyLogoUrl: '',
    reportTitle: 'Trial Report',
    reportId: 'RAD/ETR/2604-03',
    testingDate: '2026-04-10',
    logbookNo: '',
    machine: 'PL03G03',
    productName: '611A — Printing 1',
    language: 'en',
    category: 'existing_issue',
    backgroundBrief:
      'Material Printing 1 masuk kategori slow moving dan data pemakaian sebelumnya masih terbatas. Diuji kenaikan komposisi di 611A dari 15% menjadi 50% untuk memastikan performanya.',
    objectiveText:
      'This trial was carried out considering the material is categorized as slow moving and the previous actual usage information was still limited, therefore further validation under actual process conditions was required. Trial was conducted by increasing the usage of "Printing 1" in 611A from 15% to 50% to evaluate the material performance at higher composition usage.\n\nThe trial result will be used to evaluate whether the material can still perform properly at higher composition and to assess the possibility of increasing the usage composition in future applications.',
    parameterMode: 'shared',
    processIntroText: 'The pelletizing process proceeded without any operational issues using processing parameters:',
    parameterPhotos: [],
    extractedParametersText: '',
    compositions: [
      {
        id: 'ex1_c1',
        label: 'Composition 1',
        materials: [
          {id: 'ex1_c1_m1', name: 'Daun warna printing 1', percent: '50'},
          {id: 'ex1_c1_m2', name: 'Daun warna printing super', percent: '24'},
          {id: 'ex1_c1_m3', name: 'Daun warna bs', percent: '25'},
          {id: 'ex1_c1_m4', name: 'Masterbatch', percent: '1'},
        ],
        parameterPhotos: [],
        parameterNote: '',
        resultText:
          'Result showed unstable result. This was possibly caused by contamination issue and the Printing 1 material containing mixed green, blue, and white colors.',
        judgement: 'NG',
        metrics: [{id: 'ex1_c1_met1', label: 'MFI', value: '0.04'}],
        resultPhotos: [],
      },
      {
        id: 'ex1_c2',
        label: 'Composition 2',
        materials: [
          {id: 'ex1_c2_m1', name: 'Daun warna printing 1', percent: '50'},
          {id: 'ex1_c2_m2', name: 'Daun warna printing super', percent: '24'},
          {id: 'ex1_c2_m3', name: 'Daun warna bs', percent: '25'},
          {id: 'ex1_c2_m4', name: 'Masterbatch', percent: '1'},
        ],
        parameterPhotos: [],
        parameterNote: '',
        resultText:
          "With the same composition but improvement was achieved by excluding green color material from the composition and tightening the contamination sorting process during material input. Result showed 'gembos' but only in a very small amount.",
        judgement: 'OK (Conditional)',
        metrics: [{id: 'ex1_c2_met1', label: 'MFI', value: '0.05'}],
        resultPhotos: [],
      },
      {
        id: 'ex1_c3',
        label: 'Composition 3',
        materials: [
          {id: 'ex1_c3_m1', name: 'Daun warna printing 1', percent: '25'},
          {id: 'ex1_c3_m2', name: 'Daun warna printing super', percent: '24'},
          {id: 'ex1_c3_m3', name: 'Daun warna bs', percent: '50'},
          {id: 'ex1_c3_m4', name: 'Masterbatch', percent: '1'},
        ],
        parameterPhotos: [],
        parameterNote: '',
        resultText:
          'Result showed stable bubble condition with better appearance result (Level 2), indicating improved process stability compared to previous compositions.',
        judgement: 'OK',
        metrics: [{id: 'ex1_c3_met1', label: 'MFI', value: '0.06'}],
        resultPhotos: [],
      },
    ],
    showMetricsSummary: true,
    metricsSummaryIntro:
      'The use of additives is intended to improve the MFI value. As the percentage of additive increases, the MFI value is expected to increase accordingly. The following are the MFI test results after the trial:',
    conclusionBrief:
      'Printing 1 masih bisa dipakai. Aman di 15%, bisa naik ke 25% kalau sortir diperketat dan warna hijau dipisah. 50% belum disarankan karena masih gembos.',
    conclusionText:
      'Based on the trial results, Printing 1 material is still usable in production and the concern that the material could not be used has been clarified. The material can be safely applied at 15% with acceptable process performance. Increasing the composition directly to 50% was not recommended, as "gembos" still occurred during processing, although the condition was significantly improved when green color material was excluded and contamination sorting control was tightened. Further trial showed that the composition could still be increased up to 25% under controlled conditions, specifically with stricter contamination sorting and without green color material usage. However, if green color material cannot be separated, the process result is expected to be fluctuative, where gembos may still occur depending on the material color composition received during production. Therefore, the safest recommendation for mixed-color material condition remains at 15% usage composition.',
    preparedBy: {
      label: 'Dibuat Oleh:',
      role: 'R&D Staff.',
      name: 'Hanifah',
      signatureDataUrl: '',
    },
    approvedBy: {
      label: 'Diketahui Oleh:',
      role: 'R&D Manager',
      name: '',
      signatureDataUrl: '',
    },
  };

  const newProductExample: TrialReport = {
    id: 'example_rad_etr_2605_07',
    createdAt: now,
    updatedAt: now,
    isExample: true,
    companyName: 'PAN ERA',
    companyLogoUrl: '',
    reportTitle: 'Trial Report',
    reportId: 'RAD/ETR/2605-07',
    testingDate: '2026-04-10',
    logbookNo: '',
    machine: 'BL03G01',
    productName: 'HDPE ACP 9255 (Kunlun)',
    language: 'en',
    category: 'new_product',
    backgroundBrief:
      'Setiap raw material baru harus melalui uji kelayakan. Diuji virgin HDPE baru grade Kunlun (ACP 9255) untuk menilai kelayakannya di produksi.',
    objectiveText:
      'Each new incoming raw material must undergo a feasibility assessment to determine its suitability for use in our production process. The material evaluated in this trial is new virgin HDPE of Kunlun grade. The objective of this trial is to assess the feasibility of using this material in production.',
    parameterMode: 'per_composition',
    processIntroText: 'The process was carried out under the following parameters:',
    parameterPhotos: [],
    extractedParametersText: '',
    compositions: [
      {
        id: 'ex2_c1',
        label: 'Composition 1',
        materials: [
          {id: 'ex2_c1_m1', name: 'HDPE ACP 9255 (Kunlun)', percent: '70'},
          {id: 'ex2_c1_m2', name: 'Filler BaSO4', percent: '15'},
          {id: 'ex2_c1_m3', name: 'HDPE Pon Bening Spr', percent: '15'},
        ],
        parameterPhotos: [],
        parameterNote: '',
        resultText:
          'The trial process experienced initial disruptions, where the film was breaking intermittently and showed several pinholes and defects. However, these issues were not caused by the trial material itself, but were due to the presence of residual gaps from the previous production. Once the new material feed became stable, the process ran smoothly without any further issues. The film appearance was visually acceptable (ok). The film weight of 6.1 gram/m is within the acceptable tolerance range.',
        judgement: 'OK',
        metrics: [{id: 'ex2_c1_met1', label: 'Film Weight', value: '6.1 gr/m'}],
        resultPhotos: [],
      },
      {
        id: 'ex2_c2',
        label: 'Composition 2',
        materials: [
          {id: 'ex2_c2_m1', name: 'HDPE ACP 9255 (Kunlun)', percent: '85'},
          {id: 'ex2_c2_m2', name: 'Filler BaSO4', percent: '15'},
        ],
        parameterPhotos: [],
        parameterNote: '',
        resultText:
          'The trial ran smoothly, no operational issues during the process. The film appearance was visually acceptable (ok). The film weight of 7.2 gr/m is within the acceptable tolerance range.',
        judgement: 'OK',
        metrics: [{id: 'ex2_c2_met1', label: 'Film Weight', value: '7.2 gr/m'}],
        resultPhotos: [],
      },
    ],
    showMetricsSummary: false,
    metricsSummaryIntro: '',
    conclusionBrief:
      'HDPE ACP 9255 (Kunlun) layak dipakai baik pada komposisi 70% maupun 85% dengan filler BaSO4 15%.',
    conclusionText:
      'Based on the feasibility trial, new virgin HDPE ACP 9255 (Kunlun) is suitable for use in production. Both Composition 1 (70% Kunlun, 15% BaSO4, 15% HDPE Pon Bening Spr) and Composition 2 (85% Kunlun, 15% BaSO4) achieved stable running conditions once the previous residual material cleared, producing visually acceptable film with weights within tolerance (6.1 gr/m and 7.2 gr/m respectively).',
    preparedBy: {
      label: 'Dibuat Oleh:',
      role: 'R&D Staff.',
      name: 'Hanifah',
      signatureDataUrl: '',
    },
    approvedBy: {
      label: 'Diketahui Oleh:',
      role: 'R&D Manager',
      name: '',
      signatureDataUrl: '',
    },
  };

  return [existingIssueExample, newProductExample];
}

export function sumCompositionPercent(comp: CompositionBlock): number {
  return comp.materials.reduce((acc, m) => {
    const num = parseFloat(String(m.percent).replace(',', '.'));
    return Number.isFinite(num) ? acc + num : acc;
  }, 0);
}
