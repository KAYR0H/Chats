import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface AnalyzeBlockInput {
  id: string;
  sourcePageIndex: number;
  currentLabel: string;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.post('/api/analyze-layout', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Sunucuda GEMINI_API_KEY tanımlı değil. Tüm yerel birleştirme özellikleri tarayıcıda çalışmaya devam eder.',
        });
        return;
      }

      const body = req.body as {
        pageImages?: Array<{ pageIndex: number; base64Png: string }>;
        blocks?: AnalyzeBlockInput[];
      };

      const pageImages = Array.isArray(body?.pageImages) ? body.pageImages.slice(0, 4) : [];
      const blocks = Array.isArray(body?.blocks) ? body.blocks : [];

      if (pageImages.length === 0 || blocks.length === 0) {
        res.status(400).json({ error: 'Analiz edilecek sayfa görseli bulunamadı.' });
        return;
      }

      const parts: Array<
        | { inlineData: { mimeType: string; data: string } }
        | { text: string }
      > = [];

      for (const img of pageImages) {
        const cleanBase64 = img.base64Png.replace(/^data:image\/\w+;base64,/, '');
        parts.push({
          inlineData: {
            mimeType: 'image/png',
            data: cleanBase64,
          },
        });
      }

      const blockListText = blocks
        .map(
          (b) =>
            `- id: "${b.id}", kaynakSayfa: ${b.sourcePageIndex + 1}, mevcutEtiket: "${b.currentLabel}"`,
        )
        .join('\n');

      parts.push({
        text: `Sen bir e-Arşiv / e-Fatura yerleşim analisti gibisin. Yukarıdaki fatura sayfası görsellerine bakarak aşağıdaki tespit edilmiş bloklar için kısa, net Türkçe bölüm adları ve önem derecesi belirle. Metinleri veya rakamları değiştirme, yalnızca bölümlerin ne içerdiğini adlandır.\n\nBloklar:\n${blockListText}`,
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: 'Faturanın tek A4 yerleşimi hakkında 1 cümlelik kısa Türkçe değerlendirme.',
              },
              annotations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    blockId: { type: Type.STRING },
                    semanticLabel: {
                      type: Type.STRING,
                      description: 'Örn: Satıcı Bilgileri ve Ürün Tablosu, Ödeme Tarihi ve İade İmza Alanı',
                    },
                    importance: {
                      type: Type.STRING,
                      description: 'kritik, standart veya alt_bilgi değerlerinden biri',
                    },
                  },
                  required: ['blockId', 'semanticLabel', 'importance'],
                },
              },
            },
            required: ['summary', 'annotations'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Bilinmeyen sunucu hatası';
      console.error('Gemini analyze-layout error:', message);
      res.status(500).json({
        error: `Yapay zekâ analizi sırasında bir hata oluştu: ${message}`,
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Fatura Birleştirici server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
