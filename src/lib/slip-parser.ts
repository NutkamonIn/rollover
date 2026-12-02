import { GoogleGenAI, Type } from '@google/genai';
import { getBangkokToday } from './format.ts';
import { normalizeSlipTime, resolveSlipDate } from './slip-classifier.ts';
import type { Category, ParsedSlipData } from './types.ts';

export type AiProvider = 'groq' | 'openrouter' | 'openai_compatible' | 'gemini';

export interface ResolvedAiConfig {
  provider: AiProvider;
  apiKey: string;
  model: string;
  baseUrl: string;
  configured: boolean;
}

const DEFAULT_MODELS: Record<AiProvider, string> = {
  groq: 'qwen/qwen3.8-27b',
  openrouter: 'openrouter/free',
  openai_compatible: 'gpt-4o-mini',
  gemini: 'gemini-2.5-flash',
};

const DEFAULT_BASE_URLS: Record<Exclude<AiProvider, 'gemini'>, string> = {
  groq: 'https://api.groq.com/openai/v1',
  openrouter: 'https://openrouter.ai/api/v1',
  openai_compatible: 'https://api.openai.com/v1',
};

export function resolveAiConfig(
  env: Record<string, string | undefined> = process.env
): ResolvedAiConfig {
  const explicitRaw = (env.AI_PROVIDER ?? '').trim().toLowerCase();
  const groqKey = (env.GROQ_API_KEY ?? '').trim();
  const openRouterKey = (env.OPENROUTER_API_KEY ?? '').trim();
  const genericKey = (env.AI_API_KEY ?? '').trim();
  const geminiKey = (env.GEMINI_API_KEY ?? '').trim();
  const customBaseUrl = (env.AI_BASE_URL ?? '').trim();

  let provider: AiProvider = 'groq';
  if (
    explicitRaw === 'groq' ||
    explicitRaw === 'openrouter' ||
    explicitRaw === 'openai_compatible' ||
    explicitRaw === 'gemini'
  ) {
    provider = explicitRaw;
  } else if (groqKey) {
    provider = 'groq';
  } else if (openRouterKey) {
    provider = 'openrouter';
  } else if (genericKey && customBaseUrl) {
    provider = 'openai_compatible';
  } else if (genericKey) {
    provider = 'groq';
  } else if (geminiKey) {
    provider = 'gemini';
  }

  let apiKey = '';
  if (provider === 'groq') {
    apiKey = genericKey || groqKey;
  } else if (provider === 'openrouter') {
    apiKey = genericKey || openRouterKey;
  } else if (provider === 'gemini') {
    apiKey = genericKey || geminiKey;
  } else {
    apiKey = genericKey || groqKey || openRouterKey;
  }

  const explicitModel = (env.AI_MODEL ?? '').trim();
  const legacyGeminiModel = (env.GEMINI_MODEL ?? '').trim();
  const model =
    explicitModel ||
    (provider === 'gemini' && legacyGeminiModel) ||
    DEFAULT_MODELS[provider];

  const baseUrl =
    provider === 'gemini'
      ? ''
      : customBaseUrl || DEFAULT_BASE_URLS[provider];

  return {
    provider,
    apiKey,
    model,
    baseUrl,
    configured: apiKey.length > 0,
  };
}

export function getAiProviderStatus() {
  const cfg = resolveAiConfig();
  return {
    configured: cfg.configured,
    provider: cfg.provider,
    model: cfg.model,
  };
}

export function extractJsonObject(raw: string): Record<string, unknown> {
  let text = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  if (!text) {
    throw new Error('AI ไม่ได้ส่งข้อความกลับมา');
  }

  // Strip ```json ... ``` or ``` ... ``` fences
  const fenceMatch = /```(?:json)?\s*([\s\S]*?)\s*```/i.exec(text);
  if (fenceMatch) {
    text = fenceMatch[1].trim();
  }

  try {
    const direct = JSON.parse(text);
    if (direct && typeof direct === 'object' && !Array.isArray(direct)) {
      return direct as Record<string, unknown>;
    }
  } catch {
    // Fall through to brace extraction
  }

  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    const sliced = text.slice(firstBrace, lastBrace + 1);
    const parsed = JSON.parse(sliced);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  }

  throw new Error('ไม่สามารถแปลงคำตอบของ AI เป็น JSON ได้');
}

