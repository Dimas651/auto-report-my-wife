import {GoogleGenAI} from '@google/genai';

export type TrialCategory = 'new_product' | 'existing_issue' | 'recomposition';

export interface HandlerResult {
  status: number;
  body: {text?: string; error?: string};
}

const CATEGORY_CONTEXT: Record<TrialCategory, {en: string; id: string}> = {
  new_product: {
    en: 'New raw material / new product feasibility assessment. Emphasize incoming material qualification, suitability under actual production parameters, processability, and baseline film/pellet quality evaluation before adopting it into routine production.',
    id: 'Uji kelayakan (feasibility assessment) bahan baku baru atau produk baru. Tekankan pentingnya evaluasi kualitas material masuk, kecocokan dengan parameter proses produksi aktual, stabilitas operasional, dan mutu hasil sebelum dipakai secara rutin.',
  },
  existing_issue: {
    en: 'Troubleshooting / validation of an existing product experiencing an issue (or slow-moving / non-moving material utilization, odor, bintik, discoloration, MFI gap, gembos). Emphasize clearly why the validation was needed, the operational risk/concern being clarified, and how the trial evaluates performance under actual process conditions.',
    id: 'Investigasi dan validasi produk existing yang bermasalah (atau pemanfaatan stok slow moving/non-moving, bau, bintik, warna, gap MFI, gembos). Tekankan alasan dilakukannya validasi, kendala atau kekhawatiran yang ingin dijawab, serta evaluasi performa material pada kondisi proses aktual.',
  },
  recomposition: {
    en: 'Cost-driven material recomposition / alternative formulation (not caused by a product defect). Emphasize efficiency, raw material cost optimization, maintaining acceptable production stability and product specifications, and identifying the most economical composition that still meets quality standards.',
    id: 'Rekomposisi bahan atau pencarian komposisi alternatif berbasis efisiensi biaya/harga (bukan karena produk bermasalah). Tekankan tujuan optimasi harga bahan baku, menjaga stabilitas proses serta spesifikasi mutu produk yang setara, dan menilai alternatif komposisi paling layak.',
  },
};

function getGeminiClient(): GoogleGenAI {
  const rawKey = process.env.GEMINI_API_KEY ?? '';
  const apiKey = rawKey.trim().replace(/^['"]|['"]$/g, '');
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi pada environment server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
  });
}

function sanitizeErrorDetail(message: string): string {
  return message
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[HIDDEN_KEY]')
    .replace(/AQ\.[0-9A-Za-z._-]{10,}/g, '[HIDDEN_KEY]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);
}

function mapGeminiError(err: unknown): HandlerResult {
  const message = err instanceof Error ? err.message : 'Terjadi kesalahan saat memanggil layanan AI.';
  const lower = message.toLowerCase();
  const detail = sanitizeErrorDetail(message);

  console.error('Gemini API error detail:', detail);

  if (lower.includes('endpoint not supported')) {
    return {
      status: 502,
      body: {
        error: `Endpoint Gemini tidak didukung oleh tipe API key/proyek ini. Detail: ${detail}`,
      },
    };
  }
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      body: {
        error: `Kunci API tidak valid atau tidak memiliki izin. Periksa nilai GEMINI_API_KEY di Netlify (pastikan tanpa spasi/tanda kutip dan API key aktif). Detail: ${detail}`,
      },
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return {
      status: 429,
      body: {
        error: `Kuota layanan AI sedang penuh. Coba beberapa saat lagi atau periksa paket API key Anda. Detail: ${detail}`,
      },
    };
  }
  if (lower.includes('gemini_api_key')) {
    return {
      status: 503,
      body: {
        error: 'GEMINI_API_KEY belum ditambahkan di Environment Variables hosting (Netlify/server).',
      },
    };
  }
  return {status: 500, body: {error: detail}};
}

function isEndpointUnsupportedError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err ?? '');
  const lower = message.toLowerCase();
  return lower.includes('endpoint not supported') || lower.includes('interactions');
}

