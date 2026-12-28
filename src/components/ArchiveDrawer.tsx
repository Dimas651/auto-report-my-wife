import React, {useMemo, useRef, useState} from 'react';
import {Copy, Download, FilePlus2, Search, Trash2, Upload} from 'lucide-react';
import {CATEGORY_META, type TrialCategory, type TrialReport} from '../types';
import {formatIndonesianDate} from '../lib/storage';

interface ArchiveDrawerProps {
  reports: TrialReport[];
  activeReportId: string;
  onSelect: (id: string) => void;
  onCreateNew: () => void;
  onDuplicate: (report: TrialReport) => void;
  onDelete: (id: string) => void;
  onImportReports: (reports: TrialReport[]) => void;
}

export function ArchiveDrawer({
  reports,
  activeReportId,
  onSelect,
  onCreateNew,
  onDuplicate,
  onDelete,
  onImportReports,
}: ArchiveDrawerProps) {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | TrialCategory>('all');
  const [importError, setImportError] = useState('');
  const importRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return reports.filter((r) => {
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
      if (!q) return true;
      const hay = [
        r.reportId,
        r.productName,
        r.machine,
        r.logbookNo,
        r.backgroundBrief,
        r.objectiveText,
        r.preparedBy.name,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [reports, query, categoryFilter]);

  function handleExportJson() {
    const blob = new Blob([JSON.stringify(reports, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `arsip-trial-report-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportJson(e: React.ChangeEvent<HTMLInputElement>) {
    setImportError('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list: TrialReport[] = Array.isArray(parsed) ? parsed : [parsed];
      const valid = list.filter((item) => item && typeof item.id === 'string' && typeof item.reportId === 'string');
      if (valid.length === 0) {
        setImportError('File JSON tidak berisi data laporan yang valid.');
        return;
      }
      onImportReports(valid);
    } catch {
      setImportError('Gagal membaca file JSON backup.');
    } finally {
      e.target.value = '';
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Arsip Laporan Trial</h1>
          <p className="text-sm text-slate-600 mt-1">
            Semua draft dan laporan tersimpan otomatis di browser Anda, lengkap dengan foto dan tanda tangan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Backup JSON
          </button>
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Impor JSON
          </button>
          <input ref={importRef} type="file" accept="application/json" className="hidden" onChange={handleImportJson} />
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer whitespace-nowrap"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            Laporan Baru
          </button>
        </div>
      </div>

      {importError && (
        <div className="px-4 py-2.5 rounded-md border border-red-200 bg-red-50 text-xs text-red-700">
          {importError}
        </div>
      )}

      {/* Search + Category filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari ID laporan, produk, mesin, atau catatan..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
          {(
            [
              {id: 'all', label: 'Semua'},
              {id: 'new_product', label: 'Produk Baru'},
              {id: 'existing_issue', label: 'Existing Bermasalah'},
              {id: 'recomposition', label: 'Rekomposisi Bahan'},
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategoryFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                categoryFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
        {filtered.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700">Tidak ada laporan yang cocok.</p>
            <p className="text-xs text-slate-500">Coba ubah kata kunci pencarian atau buat laporan trial baru.</p>
            <button
              type="button"
              onClick={onCreateNew}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              Buat Laporan Pertama
            </button>
          </div>
        ) : (
          <table className="w-full text-left border-collapse min-w-[720px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4">ID Laporan</th>
                <th className="py-2.5 px-4">Produk / Materi</th>
                <th className="py-2.5 px-4">Jenis Trial</th>
                <th className="py-2.5 px-4">Mesin</th>
                <th className="py-2.5 px-4">Tanggal Uji</th>
                <th className="py-2.5 px-4 text-right">Komp.</th>
                <th className="py-2.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((item) => {
                const isActive = item.id === activeReportId;
                return (
                  <tr
                    key={item.id}
                    onClick={() => onSelect(item.id)}
                    className={`cursor-pointer transition-colors ${
                      isActive ? 'bg-blue-50/50 hover:bg-blue-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-3 px-4 font-mono text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap">
                      {item.reportId || '-'}
                      {item.isExample && (
                        <span className="ml-2 font-sans text-[11px] font-normal text-slate-500">· Contoh</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-900 font-medium max-w-[260px] truncate">
                      {item.productName || 'Tanpa judul produk'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {CATEGORY_META[item.category].shortLabel}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {item.machine || '-'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatIndonesianDate(item.testingDate)}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 text-right tabular-nums">
                      {item.compositions.length}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div
                        className="inline-flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onDuplicate(item)}
                          title="Duplikat"
                          className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(item.id)}
                          disabled={reports.length <= 1}
                          title="Hapus"
                          className="p-1.5 rounded text-slate-500 hover:text-red-600 hover:bg-red-50 disabled:opacity-30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
