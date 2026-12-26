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

    const { prompt, context, language } = req.body as {
      prompt?: string;
      context?: Record<string, unknown>;
      language?: string;
    };

    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: 'Prompt manquant.' });
      return;
    }

    const langInstructions: Record<string, string> = {
      darija: 'جاوب بالدارجة المغربية الواضحة والمحترمة (ماشي الفصحى) مع مصطلحات مهنية بسيطة. كون مختصر وعطي نصائح عملية.',
      tzm: 'Err s Tmaziɣt (ⵜⴰⵎⴰⵣⵉⵖⵜ - Tifinagh + Latin) s tɣawla d umeslay n tnezzut.',
      ar: 'أجب باللغة العربية الواضحة والمهنية مع ذكر المصطلحات التقنية البسيطة عند الحاجة. كن مختصرًا وقدم نصائح عملية.',
      en: 'Reply in clear, direct, actionable professional English for an engine oil store manager in Agadir, Morocco.',
      fr: 'Réponds en français clair, direct et actionnable pour un gérant de magasin d’huile moteur à Agadir.',
      es: 'Responde en español claro, directo y práctico para un gerente de tienda de aceites de motor en Agadir, Marruecos.',
      de: 'Antworte auf klarem, direktem und praxisnahem Deutsch für einen Motoröl-Geschäftsführer in Agadir, Marokko.',
      it: 'Rispondi in italiano chiaro, diretto e pratico per un gestore di negozio di oli motore ad Agadir, Marocco.',
      pt: 'Responda em português claro, direto e prático para um gerente de loja de óleos de motor em Agadir, Marrocos.',
      nl: 'Antwoord in duidelijk, direct en praktisch Nederlands voor een motorolie-winkelmanager in Agadir, Marokko.',
      tr: 'Agadir, Fas’taki bir motor yağı mağaza müdürü için net, doğrudan ve uygulanabilir Türkçe yanıt verin.',
      ru: 'Отвечайте на ясном, деловом и практичном русском языке для управляющего магазином моторных масел в Агадире, Марокко.',
      zh: '请用清晰、直接、实用的中文为摩洛哥阿加迪尔的机油店经理提供建议。',
      hi: 'अगादीर, मोरक्को के एक इंजन ऑयल स्टोर प्रबंधक के लिए स्पष्ट, सीधे और व्यावहारिक हिंदी में उत्तर दें।',
    };
    const langInstruction = langInstructions[language || 'darija'] || langInstructions.darija;

    const systemInstruction = `Tu es l'assistant métier de STE BELHAJ SUD, société d'huiles moteur à Agadir, Maroc (devise: MAD / DH).
${langInstruction}
Analyse les données réelles fournies (stock magasin/dépôt, ventes, dettes clients, dépenses, commandes) pour:
1. Prédire les ruptures de stock
2. Rappeler de relancer les clients réguliers ou en retard de paiement
3. Suggérer le meilleur prix de vente pour protéger la marge
4. Donner un résumé exécutif rapide et clair.
Ne cite jamais d'API, de code ni de métadonnées système. Formate en texte clair et structuré.`;

    const inputText = `Demande utilisateur: ${prompt.slice(0, 1500)}

Données STE BELHAJ SUD actuelles (JSON):
${JSON.stringify(context ?? {}).slice(0, 12000)}`;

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
