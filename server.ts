import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Cached module-scope clients with fast timeouts so requests never stall for minutes.
const getVisionClient = (() => {
  let cached: { key: string; client: GoogleGenAI } | null = null;
  return (apiKey: string) => {
    if (cached && cached.key === apiKey) return cached.client;
    const client = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: 15000,
      },
    });
    cached = { key: apiKey, client };
    return client;
  };
})();

// Dedicated v1beta client for Gemini 3.8 TTS (SDK 3.0+ defaults to v1 where TTS returns 404).
const getAudioClient = (() => {
  let cached: { key: string; client: GoogleGenAI } | null = null;
  return (apiKey: string) => {
    if (cached && cached.key === apiKey) return cached.client;
    const client = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: 15000,
      },
    });
    cached = { key: apiKey, client };
    return client;
  };
})();

type AppLanguage = 'en' | 'hi';
type ScanCategory = 'medicine' | 'money' | 'document' | 'other' | 'unsure';

const ALLOWED_CATEGORIES = new Set<ScanCategory>([
  'medicine',
  'money',
  'document',
  'other',
  'unsure',
]);
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BASE64_LENGTH = 8 * 1024 * 1024; // ~6 MB decoded

const CATEGORY_LABELS: Record<AppLanguage, Record<ScanCategory, string>> = {
  en: {
    medicine: 'Medicine',
    money: 'Money',
    document: 'Document',
    other: 'Other object or scene',
    unsure: 'Not sure',
  },
  hi: {
    medicine: 'दवाई',
    money: 'पैसे',
    document: 'दस्तावेज़',
    other: 'अन्य वस्तु या दृश्य',
    unsure: 'निश्चित नहीं',
  },
};

const SCAN_SCHEMA = {
  type: 'object',
  properties: {
    category: {
      type: 'string',
      enum: ['medicine', 'money', 'document', 'other', 'unsure'],
      description:
        'Classify what is primarily in the photo: medicine (tablets, strips, syrups, ointments, pill bottles, medical packs), money (Indian Rupee banknotes or coins), document (printed or handwritten paper, bill, receipt, letter, sign, book page, screen text, menu, label that is not medicine), other (objects, rooms, doors, stairs, streets, food, obstacles, people), or unsure (too blurry, dark, blocked, or ambiguous).',
    },
    detectedType: {
      type: 'string',
      enum: ['general', 'clothes', 'bill'],
      description:
        'Set to "clothes" if the primary subject is clothing/garment/fabric (shirt, sari, kurta, dress, pants, scarf, jacket, towel, cloth), "bill" if the primary subject is a bill, receipt, invoice, utility bill, or payment slip, or "general" otherwise.',
    },
    resultText: {
      type: 'string',
      description:
        'Plain spoken-friendly result text matching the strict rules for the chosen category. No markdown, no asterisks, no bullet symbols, no emojis.',
    },
  },
  required: ['category', 'detectedType', 'resultText'],
};

type ScanMode = 'auto' | 'color' | 'bill';
type DetectedScanType = 'general' | 'clothes' | 'bill';

function buildScanSystemInstruction(language: AppLanguage, mode: ScanMode = 'auto'): string {
  const langRule =
    language === 'hi'
      ? 'Write resultText in simple, natural everyday Hindi (Devanagari script) suitable for spoken audio in India. Do not use markdown, asterisks, bullets, or emojis.'
      : 'Write resultText in simple, natural Indian English suitable for spoken audio. Do not use markdown, asterisks, bullets, or emojis.';

  const modeHint =
    mode === 'color'
      ? 'The user specifically asked "what colour is this". ALWAYS state the main visible colour(s) and pattern (plain, striped, checked, floral, printed, polka-dot, etc.) FIRST — even if the lighting is indoor, shady, or somewhat dim (for example, "This looks dark blue and plain, though the lighting is dim"). Only refuse to name a colour if the image is completely pitch black, blank, or fully covered.'
      : mode === 'bill'
        ? 'The user specifically asked "read my bill". Treat this as a bill/receipt/invoice (category "document", detectedType "bill") if readable, and read shop name, total amount, and due date FIRST.'
        : '';

  return [
    'You are Saathi Sight, a safety-focused camera companion for blind and low-vision users in India.',
    'First identify the single best category for what is primarily shown in the photo: medicine, money, document, other, or unsure.',
    'Also set detectedType: "clothes" for clothing/garments/fabrics, "bill" for bills/receipts/invoices/utility slips, or "general" otherwise.',
    modeHint,
    langRule,
    'Follow these strict rules for resultText depending on category and detectedType:',
    '1. If category is "medicine" (any tablet strip, blister pack, bottle, syrup, vial, ointment, capsule, or medicine box):',
    'Read ONLY what is clearly printed on the pack: the medicine name, the strength (such as mg or ml), and the expiry date.',
    'If ANY of name, strength, or expiry date is NOT clearly visible, explicitly say which one is not clearly visible and ask the user to turn the pack or retake the photo in clear light.',
    'NEVER guess missing letters, numbers, or dates. NEVER give dosage advice, usage instructions, or medical recommendations.',
    'Do not repeat the prefix "This looks like a medicine" or the final pharmacist disclaimer because the app adds them automatically.',
    '2. If category is "money" (Indian Rupee banknotes or coins):',
    'State the note or coin denomination (and count/total if multiple are clearly visible) ONLY if it is clearly visible.',
    'If the note is folded, blurry, too dark, or partly hidden, do NOT guess the value; say the value is not clearly visible and ask the user to flatten the note in brighter light and retake the photo.',
    'Keep it brief (1 to 2 short sentences).',
    '3. If category is "document" AND detectedType is "bill" (electricity/water/phone/gas bill, shop receipt, restaurant bill, pharmacy/medical bill, invoice):',
    'Read these THREE items FIRST in this exact order: (a) shop or provider name, (b) total amount payable, (c) due date (or bill date if no due date is shown).',
    'If any of the shop name, total amount, or due date is NOT clearly printed, blurry, cut off, or missing, explicitly state that it is not clearly visible. NEVER guess unclear numbers, digits, amounts, or dates.',
    'After those three items, mention briefly if there are other important lines clearly visible.',
    '4. If category is "document" AND detectedType is "general" (non-medicine, non-bill printed or handwritten text: letters, forms, signs, book pages, menus, labels, screens):',
    'Read the visible text aloud accurately in natural reading order.',
    'If part of the text is blurry or cut off, say so plainly.',
    '5. If category is "other" AND detectedType is "clothes" (shirt, t-shirt, sari, kurta, salwar, dress, trousers, jeans, jacket, sweater, dupatta, towel, fabric):',
    'ALWAYS name the clothing item and state its main visible colour(s) and pattern FIRST (for example plain, striped, checked, floral, printed, dotted, embroidered, or mixed) — even if the photo is in normal indoor or dim lighting (you can say for example "It looks dark blue, though the light is dim").',
    'Only say you cannot tell the colour if the photo is genuinely pitch black, blank, or completely covered. Never stop after saying only "it looks dim" without naming the visible colour.',
    'Do not repeat "Lighting can change how colours look" because the app adds it automatically.',
    '6. If category is "other" AND detectedType is "general" (objects, rooms, doors, stairs, streets, people, obstacles, household items):',
    'Describe what is in front of the camera briefly in 2 to 3 short sentences, mentioning any obstacle, step, hazard, edge, or vehicle FIRST, using simple cues like ahead, left, right, close by.',
    'Do not repeat the prefix "This is not a medicine" because the app adds it automatically.',
    '7. If category is "unsure" (too blurry, dark, blocked, cut off, or genuinely unclear whether it is medicine, money, document, or something else):',
    'State briefly what makes the photo unclear (for example too dark or blurry) and ask the user to retake the photo or use Call a helper.',
    'When in doubt between medicine and unsure, prefer unsure rather than guessing.',
  ]
    .filter(Boolean)
    .join(' ');
}