function buildSlipPrompt(categories: Category[]): string {
  const categoryListText = categories
    .map((c) => `- ${c.name} (${c.type === 'income' ? 'รายรับ' : 'รายจ่าย'})`)
    .join('\n');

  return `คุณคือระบบอ่านสลิปโอนเงินของธนาคารและแอปการเงินในประเทศไทย (เช่น K PLUS, SCB EASY, Krungthai NEXT, Bangkok Bank, Krungsri, ttb, MyMo/GSB, PromptPay, TrueMoney Wallet)
วิเคราะห์รูปภาพที่แนบมา แล้วตอบกลับเป็น JSON Object เพียงอย่างเดียวเท่านั้น (ห้ามมีคำอธิบายเพิ่ม):
{
  "isSlip": boolean,
  "amount": number,
  "rawDateText": string,
  "date": "YYYY-MM-DD",
  "time": "HH:MM",
  "senderName": string,
  "senderAccount": string,
  "senderBank": string,
  "receiverName": string,
  "receiverAccount": string,
  "receiverBank": string,
  "referenceId": string,
  "memo": string,
  "suggestedCategoryName": string
}

กติกา:
- ถ้าภาพนี้ไม่ใช่สลิปโอนเงิน/ชำระเงิน ให้ตั้ง "isSlip": false
- "amount" เป็นตัวเลขทศนิยม (เช่น 145.50)
- "rawDateText" คัดลอกข้อความวันที่และเวลาที่พิมพ์บนสลิปมาตรงๆ ตามตัวอักษร (เช่น "01 ธ.ค. 2569 - 23:00")
- "date" ให้อ่านวันที่-เดือน-ปีจริงที่พิมพ์บนสลิปอย่างละเอียด ห้ามเดาเป็น 01-01 เด็ดขาด และแปลงเป็นปี ค.ศ. รูปแบบ YYYY-MM-DD เสมอ (หากบนสลิปเป็น พ.ศ. เช่น 2569 หรือ 69 ให้ลบ 543 เป็น ค.ศ. 2026)
  ตารางเดือนภาษาไทย: ม.ค.=01, ก.พ.=02, มี.ค.=03, เม.ย.=04, พ.ค.=05, มิ.ย.=06, ก.ค.=07, ส.ค.=08, ก.ย.=09, ต.ค.=10, พ.ย.=11, ธ.ค.=12 (เช่น "01 ธ.ค. 2569" -> "2026-12-01")
- "time" รูปแบบ HH:MM (24 ชั่วโมง)
- "senderName" / "receiverName": ชื่อผู้โอนและผู้รับตามที่ปรากฏบนสลิป (รวมคำนำหน้าถ้ามี)
- "senderAccount" / "receiverAccount": เลขบัญชีหรือเบอร์พร้อมเพย์ที่ปรากฏบนสลิป (รวมเครื่องหมาย x ถ้าถูกเซ็นเซอร์)
- "senderBank" / "receiverBank": ชื่อธนาคาร เช่น KBank, SCB, KTB, BBL, BAY, ttb, GSB, PromptPay, TrueMoney
- "referenceId": เลขที่รายการ / รหัสอ้างอิง / Transaction ID บนสลิป (ถ้าไม่เห็นให้ใส่ "")
- "memo": บันทึกช่วยจำบนสลิป (ถ้าไม่มีให้ใส่ "")
- "suggestedCategoryName": เลือกชื่อหมวดหมู่ที่เหมาะสมที่สุด 1 ชื่อจากรายการด้านล่าง (ถ้าเดาไม่ได้ให้เลือก "อื่นๆ" หรือ "รายรับอื่นๆ"):
${categoryListText}`;
}

function normalizeParsedSlip(raw: Record<string, unknown>): ParsedSlipData {
  const today = getBangkokToday();
  const referenceId = String(raw.referenceId ?? '').trim();
  const rawDateText = raw.rawDateText ? String(raw.rawDateText) : null;
  const isoDate = raw.date ? String(raw.date) : null;

  return {
    isSlip: Boolean(raw.isSlip),
    amount: Math.max(0, Number(raw.amount) || 0),
    date: resolveSlipDate({
      rawDateText,
      isoDate,
      referenceId,
      fallbackDate: today,
    }),
    time:
      normalizeSlipTime(raw.time ? String(raw.time) : null) ||
      normalizeSlipTime(rawDateText),
    senderName: String(raw.senderName ?? '').trim(),
    senderAccount: String(raw.senderAccount ?? '').trim(),
    senderBank: String(raw.senderBank ?? '').trim(),
    receiverName: String(raw.receiverName ?? '').trim(),
    receiverAccount: String(raw.receiverAccount ?? '').trim(),
    receiverBank: String(raw.receiverBank ?? '').trim(),
    referenceId,
    memo: String(raw.memo ?? '').trim(),
    suggestedCategoryName: String(raw.suggestedCategoryName ?? '').trim(),
  };
}

