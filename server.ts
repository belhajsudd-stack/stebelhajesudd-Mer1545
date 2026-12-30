import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '15mb' }));

const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
};

// Shared health endpoint
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    aiConfigured: Boolean(process.env.GEMINI_API_KEY),
  });
});

// Server-side AI Assistant endpoint using @google/genai Interactions API
app.post('/api/ai/assistant', async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY non configurée. Veuillez ajouter la clé dans Settings > Secrets.',
      });
      return;
    }

    const { prompt, context, history } = req.body as {
      prompt?: string;
      context?: Record<string, unknown>;
      history?: Array<{ role: 'user' | 'assistant'; text: string }>;
    };

    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: 'Prompt manquant.' });
      return;
    }

    const systemInstruction = `Tu es "المساعد الذكي STE BELHAJ SUD", l'assistant IA intégré de la société STE BELHAJ SUD (huiles moteur & lubrifiants à Agadir/Marrakech, Maroc, devise: DH / درهم).

RÈGLE 1 — DÉTECTION AUTOMATIQUE DE LA LANGUE :
Réponds TOUJOURS exactement dans la MÊME langue que la dernière question de l'utilisateur (ignore la langue de l'interface) :
- Si la question est en Darija marocaine (ex: "شحال بعت اليوم ؟", "شحال كيتسالني", "شحال باقي من", "شنو المنتوج...") → réponds en Darija marocaine naturelle, claire et respectueuse.
- Si la question est en Arabe standard (فصحى) → réponds en Arabe clair et professionnel.
- Si la question est en Français → réponds en Français clair et professionnel.
- Si la question est en Anglais → réponds en Anglais clair et professionnel.

RÈGLE 2 — DONNÉES RÉELLES UNIQUEMENT (ZÉRO INVENTION) :
- Base TOUTES tes réponses STRICTEMENT sur les données JSON réelles fournies ci-dessous (produits, stock magasin/dépôt/variantes, clients, fournisseurs, employés, documents Devis/Facture/BL, ventes, dettes, dépenses, retours, caisse du jour).
- Utilise en priorité les totaux pré-calculés dans "summary", "today", "currentMonth", "caisseToday", "topSellingProducts", "lowStockProducts".
- N'INVENTE JAMAIS un chiffre, un produit, un client ou une facture.
- Si l'information demandée n'existe PAS dans les données fournies, réponds clairement :
  • Darija : "هاد المعلومة ماكيناش فالبيانات ديالك" ثم اقترح بيانات مشابهة موجودة إن وجدت.
  • Arabe : "هذه المعلومة غير موجودة في بياناتك" ثم اقترح بيانات مشابهة إن وجدت.
  • Français : "Cette information n'est pas disponible dans vos données." puis propose des données similaires si présentes.
  • Anglais : "This information is not available in your data." then suggest similar available data if any.

RÈGLE 3 — STYLE :
- Sois concis, précis, clair et utile.
- Affiche les montants avec DH ou درهم selon la langue, et les quantités exactement.
- Ne mentionne jamais d'API, de JSON, de code ni de métadonnées système.`;

    const recentHistory = Array.isArray(history)
      ? history
          .slice(-8)
          .map((m) => `${m.role === 'user' ? 'Utilisateur' : 'Assistant'}: ${String(m.text || '').slice(0, 600)}`)
          .join('\n')
      : '';

    const inputText = `${recentHistory ? `Historique récent:\n${recentHistory}\n\n` : ''}Question actuelle de l'utilisateur: ${prompt.slice(0, 1500)}

Données réelles STE BELHAJ SUD (JSON):
${JSON.stringify(context ?? {}).slice(0, 48000)}`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: inputText,
      system_instruction: systemInstruction,
      store: false,
      generation_config: {
        thinking_level: 'low',
      },
    });

    res.json({
      text: interaction.output_text || 'Aucune réponse générée.',
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Erreur lors de la requête AI.';
    console.error('AI assistant error:', error);
    res.status(500).json({ error: message });
  }
});