async function callGeminiText(systemInstruction: string, prompt: string): Promise<string> {
  const ai = getGeminiClient();
  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: prompt,
      generation_config: {thinking_level: 'low'},
      store: false,
    });
    return (interaction.output_text ?? '').trim();
  } catch (err) {
    if (!isEndpointUnsupportedError(err)) {
      throw err;
    }
    const response = await ai.models.generateContent({
      model: 'gemini-helium',
      contents: prompt,
      config: {systemInstruction},
    });
    return (response.text ?? '').trim();
  }
}

async function callGeminiMultimodal(
  images: Array<{data: string; mimeType: string}>,
  promptText: string
): Promise<string> {
  const ai = getGeminiClient();
  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        ...images.map((img) => ({
          type: 'image' as const,
          mime_type: img.mimeType || 'image/jpeg',
          data: img.data,
        })),
        {type: 'text' as const, text: promptText},
      ],
      generation_config: {thinking_level: 'low'},
      store: false,
    });
    return (interaction.output_text ?? '').trim();
  } catch (err) {
    if (!isEndpointUnsupportedError(err)) {
      throw err;
    }
    const response = await ai.models.generateContent({
      model: 'gemini-helium',
      contents: [
        ...images.map((img) => ({
          inlineData: {
            mimeType: img.mimeType || 'image/jpeg',
            data: img.data,
          },
        })),
        {text: promptText},
      ],
    });
    return (response.text ?? '').trim();
  }
}