function isTransientFetchError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (err.name === 'AbortError' || err.name === 'TimeoutError') return true;
  const msg = err.message.toLowerCase();
  if (msg.includes('fetch failed') || msg.includes('socket') || msg.includes('timeout')) {
    return true;
  }
  const cause = (err as { cause?: { code?: string; message?: string } }).cause;
  const code = cause?.code ?? '';
  return (
    code === 'UND_ERR_SOCKET' ||
    code === 'ECONNRESET' ||
    code === 'ETIMEDOUT' ||
    code === 'EPIPE'
  );
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  providerLabel: string,
  maxRetries = 2
): Promise<Response> {
  const backoffMs = [500, 1200];
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(25_000),
      });
      if (
        (response.status === 502 || response.status === 503 || response.status === 504) &&
        attempt < maxRetries
      ) {
        await new Promise((r) => setTimeout(r, backoffMs[attempt] ?? 1200));
        continue;
      }
      return response;
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries && isTransientFetchError(err)) {
        await new Promise((r) => setTimeout(r, backoffMs[attempt] ?? 1200));
        continue;
      }
      break;
    }
  }

  throw new Error(
    `ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ AI (${providerLabel}) ได้ชั่วคราว กรุณาลองอัปโหลดอีกครั้ง` +
      (lastError instanceof Error ? ` (${lastError.message})` : '')
  );
}