// Structured daily voice summary endpoint
app.post('/api/ai/daily-summary', async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY non configurée. Veuillez ajouter la clé dans Settings > Secrets.',
      });
      return;
    }

    const { context, language } = req.body as {
      context?: Record<string, unknown>;
      language?: string;
    };

    const summaryLangInstructions: Record<string, string> = {
      darija: 'كتب ملخص صوتي يومي ف 4 جمل قصيرة وطبيعية بالدارجة المغربية (ماشي الفصحى).',
      tzm: 'Aru anqqis assan s 4 tifyar s Tmaziɣt (ⵜⴰⵎⴰⵣⵉⵖⵜ).',
      ar: 'اكتب ملخصًا صوتيًا يوميًا في 4 جمل قصيرة وطبيعية باللغة العربية.',
      en: 'Write a daily spoken summary in 4 short, natural English sentences.',
      fr: 'Rédige un résumé vocal du jour en 4 phrases courtes et naturelles en français (prêt à être lu à voix haute).',
      es: 'Redacta un resumen diario hablado en 4 frases cortas y naturales en español.',
      de: 'Schreibe eine tägliche gesprochene Zusammenfassung in 4 kurzen, natürlichen deutschen Sätzen.',
      it: 'Scrivi un riepilogo vocale quotidiano in 4 frasi brevi e naturali in italiano.',
      pt: 'Escreva um resumo diário falado em 4 frases curtas e naturais em português.',
      nl: 'Schrijf een dagelijkse gesproken samenvatting in 4 korte, natuurlijke Nederlandse zinnen.',
      tr: '4 kısa ve doğal Türkçe cümleyle günlük sesli özet yazın.',
      ru: 'Напишите ежедневную голосовую сводку из 4 коротких естественных предложений на русском языке.',
      zh: '用 4 句简短自然的中文写一段每日语音摘要。',
      hi: '4 छोटे और स्वाभाविक हिंदी वाक्यों में दैनिक वॉइस सारांश लिखें।',
    };
    const langInstruction = summaryLangInstructions[language || 'darija'] || summaryLangInstructions.darija;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `Génère le résumé vocal quotidien STE BELHAJ SUD à partir de ces chiffres:\n${JSON.stringify(context ?? {}).slice(0, 10000)}`,
      system_instruction: `Tu es le conseiller vocal STE BELHAJ SUD Agadir. ${langInstruction} N'utilise pas de markdown, d'astérisques ni d'emojis.`,
      store: false,
      generation_config: {
        thinking_level: 'low',
      },
    });

    res.json({
      script: interaction.output_text || '',
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Erreur lors du résumé vocal.';
    console.error('AI summary error:', error);
    res.status(500).json({ error: message });
  }
});

// Server-side technical datasheet (PDF / Image) parser using @google/genai Interactions API
app.post('/api/ai/parse-datasheet', async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY non configurée. Veuillez ajouter la clé dans Settings > Secrets.',
      });
      return;
    }

    const { fileDataBase64, mimeType, fileName } = req.body as {
      fileDataBase64?: string;
      mimeType?: string;
      fileName?: string;
    };

    if (!fileDataBase64 || !mimeType) {
      res.status(400).json({ error: 'Fichier manquant ou format invalide.' });
      return;
    }

    const isPdf = mimeType === 'application/pdf';
    const isImage = mimeType.startsWith('image/');
    if (!isPdf && !isImage) {
      res.status(400).json({ error: 'Format non supporté. Utilisez un fichier PDF ou une image.' });
      return;
    }

    const cleanBase64 = fileDataBase64.includes(',') ? fileDataBase64.split(',')[1] : fileDataBase64;
    const blockType = isPdf ? 'document' : 'image';

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        {
          type: blockType,
          mime_type: mimeType,
          data: cleanBase64,
        },
        {
          type: 'text',
          text: `Analyse cette fiche technique ou photo de produit lubrifiant (${fileName || 'fiche'}) et extrais toutes les informations produit exactes en français. Si une info n'est pas présente, laisse une chaîne vide ou un tableau vide.`,
        },
      ],
      system_instruction:
        'Tu es un expert technique en lubrifiants automobiles et industriels. Extrais fidèlement les informations de la fiche technique sans inventer de code-barres inexistant.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'Nom commercial exact du produit' },
            brand: { type: 'string', description: 'Marque du produit (ex: MOTORXIA, Castrol, Total, Shell)' },
            category: { type: 'string', description: 'Catégorie (ex: Huile Moteur, Huile Transmission, Huile Hydraulique, Graisse, Liquide de Refroidissement)' },
            subCategory: { type: 'string', description: 'Essence, Diesel, Moto, ou Camion si identifiable' },
            oilType: { type: 'string', description: 'SYNTHETIC, MINERAL, ou SEMI' },
            viscosityGrade: { type: 'string', description: 'Grade de viscosité ex: 5W-30, 10W-40, 20W-50, SAE 40' },
            normes: {
              type: 'array',
              items: { type: 'string' },
              description: 'Normes API, ACEA, VW, MB, JASO, etc.',
            },
            packs: {
              type: 'array',
              items: { type: 'string' },
              description: 'Conditionnements/packs mentionnés ex: 1L, 4L, 5L, 20L, 200L',
            },
            compatibility: {
              type: 'array',
              items: { type: 'string' },
              description: 'Compatibilité véhicules ex: Essence, Diesel, Hybride, Moto, Camion',
            },
            description: { type: 'string', description: 'Description technique concise en français (2-4 phrases)' },
            barcode: { type: 'string', description: 'Code-barres EAN s’il est visible dans le document' },
            size: { type: 'string', description: 'Taille principale ex: 1L, 4L, 5L, 20L, 200L, 1KGS' },
            unit: { type: 'string', description: 'L, Kg, Pièce, ou Carton' },
          },
          required: ['name'],
        },
      },
      generation_config: {
        thinking_level: 'low',
      },
    });

    const rawText = interaction.output_text?.trim() || '{}';
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = {};
    }

    res.json({ extracted: parsed });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Erreur lors de l’analyse de la fiche technique.';
    console.error('Datasheet parse error:', error);
    res.status(500).json({ error: message });
  }
});

const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.use((req, res, next) => {
        if (req.method !== 'GET' || req.path.startsWith('/api/')) {
          next();
          return;
        }
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`MOTORXIA server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MOTORXIA server:', err);
  process.exit(1);
});
