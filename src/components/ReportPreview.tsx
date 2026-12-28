import {type TrialReport} from '../types';
import {PanEraMark} from './PanEraMark';
import {formatEnglishDate, formatIndonesianDate} from '../lib/storage';

interface ReportPreviewProps {
  report: TrialReport;
}

function letterIndex(idx: number): string {
  return String.fromCharCode(65 + (idx % 26));
}

function photoGridClass(count: number): string {
  if (count <= 1) return 'grid-cols-1 max-w-md mx-auto';
  if (count === 2) return 'grid-cols-2';
  return 'grid-cols-3';
}

export function ReportPreview({report}: ReportPreviewProps) {
  const isId = report.language === 'id';
  const formattedDate = isId
    ? formatIndonesianDate(report.testingDate)
    : formatEnglishDate(report.testingDate);

  const objectiveHeading = isId ? 'I. Latar Belakang & Tujuan Trial' : 'I. Objective of the experiment';
  const resultHeading = isId ? 'II. Hasil Trial' : 'II. Result';
  const dateLabel = isId ? 'Tanggal uji :' : 'Testing date :';
  const idLabel = isId ? 'ID Laporan :' : 'Report ID:';
  const conclusionHeading = isId ? 'Kesimpulan & Rekomendasi' : 'Conclusion & Recommendation';

  const summaryMetrics = report.compositions
    .map((c, idx) => ({
      title: c.label || (isId ? `Komposisi ${idx + 1}` : `Composition ${idx + 1}`),
      metrics: c.metrics.filter((m) => m.label.trim() && m.value.trim()),
    }))
    .filter((item) => item.metrics.length > 0);

  const objectiveParagraphs = report.objectiveText
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const conclusionParagraphs = report.conclusionText
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div className="a4-paper bg-white text-black border border-slate-300 shadow-sm mx-auto w-full max-w-[794px] min-h-[1060px] px-8 py-7 sm:px-11 sm:py-9 flex flex-col justify-between">
      <div>
        {/* Classic PAN ERA bordered document header */}
        <table className="w-full border-collapse border border-black mb-5 avoid-break">
          <tbody>
            <tr>
              <td
                rowSpan={2}
                className="border border-black w-[19%] px-2 py-2.5 text-center align-middle"
              >
                <PanEraMark logoUrl={report.companyLogoUrl} companyName={report.companyName} size="md" />
              </td>
              <td
                rowSpan={2}
                className="border border-black w-[53%] px-4 py-2 text-center align-middle"
              >
                <h1 className="font-display text-[22px] sm:text-[24px] font-bold tracking-tight text-black leading-tight">
                  {report.reportTitle || 'Trial Report'}
                </h1>
                {report.productName.trim() && (
                  <p className="font-sans text-[11px] text-neutral-700 mt-1">
                    {report.productName}
                    {report.machine.trim() ? ` · ${report.machine}` : ''}
                    {report.logbookNo.trim() ? ` · ${report.logbookNo}` : ''}
                  </p>
                )}
              </td>
              <td className="border border-black w-[28%] px-2.5 py-1.5 align-top">
                <div className="font-sans text-[10.5px] text-neutral-800 leading-tight">{dateLabel}</div>
                <div className="font-sans text-[11.5px] font-semibold text-black text-center mt-0.5 tabular-nums">
                  {formattedDate}
                </div>
              </td>
            </tr>
            <tr>
              <td className="border border-black px-2.5 py-1.5 align-top">
                <div className="font-sans text-[10.5px] text-neutral-800 leading-tight">{idLabel}</div>
                <div className="font-sans text-[11.5px] font-semibold text-black text-center mt-0.5 tabular-nums">
                  {report.reportId || '-'}
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        {/* Document prose in classic Times/Source Serif 4 style */}
        <div className="font-report text-[13.5px] leading-[1.68] text-black space-y-5">
          {/* Section I */}
          <section className="avoid-break">
            <h2 className="font-report text-[14.5px] font-bold text-black mb-2">{objectiveHeading}</h2>
            {objectiveParagraphs.length > 0 ? (
              <div className="space-y-2.5 text-justify">
                {objectiveParagraphs.map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
              </div>
            ) : report.backgroundBrief.trim() ? (
              <p className="text-neutral-600 italic text-justify">
                {report.backgroundBrief}
              </p>
            ) : (
              <p className="text-neutral-400 italic text-[12.5px]">
                {isId
                  ? 'Belum ada latar belakang. Isi kolom 2 dan klik "Kembangkan dengan AI" untuk menyusun teks formal.'
                  : 'Objective text will appear here once filled or expanded with AI.'}
              </p>
            )}
          </section>

          {/* Section II */}
          <section className="space-y-4">
            <h2 className="font-report text-[14.5px] font-bold text-black mb-1">{resultHeading}</h2>

            {/* Shared parameter photos (like RAD_ETR_2605_04) */}
            {report.parameterMode === 'shared' &&
              (report.processIntroText.trim() ||
                report.parameterPhotos.length > 0 ||
                report.extractedParametersText.trim()) && (
                <div className="space-y-2.5 avoid-break">
                  <p>
                    {report.processIntroText.trim() ||
                      (isId
                        ? 'Proses berjalan dengan parameter operasional berikut:'
                        : 'The process was carried out under the following processing parameters:')}
                  </p>

                  {report.parameterPhotos.length > 0 && (
                    <div className={`grid gap-1.5 ${photoGridClass(report.parameterPhotos.length)}`}>
                      {report.parameterPhotos.map((photo, idx) => (
                        <figure key={photo.id} className="overflow-hidden border border-neutral-300 bg-neutral-50">
                          <img
                            src={photo.dataUrl}
                            alt={photo.caption || `Parameter ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-36 object-cover block"
                          />
                          {photo.caption.trim() && (
                            <figcaption className="px-1.5 py-0.5 text-[10px] font-sans text-neutral-700 bg-white border-t border-neutral-200 text-center">
                              {photo.caption}
                            </figcaption>
                          )}
                        </figure>
                      ))}
                    </div>
                  )}

                  {report.extractedParametersText.trim() && (
                    <div className="border border-neutral-300 bg-neutral-50/70 px-3 py-2 font-sans text-[11px] leading-relaxed text-neutral-900 whitespace-pre-wrap tabular-nums">
                      {report.extractedParametersText}
                    </div>
                  )}
                </div>
              )}

            {/* Compositions */}
            <div className="space-y-5">
              {report.compositions.map((comp, idx) => {
                const heading =
                  report.parameterMode === 'per_composition'
                    ? `${letterIndex(idx)}. ${comp.label || (isId ? `Komposisi ${idx + 1}` : `Composition ${idx + 1}`)}`
                    : `${comp.label || (isId ? `Komposisi ${idx + 1}` : `Composition ${idx + 1}`)}:`;
                const validMaterials = comp.materials.filter((m) => m.name.trim() || String(m.percent).trim());
                const validMetrics = comp.metrics.filter((m) => m.label.trim() && m.value.trim());

                return (
                  <div key={comp.id} className="space-y-2.5 avoid-break">
                    <div>
                      <div className="flex items-baseline justify-between gap-4">
                        <h3 className="font-report font-bold text-[13.5px] text-black">{heading}</h3>
                        {comp.judgement && (
                          <span className="font-sans text-[10.5px] font-semibold text-neutral-700 tabular-nums">
                            Judgement: {comp.judgement}
                          </span>
                        )}
                      </div>

                      {validMaterials.length > 0 && (
                        <table className="mt-1 ml-4 border-collapse text-[13px] leading-[1.55]">
                          <tbody>
                            {validMaterials.map((mat) => (
                              <tr key={mat.id}>
                                <td className="pr-8 py-0.5 text-black">{mat.name || '-'}</td>
                                <td className="pr-2 py-0.5 text-neutral-700">=</td>
                                <td className="py-0.5 text-right tabular-nums text-black font-medium">
                                  {mat.percent ? `${mat.percent}%` : '-'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>

                    {/* Per-composition parameters (like RAD_ETR_2605_07) */}
                    {report.parameterMode === 'per_composition' &&
                      (comp.parameterPhotos.length > 0 || comp.parameterNote.trim()) && (
                        <div className="space-y-2 pt-1">
                          <p className="text-[13px]">
                            {comp.parameterNote.trim() ||
                              (isId
                                ? 'Proses dijalankan dengan parameter berikut:'
                                : 'The process was carried out under the following parameters:')}
                          </p>
                          {comp.parameterPhotos.length > 0 && (
                            <div className={`grid gap-1.5 ${photoGridClass(comp.parameterPhotos.length)}`}>
                              {comp.parameterPhotos.map((photo, pIdx) => (
                                <figure
                                  key={photo.id}
                                  className="overflow-hidden border border-neutral-300 bg-neutral-50"
                                >
                                  <img
                                    src={photo.dataUrl}
                                    alt={photo.caption || `Parameter ${idx + 1}.${pIdx + 1}`}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-36 object-cover block"
                                  />
                                  {photo.caption.trim() && (
                                    <figcaption className="px-1.5 py-0.5 text-[10px] font-sans text-neutral-700 bg-white border-t border-neutral-200 text-center">
                                      {photo.caption}
                                    </figcaption>
                                  )}
                                </figure>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                    {/* Result text */}
                    {comp.resultText.trim() ? (
                      <p className="text-justify">{comp.resultText}</p>
                    ) : (
                      <p className="text-neutral-400 italic text-[12px]">
                        {isId
                          ? 'Belum ada catatan hasil untuk komposisi ini.'
                          : 'No observation notes recorded yet for this composition.'}
                      </p>
                    )}

                    {/* Inline metrics if summary block is turned off */}
                    {!report.showMetricsSummary && validMetrics.length > 0 && (
                      <p className="font-sans text-[11.5px] text-neutral-800 tabular-nums">
                        {validMetrics.map((m) => `${m.label}: ${m.value}`).join('  ·  ')}
                      </p>
                    )}

                    {/* Result photos */}
                    {comp.resultPhotos.length > 0 && (
                      <div className={`grid gap-1.5 pt-1 ${photoGridClass(comp.resultPhotos.length)}`}>
                        {comp.resultPhotos.map((photo, pIdx) => (
                          <figure
                            key={photo.id}
                            className="relative overflow-hidden border border-neutral-300 bg-neutral-50"
                          >
                            <img
                              src={photo.dataUrl}
                              alt={photo.caption || `Hasil ${comp.label} #${pIdx + 1}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-44 object-cover block"
                            />
                            {photo.caption.trim() && (
                              <figcaption className="absolute bottom-1.5 right-1.5 px-2 py-0.5 bg-black/75 text-white font-sans text-[10.5px] font-semibold tracking-tight">
                                {photo.caption}
                              </figcaption>
                            )}
                          </figure>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Optional MFI / Metrics summary section (matching RAD_ETR_2605_04 page 3) */}
            {report.showMetricsSummary && summaryMetrics.length > 0 && (
              <div className="pt-2 space-y-1.5 avoid-break">
                {report.metricsSummaryIntro.trim() && (
                  <p className="text-justify">{report.metricsSummaryIntro}</p>
                )}
                <div className="space-y-0.5 pl-1 tabular-nums text-[13px]">
                  {summaryMetrics.map((entry) => (
                    <div key={entry.title}>
                      <span className="font-semibold">{entry.title}:</span>{' '}
                      <span>
                        {entry.metrics
                          .map((m) =>
                            entry.metrics.length === 1 && m.label.toLowerCase() === 'mfi'
                              ? m.value
                              : `${m.label} ${m.value}`
                          )
                          .join(', ')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Conclusion / Recommendation */}
          {(conclusionParagraphs.length > 0 || report.conclusionBrief.trim()) && (
            <section className="pt-1 space-y-2 avoid-break">
              <h2 className="font-report text-[14px] font-bold text-black">{conclusionHeading}</h2>
              {conclusionParagraphs.length > 0 ? (
                <div className="space-y-2.5 text-justify">
                  {conclusionParagraphs.map((para, i) => (
                    <p key={i}>{para}</p>
                  ))}
                </div>
              ) : (
                <p className="text-neutral-600 italic text-justify">{report.conclusionBrief}</p>
              )}
            </section>
          )}
        </div>
      </div>

      {/* Signature table footer (exact PAN ERA layout) */}
      <div className="mt-10 pt-2 avoid-break">
        <table className="mx-auto w-[68%] min-w-[320px] border-collapse border border-black font-report text-[12px] text-center">
          <tbody>
            <tr>
              <td className="border border-black w-1/2 py-1 px-2">
                {report.preparedBy.label || 'Dibuat Oleh:'}
              </td>
              <td className="border border-black w-1/2 py-1 px-2">
                {report.approvedBy.label || 'Diketahui Oleh:'}
              </td>
            </tr>
            <tr>
              <td className="border border-black py-1 px-2">
                {report.preparedBy.role || 'R&D Staff.'}
              </td>
              <td className="border border-black py-1 px-2">
                {report.approvedBy.role || 'R&D Manager'}
              </td>
            </tr>
            <tr>
              <td className="border border-black h-[68px] align-middle px-2">
                {report.preparedBy.signatureDataUrl ? (
                  <img
                    src={report.preparedBy.signatureDataUrl}
                    alt="Tanda tangan pembuat"
                    referrerPolicy="no-referrer"
                    className="h-14 w-auto mx-auto object-contain"
                  />
                ) : (
                  <span className="text-neutral-300 font-sans text-[10px] no-print">Belum ditandatangani</span>
                )}
              </td>
              <td className="border border-black h-[68px] align-middle px-2">
                {report.approvedBy.signatureDataUrl ? (
                  <img
                    src={report.approvedBy.signatureDataUrl}
                    alt="Tanda tangan pemeriksa"
                    referrerPolicy="no-referrer"
                    className="h-14 w-auto mx-auto object-contain"
                  />
                ) : (
                  <span className="text-neutral-300 font-sans text-[10px] no-print">&nbsp;</span>
                )}
              </td>
            </tr>
            <tr>
              <td className="border border-black py-1 px-2 min-h-[24px]">
                {report.preparedBy.name || '\u00A0'}
              </td>
              <td className="border border-black py-1 px-2 min-h-[24px]">
                {report.approvedBy.name || '\u00A0'}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