async function parseWithOpenAiCompatible(params: {
  config: ResolvedAiConfig;
  imageBase64: string;
  mimeType: string;
  prompt: string;
}): Promise<Record<string, unknown>> {
  const baseRoot = params.config.baseUrl.replace(/\/$/, '');
  const endpoint = `${baseRoot}/chat/completions`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${params.config.apiKey}`,
  };

  if (params.config.provider === 'openrouter') {
    headers['HTTP-Referer'] = 'https://money-rollover.local';
    headers['X-Title'] = 'Money Rollover PWA';
  }

  const callModel = async (modelName: string) => {
    const makeBody = (withExtras: boolean) => ({
      model: modelName,
      temperature: 0.1,
      max_tokens: 600,
      ...(withExtras ? { response_format: { type: 'json_object' } } : {}),
      ...(withExtras &&
      params.config.provider === 'groq' &&
      modelName.startsWith('qwen/qwen3')
        ? { reasoning_effort: 'none' }
        : {}),
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: params.prompt },
            {
              type: 'image_url',
              image_url: {
                url: `data:${params.mimeType || 'image/jpeg'};base64,${params.imageBase64}`,
              },
            },
          ],
        },
      ],
    });

    let response = await fetchWithRetry(
      endpoint,
      {
        method: 'POST',
        headers,
        body: JSON.stringify(makeBody(true)),
      },
      params.config.provider
    );

    // Some OpenRouter/Groq models reject response_format or reasoning_effort with HTTP 400; retry cleanly
    if (response.status === 400) {
      response = await fetchWithRetry(
        endpoint,
        {
          method: 'POST',
          headers,
          body: JSON.stringify(makeBody(false)),
        },
        params.config.provider
      );
    }
    return response;
  };

  let res = await callModel(params.config.model);

  if (
    res.status === 404 &&
    params.config.provider === 'groq' &&
    params.config.model !== 'qwen/qwen3.8-27b'
  ) {
    res = await callModel('qwen/qwen3.8-27b');
  }

  if (res.status === 401 || res.status === 403) {
    throw new Error(
      `API Key ของ ${params.config.provider} ไม่ถูกต้องหรือหมดอายุ กรุณาตรวจสอบใน .env.local`
    );
  }
  if (res.status === 429) {
    throw new Error(
      `ใช้งาน ${params.config.provider} เกินโควตาชั่วคราว (Rate Limit) กรุณารอสักครู่แล้วลองใหม่`
    );
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    let modelHint = '';
    if (res.status === 404) {
      try {
        const modelsRes = await fetch(`${baseRoot}/models`, {
          headers: { Authorization: `Bearer ${params.config.apiKey}` },
        });
        if (modelsRes.ok) {
          const modelsJson = (await modelsRes.json()) as {
            data?: Array<{ id?: string }>;
          };
          const ids = (modelsJson.data ?? [])
            .map((m) => m.id)
            .filter((id): id is string => Boolean(id))
            .slice(0, 12);
          if (ids.length > 0) {
            modelHint = ` • โมเดลที่มีในบัญชีคุณ: ${ids.join(', ')}`;
          }
        }
      } catch {
        // Ignore model list fallback errors
      }
    }
    throw new Error(
      `เรียก AI (${params.config.provider}) ไม่สำเร็จ (${res.status}): ${errText.slice(0, 180)}${modelHint}`
    );
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content ?? '';
  return extractJsonObject(content);
}

async function parseWithGemini(params: {
  config: ResolvedAiConfig;
  imageBase64: string;
  mimeType: string;
  prompt: string;
}): Promise<Record<string, unknown>> {
  const ai = new GoogleGenAI({ apiKey: params.config.apiKey });
  const response = await ai.models.generateContent({
    model: params.config.model,
    contents: [
      {
        role: 'user',
        parts: [
          {
            inlineData: {
              data: params.imageBase64,
              mimeType: params.mimeType || 'image/jpeg',
            },
          },
          { text: params.prompt },
        ],
      },
    ],
    config: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          isSlip: { type: Type.BOOLEAN },
          amount: { type: Type.NUMBER },
          rawDateText: { type: Type.STRING },
          date: { type: Type.STRING },
          time: { type: Type.STRING },
          senderName: { type: Type.STRING },
          senderAccount: { type: Type.STRING },
          senderBank: { type: Type.STRING },
          receiverName: { type: Type.STRING },
          receiverAccount: { type: Type.STRING },
          receiverBank: { type: Type.STRING },
          referenceId: { type: Type.STRING },
          memo: { type: Type.STRING },
          suggestedCategoryName: { type: Type.STRING },
        },
        required: [
          'isSlip',
          'amount',
          'rawDateText',
          'date',
          'time',
          'senderName',
          'senderAccount',
          'senderBank',
          'receiverName',
          'receiverAccount',
          'receiverBank',
          'referenceId',
          'memo',
          'suggestedCategoryName',
        ],
      },
    },
  });

  return extractJsonObject(response.text ?? '');
}

export async function parseThaiSlip(params: {
  imageBase64: string;
  mimeType: string;
  categories: Category[];
}): Promise<ParsedSlipData> {
  const config = resolveAiConfig();

  if (!config.configured) {
    throw new Error(
      'ยังไม่ได้ตั้งค่า AI API Key สำหรับอ่านสลิป • แนะนำ Groq (ฟรี ไม่ต้องผูกบัตร) รับคีย์ที่ https://console.groq.com/keys แล้วใส่ GROQ_API_KEY ใน .env.local (หรือใช้ OPENROUTER_API_KEY)'
    );
  }

  const prompt = buildSlipPrompt(params.categories);
  const rawJson =
    config.provider === 'gemini'
      ? await parseWithGemini({
          config,
          imageBase64: params.imageBase64,
          mimeType: params.mimeType,
          prompt,
        })
      : await parseWithOpenAiCompatible({
          config,
          imageBase64: params.imageBase64,
          mimeType: params.mimeType,
          prompt,
        });

  return normalizeParsedSlip(rawJson);
}

// Backwards-compatible alias
export const parseThaiSlipWithGemini = parseThaiSlip;

export function matchCategoryId(
  suggestedName: string,
  txType: 'income' | 'expense' | 'transfer',
  categories: Category[]
): string | null {
  if (txType === 'transfer') return null;

  const scoped = categories.filter((c) => c.type === txType);
  if (scoped.length === 0) return null;

  const clean = suggestedName.trim().toLowerCase();
  if (clean) {
    const exact = scoped.find((c) => c.name.toLowerCase() === clean);
    if (exact) return exact.id;
    const partial = scoped.find(
      (c) => c.name.toLowerCase().includes(clean) || clean.includes(c.name.toLowerCase())
    );
    if (partial) return partial.id;
  }

  const fallback =
    scoped.find((c) => c.name.includes('อื่นๆ')) ?? scoped[scoped.length - 1];
  return fallback.id;
}
