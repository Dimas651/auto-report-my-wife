import React, {useRef, useState} from 'react';
import {ArrowLeft, ArrowRight, ImagePlus, Trash2, X, ZoomIn} from 'lucide-react';
import {type ReportPhoto} from '../types';
import {fileToReportPhoto} from '../lib/image';

interface PhotoDropzoneProps {
  photos: ReportPhoto[];
  onChange: (photos: ReportPhoto[]) => void;
  title?: string;
  helperText?: string;
  captionPlaceholder?: string;
  compact?: boolean;
  defaultCaption?: string;
}

export function PhotoDropzone({
  photos,
  onChange,
  title = 'Unggah foto',
  helperText = 'Klik, tarik file ke sini, atau tekan Ctrl+V untuk tempel screenshot.',
  captionPlaceholder = 'Label foto (opsional)',
  compact = false,
  defaultCaption = '',
}: PhotoDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [zoomPhoto, setZoomPhoto] = useState<ReportPhoto | null>(null);

  async function ingestFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;
    setIsBusy(true);
    try {
      const converted = await Promise.all(files.map((file) => fileToReportPhoto(file, defaultCaption)));
      onChange([...photos, ...converted]);
    } finally {
      setIsBusy(false);
    }
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      void ingestFiles(e.dataTransfer.files);
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLDivElement>) {
    const items = Array.from(e.clipboardData.items ?? []);
    const imageFiles: File[] = [];
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) imageFiles.push(f);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      void ingestFiles(imageFiles);
    }
  }

  function movePhoto(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= photos.length) return;
    const next = [...photos];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    onChange(next);
  }

  function removePhoto(id: string) {
    onChange(photos.filter((p) => p.id !== id));
  }

  function updateCaption(id: string, caption: string) {
    onChange(photos.map((p) => (p.id === id ? {...p, caption} : p)));
  }

  return (
    <div className="space-y-3" onPaste={handlePaste}>
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`flex flex-col items-center justify-center text-center rounded-lg border border-dashed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 ${
          compact ? 'px-4 py-4' : 'px-5 py-6'
        } ${
          isDragging
            ? 'border-blue-600 bg-blue-50/70'
            : 'border-slate-300 bg-slate-50/70 hover:border-slate-400 hover:bg-slate-50'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              void ingestFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />
        <ImagePlus className={`${compact ? 'w-5 h-5 mb-1.5' : 'w-6 h-6 mb-2'} text-slate-500`} />
        <p className="text-sm font-medium text-slate-800">{isBusy ? 'Memproses gambar...' : title}</p>
        <p className="text-xs text-slate-500 mt-0.5 max-w-sm">{helperText}</p>
      </div>

      {photos.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {photos.map((photo, idx) => (
            <div
              key={photo.id}
              className="group rounded-lg border border-slate-200 bg-white overflow-hidden flex flex-col"
            >
              <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                <img
                  src={photo.dataUrl}
                  alt={photo.caption || `Foto ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 top-0 p-1.5 flex items-center justify-between bg-gradient-to-b from-black/55 to-transparent opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        movePhoto(idx, -1);
                      }}
                      disabled={idx === 0}
                      title="Geser kiri"
                      className="p-1 rounded bg-white/90 text-slate-700 hover:bg-white disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        movePhoto(idx, 1);
                      }}
                      disabled={idx === photos.length - 1}
                      title="Geser kanan"
                      className="p-1 rounded bg-white/90 text-slate-700 hover:bg-white disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setZoomPhoto(photo);
                      }}
                      title="Perbesar"
                      className="p-1 rounded bg-white/90 text-slate-700 hover:bg-white cursor-pointer"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removePhoto(photo.id);
                      }}
                      title="Hapus foto"
                      className="p-1 rounded bg-white/90 text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
              <div className="p-2 border-t border-slate-100">
                <input
                  type="text"
                  value={photo.caption}
                  onChange={(e) => updateCaption(photo.id, e.target.value)}
                  placeholder={captionPlaceholder}
                  className="w-full text-xs text-slate-700 placeholder:text-slate-400 bg-transparent focus:outline-none"
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {zoomPhoto && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-4"
          onClick={() => setZoomPhoto(null)}
        >
          <div
            className="relative max-w-4xl w-full bg-white rounded-xl overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
              <span className="text-sm font-medium text-slate-800 truncate">
                {zoomPhoto.caption || zoomPhoto.name || 'Pratinjau foto'}
              </span>
              <button
                type="button"
                onClick={() => setZoomPhoto(null)}
                className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-slate-950 flex items-center justify-center max-h-[78vh] overflow-auto">
              <img
                src={zoomPhoto.dataUrl}
                alt={zoomPhoto.caption || 'Pratinjau foto'}
                referrerPolicy="no-referrer"
                className="max-h-[78vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
