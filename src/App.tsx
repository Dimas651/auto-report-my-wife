import {useEffect, useMemo, useRef, useState} from 'react';
import {FilePlus2, Printer} from 'lucide-react';
import {type TrialReport} from './types';
import {createBlankReport, createExampleReports} from './lib/defaults';
import {
  deleteReportFromDb,
  getActiveReportId,
  getAllReports,
  saveReportToDb,
  setActiveReportId,
} from './lib/storage';
import {makeId} from './lib/image';
import {ReportEditor} from './components/ReportEditor';
import {ReportPreview} from './components/ReportPreview';
import {ArchiveDrawer} from './components/ArchiveDrawer';

type ViewMode = 'editor' | 'preview' | 'archive';

export default function App() {
  const [reports, setReports] = useState<TrialReport[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [view, setView] = useState<ViewMode>('editor');
  const [ready, setReady] = useState(false);
  const saveTimerRef = useRef<number | null>(null);

  // Load saved reports from IndexedDB (seed with 2 reference templates on first visit)
  useEffect(() => {
    let mounted = true;
    (async () => {
      let existing = await getAllReports();
      if (existing.length === 0) {
        existing = createExampleReports();
        for (const ex of existing) {
          await saveReportToDb(ex);
        }
      }
      if (!mounted) return;
      const storedActive = getActiveReportId();
      const chosen = existing.find((r) => r.id === storedActive) ?? existing[0];
      setReports(existing);
      setActiveId(chosen.id);
      setReady(true);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const activeReport = useMemo(
    () => reports.find((r) => r.id === activeId) ?? reports[0] ?? null,
    [reports, activeId]
  );

  function handleUpdateActive(next: TrialReport) {
    setReports((prev) => prev.map((r) => (r.id === next.id ? next : r)));
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      void saveReportToDb(next);
    }, 280);
  }

  async function handleCreateNew() {
    const seq = reports.filter((r) => !r.isExample).length + 1;
    const blank = createBlankReport(seq);
    // Carry over last used preparer/approver defaults for faster repeat workflow
    if (activeReport) {
      blank.preparedBy = {
        ...blank.preparedBy,
        role: activeReport.preparedBy.role,
        name: activeReport.preparedBy.name,
        signatureDataUrl: activeReport.preparedBy.signatureDataUrl,
      };
      blank.approvedBy = {
        ...blank.approvedBy,
        role: activeReport.approvedBy.role,
        name: activeReport.approvedBy.name,
      };
      blank.companyName = activeReport.companyName;
      blank.companyLogoUrl = activeReport.companyLogoUrl;
      blank.language = activeReport.language;
    }
    await saveReportToDb(blank);
    setReports((prev) => [blank, ...prev]);
    setActiveId(blank.id);
    setActiveReportId(blank.id);
    setView('editor');
  }

  async function handleDuplicate(source: TrialReport) {
    const now = new Date().toISOString();
    const copy: TrialReport = {
      ...source,
      id: makeId('rpt'),
      reportId: `${source.reportId}-COPY`,
      isExample: false,
      createdAt: now,
      updatedAt: now,
      compositions: source.compositions.map((c) => ({
        ...c,
        id: makeId('comp'),
        materials: c.materials.map((m) => ({...m, id: makeId('mat')})),
        metrics: c.metrics.map((m) => ({...m, id: makeId('met')})),
        parameterPhotos: c.parameterPhotos.map((p) => ({...p, id: makeId('img')})),
        resultPhotos: c.resultPhotos.map((p) => ({...p, id: makeId('img')})),
      })),
    };
    await saveReportToDb(copy);
    setReports((prev) => [copy, ...prev]);
    setActiveId(copy.id);
    setActiveReportId(copy.id);
    setView('editor');
  }

  async function handleDelete(id: string) {
    if (reports.length <= 1) return;
    await deleteReportFromDb(id);
    const remaining = reports.filter((r) => r.id !== id);
    setReports(remaining);
    if (activeId === id) {
      const next = remaining[0];
      setActiveId(next.id);
      setActiveReportId(next.id);
    }
  }

  async function handleImportReports(imported: TrialReport[]) {
    const mergedMap = new Map<string, TrialReport>();
    for (const r of reports) mergedMap.set(r.id, r);
    for (const r of imported) {
      const safe = {...r, updatedAt: r.updatedAt || new Date().toISOString()};
      mergedMap.set(safe.id, safe);
      await saveReportToDb(safe);
    }
    const merged = Array.from(mergedMap.values()).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    setReports(merged);
    if (imported[0]) {
      setActiveId(imported[0].id);
      setActiveReportId(imported[0].id);
    }
  }

  function handleSelectReport(id: string) {
    setActiveId(id);
    setActiveReportId(id);
    setView('editor');
  }

  function handlePrint() {
    window.print();
  }

  if (!ready || !activeReport) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 text-sm">
        Memuat ruang kerja laporan trial...
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-8">
        <a
          href="#editor"
          onClick={(e) => {
            e.preventDefault();
            setView('editor');
          }}
          className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          Trial Report Builder
        </a>

        <nav className="flex items-center gap-6 text-sm font-medium">
          <button
            type="button"
            onClick={() => setView('editor')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              view === 'editor'
                ? 'border-blue-700 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Editor
          </button>
          <button
            type="button"
            onClick={() => setView('preview')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              view === 'preview'
                ? 'border-blue-700 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Pratinjau A4
          </button>
          <button
            type="button"
            onClick={() => setView('archive')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              view === 'archive'
                ? 'border-blue-700 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Arsip
          </button>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak / PDF
          </button>
        </div>
      </header>

      {/* Main interactive workspace (hidden during print) */}
      <main className="no-print flex-1">
        {view === 'archive' ? (
          <ArchiveDrawer
            reports={reports}
            activeReportId={activeReport.id}
            onSelect={handleSelectReport}
            onCreateNew={handleCreateNew}
            onDuplicate={handleDuplicate}
            onDelete={handleDelete}
            onImportReports={handleImportReports}
          />
        ) : view === 'preview' ? (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-600 tabular-nums">
                {activeReport.reportId || 'Draft'} · {activeReport.productName || 'Tanpa nama produk'}
                {activeReport.isExample && ' · Contoh Template (bisa diedit atau klik Laporan Baru)'}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCreateNew}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer whitespace-nowrap"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  Laporan Baru
                </button>
                <button
                  type="button"
                  onClick={() => setView('editor')}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer whitespace-nowrap"
                >
                  Kembali ke Editor
                </button>
              </div>
            </div>
            <ReportPreview report={activeReport} />
          </div>
        ) : (
          <div className="max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-8 py-5">
            {/* Sub-header toolbar below sticky bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div className="min-w-0">
                <h1 className="text-lg font-bold text-slate-900 tracking-tight truncate">
                  {activeReport.productName
                    ? `${activeReport.reportId} — ${activeReport.productName}`
                    : activeReport.reportId || 'Laporan Trial Baru'}
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  {activeReport.isExample
                    ? 'Template contoh dari format laporan Anda · ubah sesuka hati atau klik Laporan Baru untuk mulai kosong.'
                    : 'Tersimpan otomatis di perangkat Anda.'}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCreateNew}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer whitespace-nowrap"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  Laporan Baru
                </button>
              </div>
            </div>

            {/* Split-pane Editor + Live A4 Preview */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <div className="xl:col-span-6 2xl:col-span-5">
                <ReportEditor report={activeReport} onChange={handleUpdateActive} />
              </div>

              <div className="xl:col-span-6 2xl:col-span-7 xl:sticky xl:top-20">
                <div className="flex items-center justify-between mb-2.5 px-0.5">
                  <span className="text-xs font-medium text-slate-600">Pratinjau Langsung Dokumen A4</span>
                  <button
                    type="button"
                    onClick={() => setView('preview')}
                    className="text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                  >
                    Buka Layar Penuh
                  </button>
                </div>
                <div className="overflow-auto max-h-[calc(100vh-8rem)] pb-8 pr-1">
                  <div className="origin-top">
                    <ReportPreview report={activeReport} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Dedicated clean print surface rendered only during window.print() */}
      <div className="hidden print-only-root">
        <ReportPreview report={activeReport} />
      </div>
    </div>
  );
}
