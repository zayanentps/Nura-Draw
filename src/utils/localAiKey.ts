import { GoogleGenAI } from '@google/genai';

const USER_GEMINI_API_KEY_STORAGE = 'nuradraw_user_gemini_api_key';
export const AI_KEY_UPDATED_EVENT = 'nuradraw:ai-key-updated';

const STYLE_HINTS: Record<string, string> = {
  flat_vector: 'clean flat vector shapes, crisp geometric fills, no raster filters',
  minimalist_logo: 'minimalist modern logo mark, bold simple geometry, balanced negative space',
  badge_emblem: 'vector badge/emblem with framed border, layered accents, and clean shapes',
  line_art: 'clean monochrome vector line art with consistent stroke widths and no heavy fills',
  isometric: 'isometric 30-degree vector illustration using crisp faceted polygons and shading',
};

const SVG_SYSTEM_INSTRUCTION =
  'Output ONLY raw valid SVG markup starting with <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240"> and ending with </svg>. Use clean vector primitives (<path>, <rect>, <circle>, <ellipse>, <polygon>, <polyline>, <g>) with explicit hex fill/stroke colors. Never include <script>, <image>, <foreignObject>, external URLs, or markdown fences.';

function notifyKeyChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AI_KEY_UPDATED_EVENT));
  }
}

export function getSavedUserApiKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.localStorage.getItem(USER_GEMINI_API_KEY_STORAGE) || '').trim();
  } catch {
    return '';
  }
}

export function hasSavedUserApiKey(): boolean {
  return getSavedUserApiKey().length > 0;
}

export function saveUserApiKey(rawKey: string): string {
  const cleaned = rawKey.trim();
  if (typeof window !== 'undefined') {
    if (cleaned) {
      window.localStorage.setItem(USER_GEMINI_API_KEY_STORAGE, cleaned);
    } else {
      window.localStorage.removeItem(USER_GEMINI_API_KEY_STORAGE);
    }
    notifyKeyChanged();
  }
  return cleaned;
}

export function clearUserApiKey(): void {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(USER_GEMINI_API_KEY_STORAGE);
    notifyKeyChanged();
  }
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 10) {
    return `${trimmed.slice(0, 2)}${'•'.repeat(Math.max(4, trimmed.length - 2))}`;
  }
  return `${trimmed.slice(0, 6)}${'•'.repeat(10)}${trimmed.slice(-4)}`;
}

export function extractAndSanitizeSvg(rawText: string): string | null {
  if (!rawText || typeof rawText !== 'string') return null;
  const fenced = rawText.replace(/```(?:svg|xml)?\s*/gi, '').replace(/```/g, '').trim();
  const match = fenced.match(/<svg[\s\S]*<\/svg>/i);
  if (!match) return null;
  let svg = match[0];
  svg = svg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<image\b[^>]*?(?:\/>|>[\s\S]*?<\/image>)/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(?:xlink:)?href\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:javascript|vbscript|data):/gi, '');
  if (!svg.toLowerCase().includes('<svg')) return null;
  return svg;
}

export async function generateVectorDirectFromClient(
  prompt: string,
  style: string,
  apiKey: string
): Promise<string> {
  const cleanPrompt = prompt.trim();
  const cleanKey = apiKey.trim();

  if (!cleanKey) {
    throw new Error('No API key found. Please save your API key in Settings.');
  }
  if (!cleanPrompt || cleanPrompt.length > 500) {
    throw new Error('Please provide a prompt between 1 and 500 characters.');
  }

  const styleHint = STYLE_HINTS[style] || STYLE_HINTS.flat_vector;

  try {
    // Runs directly in the user's browser; the user's key is never sent to any /api/* server route.
    const ai = new GoogleGenAI({ apiKey: cleanKey });
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: `Generate a clean, editable standalone SVG vector illustration for: "${cleanPrompt}". Style: ${styleHint}.`,
      system_instruction: SVG_SYSTEM_INSTRUCTION,
      store: false,
    });

    const rawText = interaction.output_text || '';
    const svg = extractAndSanitizeSvg(rawText);
    if (!svg) {
      throw new Error('The AI model did not return valid SVG vector markup. Please try refining your prompt.');
    }
    return svg;
  } catch (err: any) {
    const status = Number(err?.status || err?.code || 0);
    const rawMsg = String(err?.message || '');
    const lowerMsg = rawMsg.toLowerCase();

    if (
      status === 401 ||
      status === 403 ||
      lowerMsg.includes('api key not valid') ||
      lowerMsg.includes('api_key_invalid') ||
      lowerMsg.includes('permission denied') ||
      lowerMsg.includes('unauthorized')
    ) {
      throw new Error('Your saved API key was rejected by Gemini. Please check or edit it in Settings > AI & API Key.');
    }
    if (status === 429 || lowerMsg.includes('quota') || lowerMsg.includes('rate limit')) {
      throw new Error('Gemini API quota exceeded for your key. Please check your plan or try again shortly.');
    }
    if (rawMsg && !rawMsg.includes(cleanKey)) {
      throw new Error(rawMsg);
    }
    throw new Error('Failed to generate vector artwork using your saved API key.');
  }
}