export async function handleExpandBackground(rawBody: unknown): Promise<HandlerResult> {
  try {
    const body = (rawBody ?? {}) as {
      category?: TrialCategory;
      brief?: string;
      product?: string;
      machine?: string;
      language?: 'en' | 'id';
      compositionsSummary?: string;
    };

    const {
      category = 'existing_issue',
      brief = '',
      product = '',
      machine = '',
      language = 'en',
      compositionsSummary = '',
    } = body;

    if (!brief || typeof brief !== 'string' || brief.trim().length < 3) {
      return {status: 400, body: {error: 'Mohon isi penjelasan singkat background terlebih dahulu.'}};
    }

    const safeCategory: TrialCategory =
      category === 'new_product' || category === 'recomposition' ? category : 'existing_issue';
    const langLabel = language === 'id' ? 'Bahasa Indonesia formal teknis' : 'formal industrial English';
    const contextHint = CATEGORY_CONTEXT[safeCategory][language === 'id' ? 'id' : 'en'];

    const systemInstruction = `You are a senior Polymer & Plastic Extrusion R&D engineer writing section "I. Objective of the experiment" for a formal PAN ERA Trial Report.
Write strictly in ${langLabel}.
Style rules:
- Produce 2 concise, crisp, well-structured paragraphs suitable for an official ISO-style industrial trial report.
- Never invent fabricated numerical test results or supplier claims that were not provided by the user.
- Keep it direct, objective, and grounded in the user's input (matching classic PAN ERA reports: clear reason for the trial, what is being evaluated, and how the results will be used for production decision-making).
- Output plain prose paragraphs only — NO markdown headings, NO bullet lists, NO quotes, NO preamble.`;

    const prompt = [
      `Trial Category Context: ${contextHint}`,
      product.trim() ? `Product / Material Code: ${product.trim()}` : '',
      machine.trim() ? `Machine / Line: ${machine.trim()}` : '',
      compositionsSummary.trim() ? `Planned compositions summary: ${compositionsSummary.trim()}` : '',
      `User's brief note:\n${brief.trim()}`,
      `Write the Objective of the experiment in ${language === 'id' ? 'Bahasa Indonesia' : 'English'}.`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const text = await callGeminiText(systemInstruction, prompt);
    if (!text) {
      return {status: 502, body: {error: 'Layanan AI tidak mengembalikan teks. Silakan coba lagi.'}};
    }
    return {status: 200, body: {text}};
  } catch (err) {
    return mapGeminiError(err);
  }
}

export async function handlePolishResult(rawBody: unknown): Promise<HandlerResult> {
  try {
    const body = (rawBody ?? {}) as {
      category?: TrialCategory;
      compositionName?: string;
      materials?: Array<{name: string; percent: string | number}>;
      rawResult?: string;
      judgement?: string;
      metrics?: Array<{label: string; value: string}>;
      language?: 'en' | 'id';
    };

    const {
      category = 'existing_issue',
      compositionName = 'Composition 1',
      materials = [],
      rawResult = '',
      judgement = '',
      metrics = [],
      language = 'en',
    } = body;

    if (!rawResult || typeof rawResult !== 'string' || rawResult.trim().length < 2) {
      return {status: 400, body: {error: 'Mohon ketik catatan hasil komposisi terlebih dahulu.'}};
    }

    const langLabel = language === 'id' ? 'Bahasa Indonesia formal teknis' : 'formal industrial English';
    const systemInstruction = `You are a Polymer & Plastic Extrusion R&D engineer polishing observation notes for the Result paragraph of a PAN ERA Trial Report.
Write strictly in ${langLabel}.
Preserve exact technical terms commonly used in Indonesian plastic plants where helpful (e.g., 'gembos', MFI values, gram/m, Level 2, pinhole) — if writing in English, keep local defect terms in single quotes if the user mentioned them (e.g., 'gembos').
Do NOT fabricate numbers, defects, or causes not supported by the user's note.
Write 1 clean, concise paragraph (2–4 sentences). Plain text only, no markdown or bullets.`;

    const matText = materials
      .filter((m) => m.name?.trim())
      .map((m) => `${m.name.trim()}: ${m.percent}%`)
      .join(', ');
    const metText = metrics
      .filter((m) => m.label?.trim() && m.value?.trim())
      .map((m) => `${m.label.trim()} = ${m.value.trim()}`)
      .join(', ');

    const prompt = [
      `Trial Category: ${category}`,
      `Composition: ${compositionName}`,
      matText ? `Materials: ${matText}` : '',
      judgement ? `Judgement: ${judgement}` : '',
      metText ? `Measurements: ${metText}` : '',
      `Raw field observation:\n${rawResult.trim()}`,
      `Rewrite this into a formal Result paragraph in ${language === 'id' ? 'Bahasa Indonesia' : 'English'}.`,
    ]
      .filter(Boolean)
      .join('\n');

    const text = await callGeminiText(systemInstruction, prompt);
    if (!text) {
      return {status: 502, body: {error: 'Layanan AI tidak mengembalikan teks. Silakan coba lagi.'}};
    }
    return {status: 200, body: {text}};
  } catch (err) {
    return mapGeminiError(err);
  }
}

export async function handleGenerateConclusion(rawBody: unknown): Promise<HandlerResult> {
  try {
    const body = (rawBody ?? {}) as {
      category?: TrialCategory;
      objective?: string;
      product?: string;
      compositions?: Array<{
        title: string;
        materials: Array<{name: string; percent: string | number}>;
        resultText: string;
        judgement: string;
        metrics: Array<{label: string; value: string}>;
      }>;
      rawConclusion?: string;
      language?: 'en' | 'id';
    };

    const {
      category = 'existing_issue',
      objective = '',
      product = '',
      compositions = [],
      rawConclusion = '',
      language = 'en',
    } = body;

    if (!compositions.length && !rawConclusion.trim()) {
      return {
        status: 400,
        body: {error: 'Tambahkan minimal satu komposisi atau catatan kesimpulan terlebih dahulu.'},
      };
    }

    const langLabel = language === 'id' ? 'Bahasa Indonesia formal teknis' : 'formal industrial English';
    const systemInstruction = `You are a senior Polymer & Plastic Extrusion R&D engineer writing the Conclusion & Recommendation section of a PAN ERA Trial Report.
Write strictly in ${langLabel}.
Requirements:
- Ground every claim strictly in the provided objective, compositions, measurements, judgements, and user notes. Do NOT invent unstated metrics or test data.
- Clearly state whether the material/formulation is usable in production, which composition performed best, what limits/conditions apply (e.g., sorting control, max % dosage, residual gaps, cost trade-off), and the safest practical recommendation.
- Produce 1–2 concise, authoritative paragraphs. Plain prose only, NO markdown headings, NO bullet lists.`;

    const compBlocks = compositions
      .map((c, idx) => {
        const mats = (c.materials ?? [])
          .filter((m) => m.name?.trim())
          .map((m) => `${m.name.trim()} ${m.percent}%`)
          .join(', ');
        const mets = (c.metrics ?? [])
          .filter((m) => m.label?.trim() && m.value?.trim())
          .map((m) => `${m.label.trim()}: ${m.value.trim()}`)
          .join('; ');
        return `${c.title || `Composition ${idx + 1}`} [${c.judgement || '-'}]\nMaterials: ${mats || '-'}\nMeasurements: ${mets || '-'}\nObservation: ${c.resultText || '-'}`;
      })
      .join('\n\n');

    const prompt = [
      `Category: ${category}`,
      product ? `Product: ${product}` : '',
      objective ? `Objective:\n${objective}` : '',
      compBlocks ? `Compositions & Results:\n${compBlocks}` : '',
      rawConclusion.trim() ? `User's draft conclusion/recommendation note:\n${rawConclusion.trim()}` : '',
      `Draft the formal Conclusion & Recommendation in ${language === 'id' ? 'Bahasa Indonesia' : 'English'}.`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const text = await callGeminiText(systemInstruction, prompt);
    if (!text) {
      return {status: 502, body: {error: 'Layanan AI tidak mengembalikan teks. Silakan coba lagi.'}};
    }
    return {status: 200, body: {text}};
  } catch (err) {
    return mapGeminiError(err);
  }
}

export async function handleExtractParameters(rawBody: unknown): Promise<HandlerResult> {
  try {
    const body = (rawBody ?? {}) as {
      images?: Array<{data: string; mimeType: string}>;
      language?: 'en' | 'id';
    };

    const {images = [], language = 'id'} = body;

    if (!Array.isArray(images) || images.length === 0) {
      return {status: 400, body: {error: 'Unggah minimal satu foto parameter terlebih dahulu.'}};
    }

    const validImages = images.slice(0, 6).filter((img) => img && typeof img.data === 'string' && img.data.length > 0);
    if (validImages.length === 0) {
      return {status: 400, body: {error: 'Format foto parameter tidak valid.'}};
    }

    const promptText =
      language === 'en'
        ? 'Read all visible machine/extruder/blown-film processing parameters from these panel photos (such as Cylinder/Zone temperatures PV/SV, Die Head, Filter Head, Screen, Main Motor Speed, Blower Speed, Gravimetric Output/Width Control, Pressure, Current). Output a concise plain-text list using "Parameter: Value" per line. If a reading is blurry or unreadable, mark it as "(kurang terbaca)". Do not invent numbers.'
        : 'Baca semua angka parameter mesin (extruder/pelletizing/blown film) yang terlihat jelas dari foto panel ini (misalnya suhu Cylinder/Barrel/Zone PV/SV, Die Head, Filter Head, Speed Motor/Screw, Blower, Pressure, Current, Output, Lebar/Width). Tulis daftar singkat teks biasa dengan format "Parameter: Nilai" per baris. Jika angka buram/tidak terbaca, tulis "(kurang terbaca)". Jangan mengarang angka.';

    const text = await callGeminiMultimodal(validImages, promptText);
    if (!text) {
      return {status: 502, body: {error: 'Tidak ada parameter yang berhasil dibaca dari foto.'}};
    }
    return {status: 200, body: {text}};
  } catch (err) {
    return mapGeminiError(err);
  }
}
