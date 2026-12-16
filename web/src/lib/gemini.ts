import { getMessages } from "@/lib/store";
import {
  getProducts,
  getProduct,
  findProductByImageUrl,
  toAbsoluteUrl,
} from "@/lib/products";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

// Fallback models tried (in order) when the primary model is unavailable (503/429/500).
const FALLBACK_MODELS = ["gemini-3.1-flash-lite", "gemini-3.5-flash", "gemini-3.8-flash"];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function candidateModels(): string[] {
  const list = [GEMINI_MODEL, ...FALLBACK_MODELS];
  return list.filter((m, i) => list.indexOf(m) === i);
}

/**
 * Call Gemini generateContent with retry + model fallback.
 * Returns the parsed JSON response body on success, or null on total failure.
 */
async function callGemini(body: any): Promise<any | null> {
  const models = candidateModels();
  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 20000);
        const res = await fetch(
          `${GEMINI_BASE_URL}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
            signal: ctrl.signal,
          }
        );
        clearTimeout(t);
        if (res.ok) {
          return await res.json();
        }
        const status = res.status;
        if (status === 503 || status === 429 || status === 500 || status === 502) {
          // Consume body to avoid leak
          try { await res.text(); } catch {}
          if (attempt === 0) {
            await sleep(1200);
            continue;
          }
          // Move to next model
          break;
        }
        // Other error (e.g. 400/404): stop trying this model and next
        try { await res.text(); } catch {}
        // If model not found, try next model; otherwise abort entirely
        if (status === 404) break;
        return null;
      } catch (e) {
        if (attempt === 0) {
          await sleep(1200);
          continue;
        }
        break;
      }
    }
  }
  return null;
}

export function isGeminiConfigured(): boolean {
  return !!GEMINI_API_KEY;
}

interface GenerateReplyParams {
  conversationId: string;
  message: string;
  senderName?: string;
  channel?: string;
  imageUrl?: string;
}

export async function generateAiReply(params: GenerateReplyParams): Promise<string> {
  if (!GEMINI_API_KEY) {
    console.warn("Gemini API key not configured");
    return "";
  }

  const { conversationId, message, senderName, channel, imageUrl } = params;

  try {
    // Product recognition from customer image
    if (imageUrl) {
      // Ask Gemini vision first, then fall back to deterministic image matching
      let product: ReturnType<typeof getProduct> | undefined;
      const geminiId = await recognizeProductWithGemini(imageUrl);
      if (geminiId) product = getProduct(geminiId);
      if (!product) product = await findProductByImageUrl(imageUrl);
      if (product) {
        const appUrl = process.env.NEXT_PUBLIC_APP_URL || "";
        return `🛍️ ${product.name}\n💰 Price: $${product.price}\n📦 Stock: ${product.stock}\n🛒 Order: ${appUrl}/products/${product.id}`;
      }
    }

    const channelName = channel || "messaging";
    const systemInstruction = `You are a helpful customer support agent for an e-commerce business. You help customers with orders, products, shipping, pricing, stock, and general inquiries. Be polite, concise, and helpful. Always respond in the same language the customer uses. Customer name: ${senderName || "Customer"}. Channel: ${channelName}. If you do not know a specific product price or stock level, say you will check and ask for the product name or order number.`;

    // Build recent conversation context from the in-memory store
    const recent = getMessages(undefined, conversationId).slice(-8);
    const contents: Array<{ role: string; parts: any[] }> = [];

    for (let i = 0; i < recent.length; i++) {
      const m = recent[i];
      const isLast = i === recent.length - 1;
      const parts: any[] = [];

      if (m.direction === "incoming" && isLast && imageUrl) {
        try {
          const imgRes = await fetch(imageUrl);
          if (imgRes.ok) {
            const buf = Buffer.from(await imgRes.arrayBuffer());
            const mime = imgRes.headers.get("content-type") || "image/jpeg";
            parts.push({ inlineData: { mimeType: mime, data: buf.toString("base64") } });
          }
        } catch (e) {
          console.error("Failed to fetch image for Gemini:", e);
        }
      }

      const text = m.text || (m.type === "audio" ? "Voice message" : m.type === "image" ? "Image" : "");
      if (text) parts.push({ text });
      if (parts.length === 0) parts.push({ text: message || "Customer sent an attachment." });

      contents.push({
        role: m.direction === "incoming" ? "user" : "model",
        parts,
      });
    }

    if (contents.length === 0) {
      const parts: any[] = [];
      if (imageUrl) {
        try {
          const imgRes = await fetch(imageUrl);
          if (imgRes.ok) {
            const buf = Buffer.from(await imgRes.arrayBuffer());
            const mime = imgRes.headers.get("content-type") || "image/jpeg";
            parts.push({ inlineData: { mimeType: mime, data: buf.toString("base64") } });
          }
        } catch (e) {
          console.error("Failed to fetch image for Gemini:", e);
        }
      }
      parts.push({ text: message || "Customer sent an attachment." });
      contents.push({ role: "user", parts });
    }

    const body = {
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents,
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 512,
      },
    };

    const data = await callGemini(body);
    if (!data) {
      console.error("Gemini API error: all models failed");
      return "";
    }
    const candidate = data?.candidates?.[0];
    const text = candidate?.content?.parts?.map((p: any) => p.text || "").join("") || "";
    return text.trim();
  } catch (error) {
    console.error("Gemini reply generation failed:", error);
    return "";
  }
}
async function recognizeProductWithGemini(imageUrl: string): Promise<string | undefined> {
  if (!GEMINI_API_KEY) return undefined;
  try {
    const abs = toAbsoluteUrl(imageUrl);
    const ctrl1 = new AbortController();
    const t1 = setTimeout(() => ctrl1.abort(), 8000);
    const res = await fetch(abs, { signal: ctrl1.signal });
    clearTimeout(t1);
    if (!res.ok) return undefined;
    const buf = Buffer.from(await res.arrayBuffer());
    const mime = res.headers.get("content-type") || "image/jpeg";
    const catalog = getProducts()
      .map((p) => `${p.id}: ${p.name} - ${p.description}`)
      .join("\n");
    const body = {
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { mimeType: mime, data: buf.toString("base64") } },
            {
              text: `You are a product recognition assistant. Given the image, identify which product from this catalog matches. Catalog:\n${catalog}\nRespond ONLY with JSON: {"productId":"<id>"} or {"productId":null}.`,
            },
          ],
        },
      ],
      generationConfig: { temperature: 0, maxOutputTokens: 64 },
    };
    const data = await callGemini(body);
    if (!data) return undefined;
    const text = data?.candidates?.[0]?.content?.parts?.map((pp: any) => pp.text || "").join("") || "";
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return undefined;
    const parsed = JSON.parse(match[0]);
    return parsed?.productId || undefined;
  } catch (error) {
    console.error("Gemini product recognition failed:", error);
    return undefined;
  }
}