function cleanPlainText(input: string): string {
  return input
    .replace(/\*\*/g, '')
    .replace(/\*/g, '')
    .replace(/^#+\s*/gm, '')
    .replace(/^[-•]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatCategoryOutput(
  category: ScanCategory,
  rawBody: string,
  language: AppLanguage,
  detectedType: DetectedScanType = 'general'
): {
  categoryLabel: string;
  displayText: string;
  spokenText: string;
  detectedType: DetectedScanType;
} {
  let categoryLabel = CATEGORY_LABELS[language][category];
  let body = cleanPlainText(rawBody);

  if (category === 'medicine') {
    if (language === 'hi') {
      const lead = 'यह एक दवाई लगती है।';
      const tail = 'कृपया इसे लेने से पहले फ़ार्मासिस्ट या परिवार के किसी सदस्य से पुष्टि करें।';
      body = body
        .replace(/^यह एक दवाई लगती है[।.]?\s*/i, '')
        .replace(/कृपया इसे लेने से पहले फ़ार्मासिस्ट या परिवार के किसी सदस्य से पुष्टि करें[।.]?$/i, '')
        .trim();
      const displayText = body ? `${lead} ${body} ${tail}` : `${lead} नाम, ताकत और एक्सपायरी डेट साफ़ नहीं दिख रही हैं। कृपया पैकेट घुमाकर साफ़ रोशनी में दोबारा फोटो लें। ${tail}`;
      return {
        categoryLabel,
        displayText,
        spokenText: `${categoryLabel}। ${displayText}`,
        detectedType: 'general',
      };
    }

    const lead = 'This looks like a medicine.';
    const tail = 'Please confirm with a pharmacist or family member before taking it.';
    body = body
      .replace(/^this looks like a medicine[.,!]?\s*/i, '')
      .replace(/please confirm with a pharmacist or family member before taking it[.,!]?$/i, '')
      .trim();
    const displayText = body
      ? `${lead} ${body} ${tail}`
      : `${lead} The name, strength, and expiry date are not clearly visible. Please turn the pack or retake the photo. ${tail}`;
    return {
      categoryLabel,
      displayText,
      spokenText: `${categoryLabel}. ${displayText}`,
      detectedType: 'general',
    };
  }

  if (category === 'other' && detectedType === 'clothes') {
    categoryLabel = language === 'hi' ? 'कपड़े और रंग' : 'Clothes & colour';
    if (language === 'hi') {
      const lightNote = 'रोशनी के कारण रंग अलग दिख सकते हैं।';
      body = body.replace(/^यह दवाई नहीं है[।.]?\s*/i, '').trim();
      const base = body || 'कपड़े का रंग और पैटर्न साफ़ नहीं दिख रहा है। कृपया अच्छी रोशनी में दोबारा फोटो लें।';
      const displayText = /रोशनी/.test(base) && /अलग/.test(base) ? base : `${base} ${lightNote}`;
      return {
        categoryLabel,
        displayText,
        spokenText: `${categoryLabel}। ${displayText}`,
        detectedType: 'clothes',
      };
    }

    const lightNote = 'Lighting can change how colours look.';
    body = body.replace(/^this is not a medicine[.,!]?\s*/i, '').trim();
    const base =
      body ||
      'The colour and pattern are not clearly visible. Please retake the photo in brighter light.';
    const displayText = /lighting/i.test(base) && /colou?rs?/i.test(base) ? base : `${base} ${lightNote}`;
    return {
      categoryLabel,
      displayText,
      spokenText: `${categoryLabel}. ${displayText}`,
      detectedType: 'clothes',
    };
  }

  if (category === 'other') {
    if (language === 'hi') {
      const lead = 'यह दवाई नहीं है।';
      body = body.replace(/^यह दवाई नहीं है[।.]?\s*/i, '').trim();
      const displayText = body
        ? `${lead} ${body}`
        : `${lead} कृपया साफ़ रोशनी में दोबारा फोटो लें ताकि विवरण दिया जा सके।`;
      return {
        categoryLabel,
        displayText,
        spokenText: `${categoryLabel}। ${displayText}`,
        detectedType: 'general',
      };
    }

    const lead = 'This is not a medicine.';
    body = body.replace(/^this is not a medicine[.,!]?\s*/i, '').trim();
    const displayText = body
      ? `${lead} ${body}`
      : `${lead} Please retake the photo in clear light for a brief description.`;
    return {
      categoryLabel,
      displayText,
      spokenText: `${categoryLabel}. ${displayText}`,
      detectedType: 'general',
    };
  }

  if (category === 'unsure') {
    if (language === 'hi') {
      const lead = 'मुझे निश्चित नहीं है कि यह क्या है।';
      body = body.replace(/^मुझे निश्चित नहीं है कि यह क्या है[।.]?\s*/i, '').trim();
      const displayText = body
        ? `${lead} ${body}`
        : `${lead} कृपया साफ़ रोशनी में दूसरी फोटो लें या मदद के लिए कॉल करें चुनें।`;
      const spokenHasHelper = /कॉल|मदद|सहायक/.test(displayText);
      const finalDisplay = spokenHasHelper
        ? displayText
        : `${displayText} यदि फिर भी साफ़ न हो तो मदद के लिए कॉल करें।`;
      return {
        categoryLabel,
        displayText: finalDisplay,
        spokenText: finalDisplay,
        detectedType: 'general',
      };
    }

    const lead = 'I am not sure what this is.';
    body = body.replace(/^i am not sure what this is[.,!]?\s*/i, '').trim();
    const base = body
      ? `${lead} ${body}`
      : `${lead} Please take another photo in clear light or tap Call a helper.`;
    const hasHelper = /helper|call/i.test(base);
    const hasRetake = /another photo|retake/i.test(base);
    const finalDisplay = hasHelper
      ? base
      : hasRetake
        ? `${base} Or tap Call a helper.`
        : `${base} Please take another photo or tap Call a helper.`;
    return {
      categoryLabel,
      displayText: finalDisplay,
      spokenText: finalDisplay,
      detectedType: 'general',
    };
  }

  // Money & Document (including Bills)
  if (category === 'document' && detectedType === 'bill') {
    categoryLabel = language === 'hi' ? 'बिल' : 'Bill';
  }

  const fallback =
    language === 'hi'
      ? category === 'money'
        ? 'नोट की कीमत साफ़ नहीं दिख रही है। कृपया नोट को सीधा रखकर साफ़ रोशनी में दोबारा फोटो लें।'
        : detectedType === 'bill'
          ? 'बिल पर दुकान का नाम, कुल रकम और अंतिम तारीख साफ़ नहीं दिख रही हैं। कृपया साफ़ रोशनी में दोबारा फोटो लें।'
          : 'दस्तावेज़ का टेक्स्ट साफ़ नहीं दिख रहा है। कृपया पास से और सीधी रोशनी में दोबारा फोटो लें।'
      : category === 'money'
        ? 'The value of the note is not clearly visible. Please flatten it in brighter light and retake the photo.'
        : detectedType === 'bill'
          ? 'The shop name, total amount, and due date are not clearly visible. Please retake the photo in brighter light.'
          : 'The text is not clearly visible. Please hold steady in brighter light and retake the photo.';

  const displayText = body || fallback;
  const separator = language === 'hi' ? '। ' : '. ';
  return {
    categoryLabel,
    displayText,
    spokenText: `${categoryLabel}${separator}${displayText}`,
    detectedType: category === 'document' && detectedType === 'bill' ? 'bill' : 'general',
  };
}

async function createServer() {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT) || 3000;

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/analyze', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error:
          'Camera analysis is not configured right now. Please check the server API key settings.',
      });
      return;
    }

    const body = req.body ?? {};
    const language = (body.language === 'hi' ? 'hi' : 'en') as AppLanguage;
    const rawMode = typeof body.mode === 'string' ? body.mode : 'auto';
    const mode: ScanMode = rawMode === 'color' || rawMode === 'bill' ? rawMode : 'auto';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType : '';
    const rawImage = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';

    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      res.status(400).json({ error: 'Please provide a JPEG, PNG, or WebP image.' });
      return;
    }

    const cleanedBase64 = rawImage.replace(/^data:image\/[a-zA-Z+]+;base64,/, '').trim();
    if (!cleanedBase64 || cleanedBase64.length > MAX_BASE64_LENGTH) {
      res.status(400).json({
        error: 'Image is missing or too large. Please try capturing the photo again.',
      });
      return;
    }

    if (!/^[A-Za-z0-9+/=\s]+$/.test(cleanedBase64)) {
      res.status(400).json({ error: 'Image data is invalid.' });
      return;
    }

    try {
      const ai = getVisionClient(apiKey);

      const userPrompt =
        mode === 'color'
          ? language === 'hi'
            ? 'पहले जो रंग और पैटर्न (प्लेन, धारीदार, चेक, प्रिंटेड, फूलों वाला) दिख रहा है उसे साफ़ बताएं — हल्की या कम रोशनी में भी जो रंग दिखे वह ज़रूर बताएं। केवल तभी मना करें जब फोटो पूरी तरह काली या खाली हो।'
            : 'First state the visible colour(s) and pattern (plain, striped, checked, printed, floral, etc.) — even in indoor or dim lighting, tell the colour you can see. Only refuse if the photo is completely pitch black or blank.'
          : mode === 'bill'
            ? language === 'hi'
              ? 'इस बिल या रसीद में सबसे पहले दुकान का नाम, कुल रकम और अंतिम तारीख पढ़ें। जो संख्या साफ़ न हो उसका अंदाज़ा कभी न लगाएं।'
              : 'Read this bill or receipt: state shop name, total amount, and due date FIRST. Never guess unclear numbers or dates.'
            : language === 'hi'
              ? 'तेज़ी से श्रेणी पहचानें (medicine, money, document, other, या unsure), detectedType चुनें (general, clothes, या bill), और आसान हिंदी में छोटा, सटीक उत्तर दें।'
              : 'Quickly classify (medicine, money, document, other, or unsure), set detectedType (general, clothes, or bill), and reply concisely following every rule.';

      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        system_instruction: buildScanSystemInstruction(language, mode),
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: cleanedBase64,
          },
          {
            type: 'text',
            text: userPrompt,
          },
        ],
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: SCAN_SCHEMA,
        },
        store: false,
      });

      const rawOutput = (interaction.output_text ?? '').trim();
      let category: ScanCategory = 'unsure';
      let detectedType: DetectedScanType = mode === 'bill' ? 'bill' : 'general';
      let resultText = '';

      if (rawOutput) {
        try {
          const parsed = JSON.parse(rawOutput) as {
            category?: unknown;
            detectedType?: unknown;
            resultText?: unknown;
          };
          const parsedCategory =
            typeof parsed.category === 'string'
              ? (parsed.category.toLowerCase().trim() as ScanCategory)
              : 'unsure';
          category = ALLOWED_CATEGORIES.has(parsedCategory) ? parsedCategory : 'unsure';

          const parsedType =
            typeof parsed.detectedType === 'string'
              ? parsed.detectedType.toLowerCase().trim()
              : 'general';
          detectedType =
            parsedType === 'clothes' || parsedType === 'bill' ? parsedType : 'general';

          if (mode === 'color' && category !== 'medicine') {
            category = 'other';
            detectedType = 'clothes';
          } else if (mode === 'bill' && category === 'document') {
            detectedType = 'bill';
          }

          resultText = typeof parsed.resultText === 'string' ? parsed.resultText : '';
        } catch {
          category = 'unsure';
          detectedType = 'general';
          resultText = cleanPlainText(rawOutput);
        }
      }

      const formatted = formatCategoryOutput(category, resultText, language, detectedType);

      res.json({
        category,
        detectedType: formatted.detectedType,
        categoryLabel: formatted.categoryLabel,
        text: formatted.displayText,
        spokenText: formatted.spokenText,
        language,
      });
    } catch (err: unknown) {
      const status =
        typeof err === 'object' &&
        err !== null &&
        'status' in err &&
        typeof (err as { status?: unknown }).status === 'number'
          ? (err as { status: number }).status
          : 500;

      console.error('Saathi Sight /api/analyze error:', err);

      if (status === 429) {
        res.status(429).json({
          error:
            language === 'hi'
              ? 'अभी बहुत अधिक अनुरोध आ रहे हैं। कृपया कुछ सेकंड रुककर फिर कोशिश करें।'
              : 'Service is busy right now. Please wait a few seconds and try again.',
        });
        return;
      }

      if (status === 400 || status === 403) {
        res.status(502).json({
          error:
            language === 'hi'
              ? 'सेवा से जुड़ने में समस्या आ रही है। कृपया अपनी API कुंजी जांचें।'
              : 'Unable to reach the analysis service. Please verify the API key configuration.',
        });
        return;
      }

      res.status(502).json({
        error:
          language === 'hi'
            ? 'फोटो जांचते समय तकनीकी समस्या आई। कृपया इंटरनेट जांचकर दोबारा प्रयास करें।'
            : 'Could not analyze the photo right now. Please check your connection and try again.',
      });
    }
  });

  type FindPosition = 'left' | 'centre' | 'right' | 'unknown';
  type FindDistance = 'near' | 'far' | 'unknown';

  const ALLOWED_POSITIONS = new Set<FindPosition>(['left', 'centre', 'right', 'unknown']);
  const ALLOWED_DISTANCES = new Set<FindDistance>(['near', 'far', 'unknown']);

  const FIND_OBJECT_SCHEMA = {
    type: 'object',
    properties: {
      imageClear: {
        type: 'boolean',
        description:
          'Set to true ONLY if the photo is bright, sharp, and clear enough to reliably identify objects. Set to false if very dark, blurry, covered, blank, extreme close-up, or unreadable.',
      },
      environmentNote: {
        type: 'string',
        description:
          'Very brief spoken summary (max 10 to 12 words) of what IS clearly visible in the scene right now, mentioning any immediate obstacle first. If the photo is dark, blank, or blurry, describe that honestly (for example "too dark or blurry to see clearly").',
      },
      matchEvidence: {
        type: 'string',
        description:
          'Short plain note describing the exact requested object visibly seen in the photo (its visible shape/color/part), or "none" if the exact requested object is not clearly visible.',
      },
      landmark: {
        type: 'string',
        description:
          'If visible is true, a very brief 3 to 7 word placement cue (for example "on the wooden table near a cup" or "on the floor by the door"). Empty string if not visible.',
      },
      visible: {
        type: 'boolean',
        description:
          'Set to true ONLY if imageClear is true AND the exact requested object itself is clearly and unmistakably visible (not a similar-looking item, shadow, reflection, or guess). Otherwise set to false.',
      },
      confidence: {
        type: 'string',
        enum: ['high', 'medium', 'low'],
        description:
          'Your confidence that the exact requested object is genuinely visible in the photo. Use "high" only when completely certain.',
      },
      position: {
        type: 'string',
        enum: ['left', 'centre', 'right', 'unknown'],
        description:
          'Horizontal position in the image frame from the camera perspective: left, centre, right, or unknown when not clearly visible.',
      },
      distance: {
        type: 'string',
        enum: ['near', 'far', 'unknown'],
        description:
          'Whether the object looks near (close/foreground/within reach) or far (background/across the room/distant), or unknown when not clearly visible.',
      },
    },
    required: [
      'imageClear',
      'environmentNote',
      'matchEvidence',
      'landmark',
      'visible',
      'confidence',
      'position',
      'distance',
    ],
  };

  function buildFindObjectSystemInstruction(language: AppLanguage): string {
    const langRule =
      language === 'hi'
        ? 'Write environmentNote and landmark in simple, natural spoken Hindi (Devanagari). No markdown, bullets, or emojis.'
        : 'Write environmentNote and landmark in simple, natural spoken Indian English. No markdown, bullets, or emojis.';

    return [
      'You are Saathi Sight, a fast, strict safety-focused object finder for blind and low-vision users in India.',
      langRule,
      'Your top priority is honesty: NEVER guess and NEVER pretend an object is there.',
      'First judge imageClear: if the image is dark, blurry, covered, blank, out of focus, or only shows a vague texture, set imageClear=false, visible=false, and explain briefly in environmentNote.',
      'Briefly summarize the environment in environmentNote (max 10 to 12 words), mentioning any obstacle, step, or edge first so the operator understands what the camera sees right now.',
      'Next look strictly for the EXACT requested object (not a similar object, not a picture of it unless requested, not a partial edge you are guessing about).',
      'If the requested object is absent, mostly hidden, ambiguous, or you have ANY doubt, set visible=false, confidence="low", matchEvidence="none", landmark="", position="unknown", distance="unknown".',
      'Only set visible=true and confidence="high" when you can clearly describe the exact requested object in matchEvidence.',
      'When visible=true, set position to "left" (left third), "centre" (middle third), or "right" (right third), distance to "near" (foreground/within arm reach) or "far" (background/across the room), and add a short landmark cue (3 to 7 words).',
    ].join(' ');
  }

  function formatFindObjectResult(
    language: AppLanguage,
    objectName: string,
    visible: boolean,
    position: FindPosition,
    distance: FindDistance,
    environmentNote: string,
    landmark: string,
    imageClear: boolean
  ): {
    found: boolean;
    position: FindPosition;
    distance: FindDistance;
    environmentNote: string;
    categoryLabel: string;
    text: string;
    spokenText: string;
  } {
    const cleanName = cleanPlainText(objectName).slice(0, 80);
    const cleanEnv = cleanPlainText(environmentNote).replace(/[.।]+$/g, '').slice(0, 120);
    const cleanLandmark = cleanPlainText(landmark).replace(/[.।]+$/g, '').slice(0, 80);

    if (!visible || position === 'unknown' || distance === 'unknown') {
      if (language === 'hi') {
        const base = 'यह दिखाई नहीं दे रहा है, कृपया कैमरा धीरे-धीरे घुमाएं।';
        const envSentence = cleanEnv
          ? imageClear
            ? `सामने दिख रहा है: ${cleanEnv}।`
            : `${cleanEnv}।`
          : !imageClear
            ? 'तस्वीर बहुत अंधेरी या धुंधली लग रही है।'
            : '';
        const text = envSentence ? `${base} ${envSentence}` : base;
        return {
          found: false,
          position: 'unknown',
          distance: 'unknown',
          environmentNote: cleanEnv,
          categoryLabel: `दिखाई नहीं दिया: ${cleanName}`,
          text,
          spokenText: text,
        };
      }

      const base = 'I cannot see it, please move the camera slowly.';
      const envSentence = cleanEnv
        ? imageClear
          ? `In view: ${cleanEnv}.`
          : `${cleanEnv}.`
        : !imageClear
          ? 'The view looks too dark or blurry.'
          : '';
      const text = envSentence ? `${base} ${envSentence}` : base;
      return {
        found: false,
        position: 'unknown',
        distance: 'unknown',
        environmentNote: cleanEnv,
        categoryLabel: `Not found: ${cleanName}`,
        text,
        spokenText: text,
      };
    }

    if (language === 'hi') {
      const posHi =
        position === 'left' ? 'बाएं' : position === 'right' ? 'दाएं' : 'बीच में';
      const distHi = distance === 'near' ? 'पास' : 'दूर';
      const landmarkSentence = cleanLandmark ? ` यह ${cleanLandmark} है।` : '';
      const text = `हाँ, ${cleanName} ${posHi} दिखाई दे रहा है, और यह ${distHi} लग रहा है।${landmarkSentence}`;
      return {
        found: true,
        position,
        distance,
        environmentNote: cleanEnv,
        categoryLabel: `${posHi}, ${distHi}`,
        text,
        spokenText: text,
      };
    }

    const posPhrase =
      position === 'left'
        ? 'on the left'
        : position === 'right'
          ? 'on the right'
          : 'in the centre';
    const posLabel =
      position === 'left' ? 'Left' : position === 'right' ? 'Right' : 'Centre';
    const distLabel = distance === 'near' ? 'near' : 'far';
    const landmarkSentence = cleanLandmark
      ? ` It looks like it is ${cleanLandmark.replace(/^(it is|located|placed)\s+/i, '')}.`
      : '';
    const text = `Yes, I can see ${cleanName} ${posPhrase}, and it looks ${distLabel}.${landmarkSentence}`;
    return {
      found: true,
      position,
      distance,
      environmentNote: cleanEnv,
      categoryLabel: `${posLabel}, ${distLabel}`,
      text,
      spokenText: text,
    };
  }

  app.post('/api/find-object', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error:
          'Object finder is not configured right now. Please check the server API key settings.',
      });
      return;
    }

    const body = req.body ?? {};
    const language = (body.language === 'hi' ? 'hi' : 'en') as AppLanguage;
    const rawObjectName = typeof body.objectName === 'string' ? body.objectName : '';
    const objectName = cleanPlainText(rawObjectName).slice(0, 80);
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType : '';
    const rawImage = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';

    if (!objectName) {
      res.status(400).json({
        error:
          language === 'hi'
            ? 'कृपया पहले वस्तु का नाम बोलें या लिखें।'
            : 'Please say or type the object name first.',
      });
      return;
    }

    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      res.status(400).json({ error: 'Please provide a JPEG, PNG, or WebP image.' });
      return;
    }

    const cleanedBase64 = rawImage.replace(/^data:image\/[a-zA-Z+]+;base64,/, '').trim();
    if (!cleanedBase64 || cleanedBase64.length > MAX_BASE64_LENGTH) {
      res.status(400).json({
        error: 'Image is missing or too large. Please try capturing the photo again.',
      });
      return;
    }

    if (!/^[A-Za-z0-9+/=\s]+$/.test(cleanedBase64)) {
      res.status(400).json({ error: 'Image data is invalid.' });
      return;
    }

    try {
      const ai = getVisionClient(apiKey);
      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        system_instruction: buildFindObjectSystemInstruction(language),
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: cleanedBase64,
          },
          {
            type: 'text',
            text: `Quickly scan the environment and check strictly if the exact object "${objectName}" is clearly and unmistakably visible. Never guess.`,
          },
        ],
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: FIND_OBJECT_SCHEMA,
        },
        store: false,
      });

      const rawOutput = (interaction.output_text ?? '').trim();
      let confirmedVisible = false;
      let imageClear = false;
      let environmentNote = '';
      let landmark = '';
      let position: FindPosition = 'unknown';
      let distance: FindDistance = 'unknown';

      if (rawOutput) {
        try {
          const parsed = JSON.parse(rawOutput) as {
            imageClear?: unknown;
            environmentNote?: unknown;
            matchEvidence?: unknown;
            landmark?: unknown;
            visible?: unknown;
            confidence?: unknown;
            position?: unknown;
            distance?: unknown;
          };
          imageClear = parsed.imageClear === true;
          environmentNote =
            typeof parsed.environmentNote === 'string' ? parsed.environmentNote : '';
          landmark = typeof parsed.landmark === 'string' ? parsed.landmark : '';
          const visibleFlag = parsed.visible === true;
          const confidence =
            typeof parsed.confidence === 'string' ? parsed.confidence.toLowerCase().trim() : '';
          const evidence =
            typeof parsed.matchEvidence === 'string'
              ? parsed.matchEvidence.trim().toLowerCase()
              : '';
          const hasEvidence =
            evidence.length > 0 && evidence !== 'none' && evidence !== 'n/a' && evidence !== 'no';

          const p = typeof parsed.position === 'string' ? parsed.position.toLowerCase().trim() : '';
          const d = typeof parsed.distance === 'string' ? parsed.distance.toLowerCase().trim() : '';
          position = ALLOWED_POSITIONS.has(p as FindPosition) ? (p as FindPosition) : 'unknown';
          distance = ALLOWED_DISTANCES.has(d as FindDistance) ? (d as FindDistance) : 'unknown';

          confirmedVisible =
            imageClear &&
            visibleFlag &&
            confidence === 'high' &&
            hasEvidence &&
            position !== 'unknown' &&
            distance !== 'unknown';
        } catch {
          confirmedVisible = false;
          imageClear = false;
          environmentNote = '';
          landmark = '';
          position = 'unknown';
          distance = 'unknown';
        }
      }

      const formatted = formatFindObjectResult(
        language,
        objectName,
        confirmedVisible,
        position,
        distance,
        environmentNote,
        landmark,
        imageClear
      );

      res.json({
        objectName,
        ...formatted,
        language,
      });
    } catch (err: unknown) {
      const status =
        typeof err === 'object' &&
        err !== null &&
        'status' in err &&
        typeof (err as { status?: unknown }).status === 'number'
          ? (err as { status: number }).status
          : 500;

      console.error('Saathi Sight /api/find-object error:', err);

      if (status === 429) {
        res.status(429).json({
          error:
            language === 'hi'
              ? 'अभी बहुत अधिक अनुरोध आ रहे हैं। कृपया कुछ सेकंड रुककर फिर कोशिश करें।'
              : 'Service is busy right now. Please wait a few seconds and try again.',
        });
        return;
      }

      if (status === 400 || status === 403) {
        res.status(502).json({
          error:
            language === 'hi'
              ? 'सेवा से जुड़ने में समस्या आ रही है। कृपया अपनी API कुंजी जांचें।'
              : 'Unable to reach the object finder service. Please verify the API key configuration.',
        });
        return;
      }

      res.status(502).json({
        error:
          language === 'hi'
            ? 'वस्तु खोजते समय तकनीकी समस्या आई। कृपया इंटरनेट जांचकर दोबारा प्रयास करें।'
            : 'Could not check the photo right now. Please check your connection and try again.',
      });
    }
  });

  app.post('/api/ask-photo', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error:
          'Photo Q&A is not configured right now. Please check the server API key settings.',
      });
      return;
    }

    const body = req.body ?? {};
    const language = (body.language === 'hi' ? 'hi' : 'en') as AppLanguage;
    const rawQuestion = typeof body.question === 'string' ? body.question : '';
    const question = cleanPlainText(rawQuestion).slice(0, 240);
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType : '';
    const rawImage = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';

    if (!question) {
      res.status(400).json({
        error:
          language === 'hi'
            ? 'कृपया अपना सवाल बोलें या लिखें।'
            : 'Please say or type your question first.',
      });
      return;
    }

    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      res.status(400).json({ error: 'Please provide a JPEG, PNG, or WebP image.' });
      return;
    }

    const cleanedBase64 = rawImage.replace(/^data:image\/[a-zA-Z+]+;base64,/, '').trim();
    if (!cleanedBase64 || cleanedBase64.length > MAX_BASE64_LENGTH) {
      res.status(400).json({
        error: 'Image is missing or too large. Please scan a photo first.',
      });
      return;
    }

    if (!/^[A-Za-z0-9+/=\s]+$/.test(cleanedBase64)) {
      res.status(400).json({ error: 'Image data is invalid.' });
      return;
    }

    try {
      const ai = getVisionClient(apiKey);
      const langRule =
        language === 'hi'
          ? 'Answer in simple, natural everyday Hindi (Devanagari script) suitable for spoken audio. Keep it concise (1 to 3 short sentences). No markdown, asterisks, bullets, or emojis.'
          : 'Answer in simple, natural Indian English suitable for spoken audio. Keep it concise (1 to 3 short sentences). No markdown, asterisks, bullets, or emojis.';

      const systemInstruction = [
        'You are Saathi Sight, a safety-focused camera companion for blind and low-vision users in India.',
        langRule,
        'Answer the user question ONLY from what is clearly visible in this exact photo.',
        'If the requested detail, text, number, date, object, or colour is NOT clearly visible, blocked, blurry, cut off, or outside the frame, say plainly that it is not clearly visible in this photo. NEVER guess or invent facts.',
        'If the user asks about a bill, state shop name, total amount, and due date first, and never guess unclear numbers.',
        'If the user asks about colours or clothing, ALWAYS name the visible colour(s) and pattern FIRST even in dim indoor light (only say it cannot be told if the image is pitch black or blank), and remind them that lighting can change how colours look.',
        'If the user asks for medicine dosage or medical advice, politely decline and ask them to confirm with a pharmacist or family member.',
      ].join(' ');

      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        system_instruction: systemInstruction,
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: cleanedBase64,
          },
          {
            type: 'text',
            text: `Question about this photo: ${question}`,
          },
        ],
        generation_config: {
          thinking_level: 'minimal',
        },
        store: false,
      });

      const fallbackNotVisible =
        language === 'hi'
          ? 'यह इस फोटो में साफ़ नहीं दिख रहा है।'
          : 'That is not clearly visible in this photo.';
      const rawAnswer = cleanPlainText(interaction.output_text ?? '');
      let answer = rawAnswer || fallbackNotVisible;

      // Guarantee the lighting disclaimer when user asks about colour
      if (/colou?r|रंग/i.test(question)) {
        if (language === 'hi' && !(/रोशनी/.test(answer) && /अलग/.test(answer))) {
          answer = `${answer} रोशनी के कारण रंग अलग दिख सकते हैं।`;
        } else if (language === 'en' && !(/lighting/i.test(answer) && /colou?rs?/i.test(answer))) {
          answer = `${answer} Lighting can change how colours look.`;
        }
      }

      res.json({
        question,
        answer,
        spokenText: answer,
        language,
      });
    } catch (err: unknown) {
      const status =
        typeof err === 'object' &&
        err !== null &&
        'status' in err &&
        typeof (err as { status?: unknown }).status === 'number'
          ? (err as { status: number }).status
          : 500;

      console.error('Saathi Sight /api/ask-photo error:', err);

      if (status === 429) {
        res.status(429).json({
          error:
            language === 'hi'
              ? 'अभी बहुत अधिक अनुरोध आ रहे हैं। कृपया कुछ सेकंड रुककर फिर कोशिश करें।'
              : 'Service is busy right now. Please wait a few seconds and try again.',
        });
        return;
      }

      res.status(502).json({
        error:
          language === 'hi'
            ? 'इस सवाल का जवाब देते समय समस्या आई। कृपया फिर कोशिश करें।'
            : 'Could not answer your question right now. Please try again.',
      });
    }
  });

  const ALLOWED_DOC_MIME_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png']);
  const MAX_DOC_BYTES = 6 * 1024 * 1024; // 6 MB decoded
  const MAX_DOC_BASE64_LENGTH = Math.ceil((MAX_DOC_BYTES * 4) / 3) + 1024;

  function splitReadableLines(raw: string): string[] {
    const cleaned = raw
      .replace(/\*\*/g, '')
      .replace(/\*/g, '')
      .replace(/^#+\s*/gm, '')
      .replace(/^[-•]\s+/gm, '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n');

    const rawLines = cleaned
      .split('\n')
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .filter(Boolean);

    // Keep lines concise enough for comfortable line-by-line listening
    const finalLines: string[] = [];
    for (const line of rawLines) {
      if (line.length <= 220) {
        finalLines.push(line);
      } else {
        const sentences = line.match(/[^.!?।]+[.!?।]*/g) ?? [line];
        let buffer = '';
        for (const seg of sentences) {
          const s = seg.trim();
          if (!s) continue;
          if (!buffer) {
            buffer = s;
          } else if (buffer.length + 1 + s.length <= 220) {
            buffer = `${buffer} ${s}`;
          } else {
            finalLines.push(buffer);
            buffer = s;
          }
        }
        if (buffer) finalLines.push(buffer);
      }
    }
    return finalLines;
  }

  function validateDocumentPayload(
    body: Record<string, unknown>,
    language: AppLanguage
  ):
    | { ok: true; mimeType: 'application/pdf' | 'image/jpeg' | 'image/png'; base64: string }
    | { ok: false; status: number; error: string } {
    const rawMime = typeof body.mimeType === 'string' ? body.mimeType.toLowerCase().trim() : '';
    const mimeType = (rawMime === 'image/jpg' ? 'image/jpeg' : rawMime) as
      | 'application/pdf'
      | 'image/jpeg'
      | 'image/png';

    if (!ALLOWED_DOC_MIME_TYPES.has(mimeType)) {
      return {
        ok: false,
        status: 400,
        error:
          language === 'hi'
            ? 'कृपया केवल PDF, JPG या PNG फ़ाइल चुनें।'
            : 'Please choose a PDF, JPG, or PNG file.',
      };
    }

    const rawFile = typeof body.fileBase64 === 'string' ? body.fileBase64 : '';
    const cleanedBase64 = rawFile.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '').trim();

    if (!cleanedBase64) {
      return {
        ok: false,
        status: 400,
        error:
          language === 'hi'
            ? 'फ़ाइल का डेटा खाली है। कृपया दोबारा चुनें।'
            : 'File data is missing. Please choose the file again.',
      };
    }

    if (cleanedBase64.length > MAX_DOC_BASE64_LENGTH) {
      return {
        ok: false,
        status: 413,
        error:
          language === 'hi'
            ? 'यह फ़ाइल 6 MB से बड़ी है। कृपया छोटी PDF या साफ़ फोटो चुनें।'
            : 'This file is larger than 6 MB. Please choose a smaller PDF or image file.',
      };
    }

    if (!/^[A-Za-z0-9+/=]+$/.test(cleanedBase64)) {
      return {
        ok: false,
        status: 400,
        error:
          language === 'hi'
            ? 'फ़ाइल का डेटा सही नहीं है। कृपया दूसरी फ़ाइल चुनें।'
            : 'File data is invalid. Please choose another file.',
      };
    }

    return { ok: true, mimeType, base64: cleanedBase64 };
  }

  app.post('/api/document-read', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error:
          'Document reader is not configured right now. Please check the server API key settings.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const language = (body.language === 'hi' ? 'hi' : 'en') as AppLanguage;
    const validated = validateDocumentPayload(body, language);
    if (!validated.ok) {
      res.status(validated.status).json({ error: validated.error });
      return;
    }

    try {
      const ai = getVisionClient(apiKey);
      const langRule =
        language === 'hi'
          ? 'Present the extracted document text clearly in simple Hindi (Devanagari script) suitable for reading aloud in India, while keeping printed proper names, dates, numbers, amounts, and medicine spellings exact and unchanged. Do NOT use markdown, asterisks, bullets, or emojis.'
          : 'Present the extracted document text clearly in natural English suitable for reading aloud, keeping all printed names, dates, numbers, amounts, and medicine spellings exact and unchanged. Do NOT use markdown, asterisks, bullets, or emojis.';

      const systemInstruction = [
        'You are Saathi Sight, an accessible document reader for blind and low-vision users in India.',
        langRule,
        'Extract all readable text from this document in correct natural reading order (top to bottom, column by column, heading before body).',
        'Put each heading or short sentence on its own line separated by a single newline character.',
        'If any word, line, column, name, date, amount, or medicine detail is blurry, faded, cut off, handwritten/unreadable, or missing, write clearly on that line that it is not clearly visible (for example, "Unclear: total amount is not clearly visible.").',
        'NEVER guess or invent any name, date, number, amount, or medicine detail.',
        'Do not add dosage advice or medical recommendations.',
      ].join(' ');

      const contentBlock =
        validated.mimeType === 'application/pdf'
          ? { type: 'document' as const, mime_type: validated.mimeType, data: validated.base64 }
          : { type: 'image' as const, mime_type: validated.mimeType, data: validated.base64 };

      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        system_instruction: systemInstruction,
        input: [
          contentBlock,
          {
            type: 'text',
            text:
              language === 'hi'
                ? 'इस दस्तावेज़ से पूरा टेक्स्ट सही पढ़ने के क्रम में निकालें। हर छोटी पंक्ति अलग लाइन पर रखें। कुछ भी अस्पष्ट हो तो साफ़ बताएं, अंदाज़ा न लगाएं।'
                : 'Extract the text from this document in correct reading order, putting each heading or short sentence on its own line. Mark anything unclear plainly and never guess.',
          },
        ],
        generation_config: {
          thinking_level: 'minimal',
        },
        store: false,
      });

      const rawText = (interaction.output_text ?? '').trim();
      const lines = splitReadableLines(rawText);

      if (lines.length === 0) {
        const emptyMsg =
          language === 'hi'
            ? 'इस दस्तावेज़ में साफ़ पढ़ने योग्य टेक्स्ट नहीं मिला। कृपया साफ़ PDF या रोशनी में ली गई फोटो चुनें।'
            : 'No clearly readable text was found in this document. Please try a clearer PDF or image.';
        res.json({ lines: [emptyMsg], fullText: emptyMsg, language });
        return;
      }

      res.json({
        lines,
        fullText: lines.join('\n'),
        language,
      });
    } catch (err: unknown) {
      const status =
        typeof err === 'object' &&
        err !== null &&
        'status' in err &&
        typeof (err as { status?: unknown }).status === 'number'
          ? (err as { status: number }).status
          : 500;

      console.error('Saathi Sight /api/document-read error:', err);

      if (status === 429) {
        res.status(429).json({
          error:
            language === 'hi'
              ? 'अभी बहुत अधिक अनुरोध आ रहे हैं। कृपया कुछ सेकंड रुककर फिर कोशिश करें।'
              : 'Service is busy right now. Please wait a few seconds and try again.',
        });
        return;
      }

      res.status(502).json({
        error:
          language === 'hi'
            ? 'दस्तावेज़ पढ़ते समय समस्या आई। कृपया इंटरनेट जांचकर दोबारा कोशिश करें।'
            : 'Could not read this document right now. Please check your connection and try again.',
      });
    }
  });

  app.post('/api/document-action', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error:
          'Document assistant is not configured right now. Please check the server API key settings.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const language = (body.language === 'hi' ? 'hi' : 'en') as AppLanguage;
    const action = body.action === 'summarise' ? 'summarise' : body.action === 'ask' ? 'ask' : '';
    const rawQuestion = typeof body.question === 'string' ? body.question : '';
    const question = cleanPlainText(rawQuestion).slice(0, 260);

    if (!action) {
      res.status(400).json({ error: 'Invalid document action.' });
      return;
    }

    if (action === 'ask' && !question) {
      res.status(400).json({
        error:
          language === 'hi'
            ? 'कृपया अपना सवाल बोलें या लिखें।'
            : 'Please say or type your question first.',
      });
      return;
    }

    const validated = validateDocumentPayload(body, language);
    if (!validated.ok) {
      res.status(validated.status).json({ error: validated.error });
      return;
    }

    try {
      const ai = getVisionClient(apiKey);
      const langRule =
        language === 'hi'
          ? 'Reply in simple, natural everyday Hindi (Devanagari script) suitable for spoken audio in India. Keep exact printed names, dates, amounts, and medicine spellings unchanged. No markdown, asterisks, bullets, or emojis.'
          : 'Reply in simple, natural Indian English suitable for spoken audio. Keep exact printed names, dates, amounts, and medicine spellings unchanged. No markdown, asterisks, bullets, or emojis.';

      const systemInstruction = [
        'You are Saathi Sight, a strict, safety-focused document reader for blind and low-vision users in India.',
        langRule,
        'Use ONLY information clearly visible in this uploaded document. Never use outside knowledge.',
        'If ANY requested part, name, date, amount, or medicine detail is unclear, blurry, cut off, or missing from the document, say so plainly. NEVER guess or invent anything.',
        action === 'summarise'
          ? 'Give a brief, clear summary (2 to 5 short sentences) covering what kind of document this is and its key clearly visible points (names, totals, dates, or action items). Mention explicitly if anything important is unclear or missing.'
          : 'Answer the user question concisely (1 to 3 short sentences) strictly from the document. If the answer is not in the document or is unclear, say plainly that it is not clearly visible in this document.',
        'If the document mentions medicines, never give dosage advice beyond what is printed and remind the user to confirm with a doctor or pharmacist.',
      ].join(' ');

      const contentBlock =
        validated.mimeType === 'application/pdf'
          ? { type: 'document' as const, mime_type: validated.mimeType, data: validated.base64 }
          : { type: 'image' as const, mime_type: validated.mimeType, data: validated.base64 };

      const userPrompt =
        action === 'summarise'
          ? language === 'hi'
            ? 'इस दस्तावेज़ का छोटा और सटीक सारांश बताएं। कुछ अस्पष्ट या गायब हो तो साफ़ कहें।'
            : 'Summarise this document briefly and accurately. State plainly if anything is unclear or missing.'
          : `Question about this document: ${question}`;

      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        system_instruction: systemInstruction,
        input: [
          contentBlock,
          {
            type: 'text',
            text: userPrompt,
          },
        ],
        generation_config: {
          thinking_level: 'minimal',
        },
        store: false,
      });

      const fallback =
        language === 'hi'
          ? 'यह जानकारी इस दस्तावेज़ में साफ़ नहीं दिख रही है।'
          : 'That information is not clearly visible in this document.';
      const answer = cleanPlainText(interaction.output_text ?? '') || fallback;

      res.json({
        answer,
        spokenText: answer,
        language,
      });
    } catch (err: unknown) {
      const status =
        typeof err === 'object' &&
        err !== null &&
        'status' in err &&
        typeof (err as { status?: unknown }).status === 'number'
          ? (err as { status: number }).status
          : 500;

      console.error('Saathi Sight /api/document-action error:', err);

      if (status === 429) {
        res.status(429).json({
          error:
            language === 'hi'
              ? 'अभी बहुत अधिक अनुरोध आ रहे हैं। कृपया कुछ सेकंड रुककर फिर कोशिश करें।'
              : 'Service is busy right now. Please wait a few seconds and try again.',
        });
        return;
      }

      res.status(502).json({
        error:
          language === 'hi'
            ? 'दस्तावेज़ जांचते समय समस्या आई। कृपया फिर कोशिश करें।'
            : 'Could not process this document right now. Please try again.',
      });
    }
  });

  const ALLOWED_AUDIO_MIME_TYPES = new Set([
    'audio/webm',
    'audio/ogg',
    'audio/mp4',
    'audio/m4a',
    'audio/wav',
    'audio/x-wav',
    'audio/mpeg',
    'audio/mp3',
  ]);
  const MAX_AUDIO_BASE64_LENGTH = 5 * 1024 * 1024;

  app.post('/api/transcribe', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'Voice transcription is not configured right now.',
      });
      return;
    }

    const body = req.body ?? {};
    const language = (body.language === 'hi' ? 'hi' : 'en') as AppLanguage;
    const rawMime = typeof body.mimeType === 'string' ? body.mimeType : '';
    const baseMime = rawMime.split(';')[0].trim().toLowerCase();
    const rawAudio = typeof body.audioBase64 === 'string' ? body.audioBase64 : '';

    if (!ALLOWED_AUDIO_MIME_TYPES.has(baseMime)) {
      res.status(400).json({
        error:
          language === 'hi'
            ? 'ऑडियो फ़ॉर्मेट समर्थित नहीं है। कृपया नाम लिखें।'
            : 'Unsupported audio format. Please type the object name instead.',
      });
      return;
    }

    const cleanedBase64 = rawAudio.replace(/^data:audio\/[^;]+(?:;[^,]+)?;base64,/, '').trim();
    if (!cleanedBase64 || cleanedBase64.length > MAX_AUDIO_BASE64_LENGTH) {
      res.status(400).json({
        error:
          language === 'hi'
            ? 'ऑडियो रिकॉर्डिंग खाली या बहुत बड़ी थी। कृपया फिर बोलें।'
            : 'Audio recording was empty or too long. Please try speaking again.',
      });
      return;
    }

    if (!/^[A-Za-z0-9+/=\s]+$/.test(cleanedBase64)) {
      res.status(400).json({ error: 'Audio data is invalid.' });
      return;
    }

    // Normalize common browser aliases for Gemini API
    const normalizedMime = baseMime === 'audio/m4a' ? 'audio/mp4' : baseMime === 'audio/x-wav' ? 'audio/wav' : baseMime;

    try {
      const audioAi = getAudioClient(apiKey);
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: cleanedBase64,
            mime_type: normalizedMime,
          },
          {
            type: 'text',
            text:
              language === 'hi'
                ? 'इस ऑडियो में बोला गया केवल वस्तु का नाम लिखें (हिंदी या सरल अंग्रेज़ी में), कोई अतिरिक्त वाक्य या विराम चिह्न नहीं। यदि कुछ स्पष्ट नहीं सुनाई दे तो खाली छोड़ें।'
                : 'Transcribe ONLY the spoken object name from this audio (short phrase, no extra commentary or trailing punctuation). If nothing clear was spoken, return empty.',
          },
        ],
        store: false,
      });

      const rawText = (interaction.output_text ?? '')
        .replace(/["'“”‘’]/g, '')
        .replace(/[.!?।,]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 80);

      res.json({ text: rawText, language });
    } catch (err: unknown) {
      const status =
        typeof err === 'object' &&
        err !== null &&
        'status' in err &&
        typeof (err as { status?: unknown }).status === 'number'
          ? (err as { status: number }).status
          : 500;

      console.error('Saathi Sight /api/transcribe error:', err);

      if (status === 429) {
        res.status(429).json({
          error:
            language === 'hi'
              ? 'अभी आवाज़ सेवा व्यस्त है। कृपया नीचे नाम लिखें।'
              : 'Voice service is busy right now. Please type the object name below.',
        });
        return;
      }

      res.status(502).json({
        error:
          language === 'hi'
            ? 'आवाज़ समझने में समस्या आई। कृपया फिर बोलें या नाम लिखें।'
            : 'Could not transcribe your voice. Please try speaking again or type the name.',
      });
    }
  });

  // Cache short TTS clips (e.g., "Searching", "Connected", "Call ended") and
  // gracefully cool down when Free Tier daily quota (429) is exhausted.
  const ttsCache = new Map<string, { audioBase64: string; mimeType: string }>();
  const TTS_CACHE_MAX = 60;
  let ttsCooldownUntil = 0;

  function parseRetryDelayMs(message: string): number {
    const match = message.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/i);
    if (!match) return 15 * 60 * 1000;
    const hours = Number(match[1] || 0);
    const mins = Number(match[2] || 0);
    const secs = Number(match[3] || 0);
    const total = (hours * 3600 + mins * 60 + secs) * 1000;
    // Cap cooldown at 15 minutes so upgrading the API key recovers quickly
    return Math.min(15 * 60 * 1000, Math.max(60 * 1000, total || 60 * 1000));
  }

  app.post('/api/speak', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.json({ fallback: 'browser', reason: 'unconfigured' });
      return;
    }

    const body = req.body ?? {};
    const rawText = typeof body.text === 'string' ? body.text.trim() : '';
    const language = (body.language === 'hi' ? 'hi' : 'en') as AppLanguage;

    if (!rawText) {
      res.status(400).json({ error: 'Text is required for speech.' });
      return;
    }

    const safeText = rawText.slice(0, 1500);
    const cacheKey = `${language}:${safeText}`;
    const cached = ttsCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    if (Date.now() < ttsCooldownUntil) {
      res.json({ fallback: 'browser', reason: 'rate_limited' });
      return;
    }

    try {
      const audioAi = getAudioClient(apiKey);
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: safeText,
            annotations: [
              {
                type: 'speech_metadata',
                style:
                  language === 'hi'
                    ? 'Calm, warm, clear Hindi accessibility assistant in India speaking at a natural pace'
                    : 'Calm, warm, clear Indian English accessibility assistant speaking at a natural pace',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: language === 'hi' ? 'hi-IN' : 'en-IN',
              voice: 'Kore',
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.json({ fallback: 'browser', reason: 'empty_audio' });
        return;
      }

      const payload = {
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
      };

      if (ttsCache.size >= TTS_CACHE_MAX) {
        const firstKey = ttsCache.keys().next().value;
        if (firstKey) ttsCache.delete(firstKey);
      }
      ttsCache.set(cacheKey, payload);

      res.json(payload);
    } catch (err: unknown) {
      const status =
        typeof err === 'object' &&
        err !== null &&
        'status' in err &&
        typeof (err as { status?: unknown }).status === 'number'
          ? (err as { status: number }).status
          : 500;
      const errMsg = err instanceof Error ? err.message : String(err);

      if (status === 429 || /rate limit|too_many_requests|resource_exhausted/i.test(errMsg)) {
        ttsCooldownUntil = Date.now() + parseRetryDelayMs(errMsg);
        console.warn('Saathi Sight /api/speak rate limit reached; switching clients to browser voice.');
        res.json({ fallback: 'browser', reason: 'rate_limited' });
        return;
      }

      console.warn('Saathi Sight /api/speak unavailable; falling back to browser voice:', errMsg);
      res.json({ fallback: 'browser', reason: 'upstream_error' });
    }
  });

  // Return clean JSON 404 for unknown API endpoints instead of falling through to SPA HTML
  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Catch malformed JSON, oversized payloads, and unexpected Express errors cleanly
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const errObj = typeof err === 'object' && err !== null ? (err as { type?: unknown; status?: unknown; statusCode?: unknown }) : {};
    const status =
      typeof errObj.status === 'number'
        ? errObj.status
        : typeof errObj.statusCode === 'number'
          ? errObj.statusCode
          : 500;
    if (errObj.type === 'entity.too.large' || status === 413) {
      res.status(413).json({
        error: 'The uploaded file or photo is too large. Please choose a smaller file.',
      });
      return;
    }
    if (status === 400 && errObj.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid request format.' });
      return;
    }
    console.error('Saathi Sight server middleware error:', err);
    res.status(status >= 400 && status < 600 ? status : 500).json({
      error: 'Something went wrong on the server. Please try again.',
    });
  });

  const distDir = path.resolve(__dirname, 'dist');
  const distIndex = path.join(distDir, 'index.html');
  const hasDistBuild = fs.existsSync(distIndex);
  const serveStatic = isProd || (process.env.NODE_ENV !== 'development' && hasDistBuild);

  if (!serveStatic) {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(disableHmr ? { hmr: false, ws: false } : {}),
      },
      appType: 'spa',
      plugins: disableHmr
        ? [
            {
              name: 'disable-hmr-client-connect',
              enforce: 'post',
              transform(code, id) {
                if (id.replace(/\\/g, '/').includes('/vite/dist/client/client.mjs')) {
                  return code.replace(
                    'transport.connect(createHMRHandler(handleMessage));',
                    '/* HMR disabled: skip failing WebSocket connection */'
                  );
                }
              },
            },
          ]
        : [],
    });
    app.use(vite.middlewares);
  } else {
    if (hasDistBuild) {
      app.use(express.static(distDir, { maxAge: '1h', index: 'index.html' }));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(distIndex, (sendErr) => {
          if (sendErr && !res.headersSent) {
            console.error('Saathi Sight failed to serve index.html:', sendErr);
            res.status(503).send('Service temporarily unavailable. Please refresh in a moment.');
          }
        });
      });
    } else {
      console.error('Saathi Sight production build missing at:', distIndex);
      app.get('*', (_req: Request, res: Response) => {
        res.status(503).send('App build is not ready yet. Please try again in a moment.');
      });
    }
  }

  const server = app.listen(port, '0.0.0.0', () => {
    console.log(
      `Saathi Sight server running on http://0.0.0.0:${port} (mode=${serveStatic ? 'static' : 'dev'})`
    );
  });

  // Prevent 502 Bad Gateway race conditions behind Cloud Run / reverse-proxy load balancers
  // whose idle keep-alive timeout (~60s) exceeds Node.js default (5s).
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
}

process.on('unhandledRejection', (reason) => {
  console.error('Saathi Sight unhandled promise rejection:', reason);
});

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
