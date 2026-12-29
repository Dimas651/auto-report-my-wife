import React, {useRef, useState} from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  PenTool,
  Plus,
  ScanText,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  CATEGORY_META,
  COMMON_MACHINES,
  type CompositionBlock,
  type JudgementType,
  type ReportLanguage,
  type TrialCategory,
  type TrialReport,
} from '../types';
import {createEmptyComposition, sumCompositionPercent} from '../lib/defaults';
import {extractBase64Payload, fileToReportPhoto, makeId} from '../lib/image';
import {PhotoDropzone} from './PhotoDropzone';
import {SignaturePadModal} from './SignaturePadModal';

interface ReportEditorProps {
  report: TrialReport;
  onChange: (next: TrialReport) => void;
}

const JUDGEMENT_OPTIONS: JudgementType[] = ['OK', 'OK (Conditional)', 'NG', 'On Progress'];

export function ReportEditor({report, onChange}: ReportEditorProps) {
  const [showDocDetails, setShowDocDetails] = useState(true);
  const [aiLoading, setAiLoading] = useState<string | null>(null);
  const [aiError, setAiError] = useState<{section: string; message: string} | null>(null);
  const [sigTarget, setSigTarget] = useState<'preparedBy' | 'approvedBy' | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  function patch(partial: Partial<TrialReport>) {
    onChange({
      ...report,
      ...partial,
      isExample: false,
      updatedAt: new Date().toISOString(),
    });
  }

  function updateComposition(id: string, updater: (c: CompositionBlock) => CompositionBlock) {
    patch({
      compositions: report.compositions.map((c) => (c.id === id ? updater(c) : c)),
    });
  }

  function addComposition() {
    patch({
      compositions: [...report.compositions, createEmptyComposition(report.compositions.length + 1)],
    });
  }

  function duplicateComposition(comp: CompositionBlock) {
    const idx = report.compositions.findIndex((c) => c.id === comp.id);
    const cloned: CompositionBlock = {
      ...comp,
      id: makeId('comp'),
      label: `Composition ${report.compositions.length + 1}`,
      materials: comp.materials.map((m) => ({...m, id: makeId('mat')})),
      metrics: comp.metrics.map((m) => ({...m, id: makeId('met')})),
      parameterPhotos: comp.parameterPhotos.map((p) => ({...p, id: makeId('img')})),
      resultPhotos: [],
    };
    const next = [...report.compositions];
    next.splice(idx + 1, 0, cloned);
    patch({compositions: next});
  }

  function removeComposition(id: string) {
    if (report.compositions.length <= 1) return;
    patch({compositions: report.compositions.filter((c) => c.id !== id)});
  }

  async function postAiJson(url: string, payload: unknown, fallbackError: string): Promise<string> {
    const res = await fetch(url, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
    });

    const rawText = await res.text();
    let data: {text?: string; error?: string} | null = null;
    if (rawText.trim()) {
      try {
        data = JSON.parse(rawText) as {text?: string; error?: string};
      } catch {
        data = null;
      }
    }

    if (!res.ok) {
      if (data?.error) throw new Error(data.error);
      if (res.status === 404) {
        throw new Error(
          'Endpoint AI tidak ditemukan (404). Pastikan aplikasi di-deploy lengkap dengan Netlify Functions & file netlify.toml, lalu set GEMINI_API_KEY di Environment Variables.'
        );
      }
      if (res.status === 502 || res.status === 504) {
        throw new Error('Server AI timeout atau sedang tidak merespons. Coba beberapa saat lagi.');
      }
      throw new Error(`${fallbackError} (HTTP ${res.status})`);
    }

    if (!data?.text) {
      throw new Error(
        data?.error ||
          'Respons server AI kosong atau tidak valid. Pastikan backend/Netlify Function aktif dan GEMINI_API_KEY sudah diatur.'
      );
    }

    return data.text;
  }

  async function handleExpandBackground() {
    if (!report.backgroundBrief.trim()) {
      setAiError({
        section: 'background',
        message: 'Ketik dulu penjelasan singkat background trial sebelum meminta AI mengembangkan.',
      });
      return;
    }
    setAiError(null);
    setAiLoading('background');
    try {
      const compSummary = report.compositions
        .map((c, idx) => {
          const mats = c.materials
            .filter((m) => m.name.trim())
            .map((m) => `${m.name} ${m.percent}%`)
            .join(', ');
          return mats ? `${c.label || `Composition ${idx + 1}`}: ${mats}` : '';
        })
        .filter(Boolean)
        .join(' | ');

      const text = await postAiJson(
        '/api/ai/expand-background',
        {
          category: report.category,
          brief: report.backgroundBrief,
          product: report.productName,
          machine: report.machine,
          language: report.language,
          compositionsSummary: compSummary,
        },
        'Gagal mengembangkan background dengan AI.'
      );
      patch({objectiveText: text});
    } catch (err) {
      setAiError({
        section: 'background',
        message: err instanceof Error ? err.message : 'Gagal terhubung ke layanan AI.',
      });
    } finally {
      setAiLoading(null);
    }
  }

  async function handleExtractParams(targetCompId?: string) {
    const photos = targetCompId
      ? report.compositions.find((c) => c.id === targetCompId)?.parameterPhotos ?? []
      : report.parameterPhotos;

    if (photos.length === 0) {
      setAiError({
        section: targetCompId ? `param_${targetCompId}` : 'parameters',
        message: 'Unggah minimal satu foto parameter mesin terlebih dahulu.',
      });
      return;
    }

    const loadKey = targetCompId ? `param_${targetCompId}` : 'parameters';
    setAiError(null);
    setAiLoading(loadKey);
    try {
      const images = photos.slice(0, 6).map((p) => extractBase64Payload(p.dataUrl));
      const text = await postAiJson(
        '/api/ai/extract-parameters',
        {images, language: report.language},
        'Gagal membaca parameter dari foto.'
      );
      if (targetCompId) {
        updateComposition(targetCompId, (c) => ({
          ...c,
          parameterNote: c.parameterNote ? `${c.parameterNote}\n${text}` : text,
        }));
      } else {
        patch({extractedParametersText: text});
      }
    } catch (err) {
      setAiError({
        section: loadKey,
        message: err instanceof Error ? err.message : 'Gagal membaca foto parameter.',
      });
    } finally {
      setAiLoading(null);
    }
  }

  async function handlePolishResult(comp: CompositionBlock) {
    if (!comp.resultText.trim()) {
      setAiError({
        section: `result_${comp.id}`,
        message: 'Ketik dulu catatan hasil komposisi ini sebelum dirapikan AI.',
      });
      return;
    }
    setAiError(null);
    setAiLoading(`result_${comp.id}`);
    try {
      const text = await postAiJson(
        '/api/ai/polish-result',
        {
          category: report.category,
          compositionName: comp.label,
          materials: comp.materials.map((m) => ({name: m.name, percent: m.percent})),
          rawResult: comp.resultText,
          judgement: comp.judgement,
          metrics: comp.metrics.map((m) => ({label: m.label, value: m.value})),
          language: report.language,
        },
        'Gagal merapikan catatan hasil.'
      );
      updateComposition(comp.id, (c) => ({...c, resultText: text}));
    } catch (err) {
      setAiError({
        section: `result_${comp.id}`,
        message: err instanceof Error ? err.message : 'Gagal terhubung ke layanan AI.',
      });
    } finally {
      setAiLoading(null);
    }
  }

  async function handleGenerateConclusion() {
    setAiError(null);
    setAiLoading('conclusion');
    try {
      const text = await postAiJson(
        '/api/ai/generate-conclusion',
        {
          category: report.category,
          objective: report.objectiveText || report.backgroundBrief,
          product: report.productName,
          rawConclusion: report.conclusionBrief,
          language: report.language,
          compositions: report.compositions.map((c) => ({
            title: c.label,
            materials: c.materials.map((m) => ({name: m.name, percent: m.percent})),
            resultText: c.resultText,
            judgement: c.judgement,
            metrics: c.metrics.map((m) => ({label: m.label, value: m.value})),
          })),
        },
        'Gagal menyusun kesimpulan.'
      );
      patch({conclusionText: text});
    } catch (err) {
      setAiError({
        section: 'conclusion',
        message: err instanceof Error ? err.message : 'Gagal terhubung ke layanan AI.',
      });
    } finally {
      setAiLoading(null);
    }
  }

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const photo = await fileToReportPhoto(file);
    patch({companyLogoUrl: photo.dataUrl});
    e.target.value = '';
  }

  const activeCategoryMeta = CATEGORY_META[report.category];

  return (
    <div className="space-y-6 pb-16">
      {/* Collapsible document header metadata */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <button
          type="button"
          onClick={() => setShowDocDetails((v) => !v)}
          className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
        >
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900">Identitas Dokumen</h2>
            <p className="text-xs text-slate-500 mt-0.5 truncate tabular-nums">
              {report.reportId || 'Belum ada ID'} · {report.productName || 'Produk belum diisi'} ·{' '}
              {report.language === 'id' ? 'Bahasa Indonesia' : 'English'}
            </p>
          </div>
          {showDocDetails ? (
            <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
          )}
        </button>

        {showDocDetails && (
          <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">ID Laporan</span>
                <input
                  type="text"
                  value={report.reportId}
                  onChange={(e) => patch({reportId: e.target.value})}
                  placeholder="RAD/ETR/2612-01"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Tanggal Uji</span>
                <input
                  type="date"
                  value={report.testingDate}
                  onChange={(e) => patch({testingDate: e.target.value})}
                  className="w-full px-3 py-2 text-sm tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Bahasa Laporan</span>
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md">
                  {(
                    [
                      {id: 'en', label: 'English'},
                      {id: 'id', label: 'Indonesia'},
                    ] as Array<{id: ReportLanguage; label: string}>
                  ).map((lang) => (
                    <button
                      key={lang.id}
                      type="button"
                      onClick={() => patch({language: lang.id})}
                      className={`py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                        report.language === lang.id
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>
              </label>

              <label className="block space-y-1 sm:col-span-2 lg:col-span-1">
                <span className="text-xs font-medium text-slate-700">Produk / Material</span>
                <input
                  type="text"
                  value={report.productName}
                  onChange={(e) => patch({productName: e.target.value})}
                  placeholder="cth: 611A, HDPE ACP 9255"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Mesin / Line</span>
                <input
                  type="text"
                  list="common-machines-list"
                  value={report.machine}
                  onChange={(e) => patch({machine: e.target.value})}
                  placeholder="cth: PL03G03"
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                />
                <datalist id="common-machines-list">
                  {COMMON_MACHINES.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">No. Logbook (opsional)</span>
                <input
                  type="text"
                  value={report.logbookNo}
                  onChange={(e) => patch({logbookNo: e.target.value})}
                  placeholder="cth: T1103"
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500">Perusahaan:</span>
                <input
                  type="text"
                  value={report.companyName}
                  onChange={(e) => patch({companyName: e.target.value})}
                  className="px-2 py-1 text-xs font-semibold text-slate-800 border border-slate-200 rounded w-28 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {report.companyLogoUrl ? 'Ganti Logo' : 'Upload Logo Kustom'}
                </button>
                {report.companyLogoUrl && (
                  <button
                    type="button"
                    onClick={() => patch({companyLogoUrl: ''})}
                    className="text-xs text-red-600 hover:text-red-700 cursor-pointer"
                  >
                    Pakai Logo Default
                  </button>
                )}
                <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Step 1: 3 Background Types */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">01. Jenis Background Trial</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pilih dasar jalannya trial agar struktur narasi AI sesuai dengan tujuan laporan.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {(['new_product', 'existing_issue', 'recomposition'] as TrialCategory[]).map((catId) => {
            const meta = CATEGORY_META[catId];
            const active = report.category === catId;
            return (
              <button
                key={catId}
                type="button"
                onClick={() => patch({category: catId})}
                className={`text-left p-4 rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'border-blue-700 bg-blue-50/60 ring-1 ring-blue-700'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-sm font-semibold ${active ? 'text-blue-900' : 'text-slate-900'}`}>
                    {meta.label}
                  </span>
                  <span
                    className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                      active ? 'border-blue-700 bg-blue-700' : 'border-slate-300'
                    }`}
                  >
                    {active && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{meta.subtitle}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Step 2: Background explanation + AI expand */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">02. Background & Tujuan Trial</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tulis alasan trial secara singkat, lalu biarkan AI menyusunnya menjadi paragraf formal di laporan.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExpandBackground}
            disabled={aiLoading === 'background'}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 rounded-md transition-colors shrink-0 whitespace-nowrap cursor-pointer"
          >
            {aiLoading === 'background' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Wand2 className="w-3.5 h-3.5" />
            )}
            Kembangkan dengan AI
          </button>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-700">
            Catatan singkat Anda ({activeCategoryMeta.shortLabel})
          </span>
          <textarea
            rows={3}
            value={report.backgroundBrief}
            onChange={(e) => patch({backgroundBrief: e.target.value})}
            placeholder={activeCategoryMeta.briefPlaceholder}
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent resize-y"
          />
        </label>

        {aiError?.section === 'background' && (
          <div className="px-3.5 py-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
            {aiError.message}
          </div>
        )}

        <label className="block space-y-1.5 pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-700">
              Hasil teks laporan —{' '}
              {report.language === 'id' ? 'I. Latar Belakang & Tujuan Trial' : 'I. Objective of the experiment'}
            </span>
            <span className="text-[11px] text-slate-500">Bisa diedit langsung</span>
          </div>
          <textarea
            rows={5}
            value={report.objectiveText}
            onChange={(e) => patch({objectiveText: e.target.value})}
            placeholder="Paragraf panjang formal akan tampil di sini setelah Anda klik 'Kembangkan dengan AI' atau ketik manual."
            className="w-full px-3.5 py-2.5 text-sm leading-relaxed bg-slate-50/70 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent resize-y"
          />
        </label>
      </section>

      {/* Step 3: Parameter photos */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">03. Foto Parameter Mesin</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pilih apakah parameter dipakai bersama untuk semua komposisi, atau berbeda per komposisi.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0 self-start">
            <button
              type="button"
              onClick={() => patch({parameterMode: 'shared'})}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                report.parameterMode === 'shared'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sama Semua
            </button>
            <button
              type="button"
              onClick={() => patch({parameterMode: 'per_composition'})}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                report.parameterMode === 'per_composition'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Per Komposisi
            </button>
          </div>
        </div>

        {report.parameterMode === 'shared' ? (
          <div className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Kalimat pengantar proses</span>
              <input
                type="text"
                value={report.processIntroText}
                onChange={(e) => patch({processIntroText: e.target.value})}
                placeholder={
                  report.language === 'id'
                    ? 'Proses berjalan tanpa kendala operasional dengan parameter:'
                    : 'The pelletizing process proceeded without any operational issues using processing parameters:'
                }
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
              />
            </label>

            <PhotoDropzone
              photos={report.parameterPhotos}
              onChange={(photos) => patch({parameterPhotos: photos})}
              title="Unggah foto layar parameter (PLC / Suhu / Speed)"
              helperText="Bisa unggah banyak foto sekaligus, tarik file, atau Ctrl+V screenshot dari Excel/WhatsApp."
              captionPlaceholder="cth: Panel Barrel & Die Head"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <span className="text-xs text-slate-500">
                Opsional: minta AI membaca angka suhu, speed, dan pressure dari foto parameter.
              </span>
              <button
                type="button"
                onClick={() => handleExtractParams()}
                disabled={aiLoading === 'parameters' || report.parameterPhotos.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-md cursor-pointer whitespace-nowrap"
              >
                {aiLoading === 'parameters' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ScanText className="w-3.5 h-3.5" />
                )}
                Baca Angka Parameter
              </button>
            </div>

            {aiError?.section === 'parameters' && (
              <div className="px-3.5 py-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
                {aiError.message}
              </div>
            )}

            {report.extractedParametersText && (
              <label className="block space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-700">Ringkasan parameter terbaca (tampil di laporan)</span>
                  <button
                    type="button"
                    onClick={() => patch({extractedParametersText: ''})}
                    className="text-xs text-red-600 hover:text-red-700 cursor-pointer"
                  >
                    Hapus ringkasan
                  </button>
                </div>
                <textarea
                  rows={4}
                  value={report.extractedParametersText}
                  onChange={(e) => patch({extractedParametersText: e.target.value})}
                  className="w-full px-3 py-2 text-xs font-mono leading-relaxed bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </label>
            )}
          </div>
        ) : (
          <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-3.5 py-3">
            Mode parameter per komposisi aktif. Anda dapat mengunggah foto parameter masing-masing langsung di dalam
            bagian <strong className="font-semibold text-slate-900">04. Komposisi & Hasil</strong> di bawah ini (cocok
            untuk format seperti RAD/ETR/2605-07).
          </p>
        )}
      </section>

      {/* Step 4: Compositions & Results */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">04. Komposisi & Hasil</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tambahkan setiap variasi komposisi, catatan hasil observasi, nilai uji (MFI/gramatur), dan foto hasil.
            </p>
          </div>

          <button
            type="button"
            onClick={addComposition}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors shrink-0 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Komposisi
          </button>
        </div>

        <div className="space-y-6">
          {report.compositions.map((comp, idx) => {
            const totalPct = sumCompositionPercent(comp);
            const pctRounded = Math.round(totalPct * 100) / 100;
            const pctValid = Math.abs(pctRounded - 100) < 0.01;
            const compDefaultCaption = `Komp.${idx + 1}`;

            return (
              <div
                key={comp.id}
                className="pt-5 first:pt-0 border-t first:border-t-0 border-slate-200 space-y-4"
              >
                {/* Composition header */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 flex-1 min-w-[200px]">
                    <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <input
                      type="text"
                      value={comp.label}
                      onChange={(e) => updateComposition(comp.id, (c) => ({...c, label: e.target.value}))}
                      placeholder={`Composition ${idx + 1}`}
                      className="text-sm font-semibold text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 flex-1 max-w-xs"
                    />
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => duplicateComposition(comp)}
                      title="Duplikat komposisi ini"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Duplikat
                    </button>
                    <button
                      type="button"
                      onClick={() => removeComposition(comp.id)}
                      disabled={report.compositions.length <= 1}
                      title="Hapus komposisi"
                      className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Materials table */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-700">Daftar Bahan & Persentase</span>
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        totalPct === 0
                          ? 'text-slate-400'
                          : pctValid
                            ? 'text-emerald-700 font-medium'
                            : 'text-amber-700 font-medium'
                      }`}
                    >
                      Total: {pctRounded}%{totalPct > 0 && !pctValid ? ' (cek kembali ke 100%)' : ''}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {comp.materials.map((mat) => (
                      <div key={mat.id} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={mat.name}
                          onChange={(e) =>
                            updateComposition(comp.id, (c) => ({
                              ...c,
                              materials: c.materials.map((m) =>
                                m.id === mat.id ? {...m, name: e.target.value} : m
                              ),
                            }))
                          }
                          placeholder="Nama bahan (cth: Daun warna printing 1, Filler BaSO4)"
                          className="flex-1 px-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                        />
                        <div className="relative w-24 shrink-0">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={mat.percent}
                            onChange={(e) =>
                              updateComposition(comp.id, (c) => ({
                                ...c,
                                materials: c.materials.map((m) =>
                                  m.id === mat.id ? {...m, percent: e.target.value} : m
                                ),
                              }))
                            }
                            placeholder="0"
                            className="w-full pl-3 pr-7 py-2 text-sm font-mono tabular-nums text-right bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                          />
                          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 pointer-events-none">
                            %
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateComposition(comp.id, (c) => ({
                              ...c,
                              materials:
                                c.materials.length > 1
                                  ? c.materials.filter((m) => m.id !== mat.id)
                                  : c.materials,
                            }))
                          }
                          disabled={comp.materials.length <= 1}
                          className="p-2 text-slate-400 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                          title="Hapus baris"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      updateComposition(comp.id, (c) => ({
                        ...c,
                        materials: [...c.materials, {id: makeId('mat'), name: '', percent: ''}],
                      }))
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 pt-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah baris bahan
                  </button>
                </div>

                {/* Per-composition parameter photos if active */}
                {report.parameterMode === 'per_composition' && (
                  <div className="space-y-2.5 pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-700">
                        Foto Parameter — {comp.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleExtractParams(comp.id)}
                        disabled={aiLoading === `param_${comp.id}` || comp.parameterPhotos.length === 0}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 disabled:opacity-40 cursor-pointer"
                      >
                        {aiLoading === `param_${comp.id}` ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <ScanText className="w-3 h-3" />
                        )}
                        Baca Angka Parameter
                      </button>
                    </div>
                    <PhotoDropzone
                      photos={comp.parameterPhotos}
                      onChange={(photos) => updateComposition(comp.id, (c) => ({...c, parameterPhotos: photos}))}
                      title={`Unggah foto parameter ${comp.label}`}
                      helperText="Klik, tarik, atau Ctrl+V foto panel mesin untuk komposisi ini."
                      captionPlaceholder="cth: Temp controller & Width"
                      compact
                    />
                    {aiError?.section === `param_${comp.id}` && (
                      <p className="text-xs text-red-600">{aiError.message}</p>
                    )}
                    <input
                      type="text"
                      value={comp.parameterNote}
                      onChange={(e) => updateComposition(comp.id, (c) => ({...c, parameterNote: e.target.value}))}
                      placeholder="Catatan pengantar parameter (opsional)"
                      className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                )}

                {/* Result text + judgement */}
                <div className="space-y-2 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-700">Hasil & Observasi</span>
                    <button
                      type="button"
                      onClick={() => handlePolishResult(comp)}
                      disabled={aiLoading === `result_${comp.id}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 disabled:opacity-50 rounded-md cursor-pointer"
                    >
                      {aiLoading === `result_${comp.id}` ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Wand2 className="w-3 h-3" />
                      )}
                      Rapikan dengan AI
                    </button>
                  </div>

                  <textarea
                    rows={3}
                    value={comp.resultText}
                    onChange={(e) => updateComposition(comp.id, (c) => ({...c, resultText: e.target.value}))}
                    placeholder="cth: Proses sempat putus di awal karena sisa material lama, setelah stabil lancar tanpa kendala, permukaan film ok, berat 6.1 gr/m masuk toleransi."
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent resize-y"
                  />

                  {aiError?.section === `result_${comp.id}` && (
                    <p className="text-xs text-red-600">{aiError.message}</p>
                  )}
                </div>

                {/* Judgement & metrics */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-slate-700 block">Judgement</span>
                    <div className="flex flex-wrap gap-1.5">
                      {JUDGEMENT_OPTIONS.map((opt) => {
                        const active = comp.judgement === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() =>
                              updateComposition(comp.id, (c) => ({
                                ...c,
                                judgement: c.judgement === opt ? '' : opt,
                              }))
                            }
                            className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? opt === 'NG'
                                  ? 'bg-red-700 text-white border-red-700'
                                  : opt === 'OK'
                                    ? 'bg-emerald-700 text-white border-emerald-700'
                                    : 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-700">Nilai Uji (MFI / Berat Film / dll)</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateComposition(comp.id, (c) => ({
                            ...c,
                            metrics: [...c.metrics, {id: makeId('met'), label: 'MFI', value: ''}],
                          }))
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        Tambah Nilai
                      </button>
                    </div>
                    {comp.metrics.length === 0 ? (
                      <p className="text-xs text-slate-400">Belum ada data uji tambahan (opsional).</p>
                    ) : (
                      <div className="space-y-1.5">
                        {comp.metrics.map((met) => (
                          <div key={met.id} className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={met.label}
                              onChange={(e) =>
                                updateComposition(comp.id, (c) => ({
                                  ...c,
                                  metrics: c.metrics.map((m) =>
                                    m.id === met.id ? {...m, label: e.target.value} : m
                                  ),
                                }))
                              }
                              placeholder="MFI / Weight"
                              className="w-28 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                            <input
                              type="text"
                              value={met.value}
                              onChange={(e) =>
                                updateComposition(comp.id, (c) => ({
                                  ...c,
                                  metrics: c.metrics.map((m) =>
                                    m.id === met.id ? {...m, value: e.target.value} : m
                                  ),
                                }))
                              }
                              placeholder="0.05 / 6.1 gr/m"
                              className="flex-1 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateComposition(comp.id, (c) => ({
                                  ...c,
                                  metrics: c.metrics.filter((m) => m.id !== met.id),
                                }))
                              }
                              className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Result photos */}
                <div className="space-y-1.5 pt-1">
                  <span className="text-xs font-medium text-slate-700 block">
                    Foto Hasil — {comp.label} (pelet, bubble, film, before/after)
                  </span>
                  <PhotoDropzone
                    photos={comp.resultPhotos}
                    onChange={(photos) => updateComposition(comp.id, (c) => ({...c, resultPhotos: photos}))}
                    title={`Unggah foto hasil ${comp.label}`}
                    helperText="Klik, tarik, atau Ctrl+V foto sampel/bubble/pelet."
                    captionPlaceholder={`Label (cth: ${compDefaultCaption})`}
                    defaultCaption={compDefaultCaption}
                    compact
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Optional MFI summary block toggle */}
        <div className="pt-4 border-t border-slate-200 space-y-2.5">
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={report.showMetricsSummary}
              onChange={(e) => patch({showMetricsSummary: e.target.checked})}
              className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            />
            <span className="text-xs font-medium text-slate-800">
              Tampilkan ringkasan hasil uji (seperti daftar MFI per komposisi) di bawah semua komposisi
            </span>
          </label>
          {report.showMetricsSummary && (
            <textarea
              rows={2}
              value={report.metricsSummaryIntro}
              onChange={(e) => patch({metricsSummaryIntro: e.target.value})}
              placeholder="Kalimat pengantar sebelum daftar nilai uji (cth: The following are the MFI test results after the trial:)"
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          )}
        </div>
      </section>

      {/* Step 5: Conclusion & Sign-off */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">05. Kesimpulan & Pengesahan</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ketik inti kesimpulan Anda atau biarkan AI merangkum dari seluruh komposisi dan hasil di atas.
            </p>
          </div>
          <button
            type="button"
            onClick={handleGenerateConclusion}
            disabled={aiLoading === 'conclusion'}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 rounded-md transition-colors shrink-0 whitespace-nowrap cursor-pointer"
          >
            {aiLoading === 'conclusion' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Wand2 className="w-3.5 h-3.5" />
            )}
            Susun Kesimpulan AI
          </button>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-700">Poin singkat kesimpulan / rekomendasi (opsional)</span>
          <textarea
            rows={2}
            value={report.conclusionBrief}
            onChange={(e) => patch({conclusionBrief: e.target.value})}
            placeholder="cth: Material tetap aman dipakai di 15%, bisa naik ke 25% jika sortir diperketat dan warna hijau dipisah."
            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent resize-y"
          />
        </label>

        {aiError?.section === 'conclusion' && (
          <div className="px-3.5 py-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
            {aiError.message}
          </div>
        )}

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-700">Teks kesimpulan final di laporan</span>
          <textarea
            rows={5}
            value={report.conclusionText}
            onChange={(e) => patch({conclusionText: e.target.value})}
            placeholder="Paragraf kesimpulan & rekomendasi formal akan tampil di sini."
            className="w-full px-3.5 py-2.5 text-sm leading-relaxed bg-slate-50/70 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent resize-y"
          />
        </label>

        {/* Signature table editors */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
          {(['preparedBy', 'approvedBy'] as const).map((key) => {
            const sig = report[key];
            return (
              <div key={key} className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">{sig.label}</span>
                  <button
                    type="button"
                    onClick={() => setSigTarget(key)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                  >
                    <PenTool className="w-3 h-3" />
                    {sig.signatureDataUrl ? 'Ubah TTD' : 'Tambah TTD'}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={sig.role}
                    onChange={(e) =>
                      patch({
                        [key]: {...sig, role: e.target.value},
                      })
                    }
                    placeholder="Jabatan"
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <input
                    type="text"
                    value={sig.name}
                    onChange={(e) =>
                      patch({
                        [key]: {...sig, name: e.target.value},
                      })
                    }
                    placeholder="Nama terang"
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                {sig.signatureDataUrl && (
                  <div className="flex items-center justify-between pt-1">
                    <img
                      src={sig.signatureDataUrl}
                      alt={sig.name || sig.role}
                      referrerPolicy="no-referrer"
                      className="h-9 w-auto object-contain bg-white px-2 py-0.5 border border-slate-200 rounded"
                    />
                    <button
                      type="button"
                      onClick={() => patch({[key]: {...sig, signatureDataUrl: ''}})}
                      className="text-xs text-red-600 hover:text-red-700 cursor-pointer"
                    >
                      Hapus TTD
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {sigTarget && (
        <SignaturePadModal
          title={sigTarget === 'preparedBy' ? 'Tanda Tangan Pembuat Laporan' : 'Tanda Tangan Pemeriksa / Manager'}
          initialDataUrl={report[sigTarget].signatureDataUrl}
          onSave={(dataUrl) => patch({[sigTarget]: {...report[sigTarget], signatureDataUrl: dataUrl}})}
          onClose={() => setSigTarget(null)}
        />
      )}
    </div>
  );
}
