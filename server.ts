import dotenv from 'dotenv';
dotenv.config();

import express, {type Request, type Response} from 'express';
import path from 'path';
import {fileURLToPath} from 'url';
import fs from 'fs';
import {GoogleGenAI} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.use(express.json({limit: '25mb'}));

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY tidak tersedia pada environment server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
  });
}

type TrialCategory = 'new_product' | 'existing_issue' | 'recomposition';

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

function handleGeminiError(res: Response, err: unknown) {
  const message = err instanceof Error ? err.message : 'Terjadi kesalahan saat memanggil layanan AI.';
  const lower = message.toLowerCase();
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    res.status(403).json({
      error: 'Kunci API tidak valid atau tidak memiliki izin. Silakan periksa Settings > Secrets.',
    });
    return;
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    res.status(429).json({
      error: 'Kuota layanan AI sedang penuh. Coba beberapa saat lagi atau periksa paket di Settings > Secrets.',
    });
    return;
  }
  if (lower.includes('gemini_api_key')) {
    res.status(503).json({
      error: 'GEMINI_API_KEY belum dikonfigurasi di server.',
    });
    return;
  }
  console.error('Gemini API error:', err);
  res.status(500).json({error: message});
}

async function callGeminiText(systemInstruction: string, prompt: string): Promise<string> {
  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: systemInstruction,
    input: prompt,
    generation_config: {thinking_level: 'low'},
    store: false,
  });
  return (interaction.output_text ?? '').trim();
}

app.post('/api/ai/expand-background', async (req: Request, res: Response) => {
  try {
    const {
      category = 'existing_issue',
      brief = '',
      product = '',
      machine = '',
      language = 'en',
      compositionsSummary = '',
    } = req.body as {
      category?: TrialCategory;
      brief?: string;
      product?: string;
      machine?: string;
      language?: 'en' | 'id';
      compositionsSummary?: string;
    };

    if (!brief || typeof brief !== 'string' || brief.trim().length < 3) {
      res.status(400).json({error: 'Mohon isi penjelasan singkat background terlebih dahulu.'});
      return;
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
      res.status(502).json({error: 'Layanan AI tidak mengembalikan teks. Silakan coba lagi.'});
      return;
    }
    res.json({text});
  } catch (err) {
    handleGeminiError(res, err);
  }
});

app.post('/api/ai/polish-result', async (req: Request, res: Response) => {
  try {
    const {
      category = 'existing_issue',
      compositionName = 'Composition 1',
      materials = [],
      rawResult = '',
      judgement = '',
      metrics = [],
      language = 'en',
    } = req.body as {
      category?: TrialCategory;
      compositionName?: string;
      materials?: Array<{name: string; percent: string | number}>;
      rawResult?: string;
      judgement?: string;
      metrics?: Array<{label: string; value: string}>;
      language?: 'en' | 'id';
    };

    if (!rawResult || typeof rawResult !== 'string' || rawResult.trim().length < 2) {
      res.status(400).json({error: 'Mohon ketik catatan hasil komposisi terlebih dahulu.'});
      return;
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
      res.status(502).json({error: 'Layanan AI tidak mengembalikan teks. Silakan coba lagi.'});
      return;
    }
    res.json({text});
  } catch (err) {
    handleGeminiError(res, err);
  }
});

app.post('/api/ai/generate-conclusion', async (req: Request, res: Response) => {
  try {
    const {
      category = 'existing_issue',
      objective = '',
      product = '',
      compositions = [],
      rawConclusion = '',
      language = 'en',
    } = req.body as {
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

    if (!compositions.length && !rawConclusion.trim()) {
      res.status(400).json({error: 'Tambahkan minimal satu komposisi atau catatan kesimpulan terlebih dahulu.'});
      return;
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
      res.status(502).json({error: 'Layanan AI tidak mengembalikan teks. Silakan coba lagi.'});
      return;
    }
    res.json({text});
  } catch (err) {
    handleGeminiError(res, err);
  }
});

app.post('/api/ai/extract-parameters', async (req: Request, res: Response) => {
  try {
    const {images = [], language = 'id'} = req.body as {
      images?: Array<{data: string; mimeType: string}>;
      language?: 'en' | 'id';
    };

    if (!Array.isArray(images) || images.length === 0) {
      res.status(400).json({error: 'Unggah minimal satu foto parameter terlebih dahulu.'});
      return;
    }

    const ai = getGeminiClient();
    const validImages = images.slice(0, 6).filter((img) => img && typeof img.data === 'string' && img.data.length > 0);
    if (validImages.length === 0) {
      res.status(400).json({error: 'Format foto parameter tidak valid.'});
      return;
    }

    const promptText =
      language === 'en'
        ? 'Read all visible machine/extruder/blown-film processing parameters from these panel photos (such as Cylinder/Zone temperatures PV/SV, Die Head, Filter Head, Screen, Main Motor Speed, Blower Speed, Gravimetric Output/Width Control, Pressure, Current). Output a concise plain-text list using "Parameter: Value" per line. If a reading is blurry or unreadable, mark it as "(kurang terbaca)". Do not invent numbers.'
        : 'Baca semua angka parameter mesin (extruder/pelletizing/blown film) yang terlihat jelas dari foto panel ini (misalnya suhu Cylinder/Barrel/Zone PV/SV, Die Head, Filter Head, Speed Motor/Screw, Blower, Pressure, Current, Output, Lebar/Width). Tulis daftar singkat teks biasa dengan format "Parameter: Nilai" per baris. Jika angka buram/tidak terbaca, tulis "(kurang terbaca)". Jangan mengarang angka.';

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        ...validImages.map((img) => ({
          type: 'image' as const,
          mime_type: img.mimeType || 'image/jpeg',
          data: img.data,
        })),
        {type: 'text' as const, text: promptText},
      ],
      generation_config: {thinking_level: 'low'},
      store: false,
    });

    const text = (interaction.output_text ?? '').trim();
    if (!text) {
      res.status(502).json({error: 'Tidak ada parameter yang berhasil dibaca dari foto.'});
      return;
    }
    res.json({text});
  } catch (err) {
    handleGeminiError(res, err);
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Trial Report Builder server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
