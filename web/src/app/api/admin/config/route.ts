import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";

const ENV_PATH = path.join(process.cwd(), ".env.local");

const KNOWN_KEYS: { key: string; group: string; label: string; secret?: boolean }[] = [
  { key: "GEMINI_API_KEY", group: "AI", label: "Gemini API Key", secret: true },
  { key: "GEMINI_MODEL", group: "AI", label: "Gemini Model", secret: false },
  { key: "FACEBOOK_APP_ID", group: "Facebook / Meta", label: "App ID", secret: false },
  { key: "FACEBOOK_APP_SECRET", group: "Facebook / Meta", label: "App Secret", secret: true },
  { key: "FACEBOOK_PAGE_ID", group: "Facebook / Meta", label: "Page ID", secret: false },
  { key: "FACEBOOK_PAGE_ACCESS_TOKEN", group: "Facebook / Meta", label: "Page Access Token", secret: true },
  { key: "FACEBOOK_VERIFY_TOKEN", group: "Facebook / Meta", label: "Verify Token", secret: false },
  { key: "WHATSAPP_PHONE_NUMBER_ID", group: "WhatsApp", label: "Phone Number ID", secret: false },
  { key: "WHATSAPP_ACCESS_TOKEN", group: "WhatsApp", label: "Access Token", secret: true },
  { key: "WHATSAPP_APP_SECRET", group: "WhatsApp", label: "App Secret", secret: true },
  { key: "WHATSAPP_VERIFY_TOKEN", group: "WhatsApp", label: "Verify Token", secret: false },
  { key: "TELEGRAM_BOT_TOKEN", group: "Telegram", label: "Bot Token", secret: true },
  { key: "TELEGRAM_WEBHOOK_SECRET", group: "Telegram", label: "Webhook Secret", secret: true },
  { key: "TELEGRAM_API_ID", group: "Telegram", label: "API ID", secret: false },
  { key: "TELEGRAM_API_HASH", group: "Telegram", label: "API Hash", secret: true },
  { key: "SUPABASE_URL", group: "Supabase", label: "Project URL", secret: false },
  { key: "SUPABASE_SERVICE_ROLE_KEY", group: "Supabase", label: "Service Role Key", secret: true },
  { key: "CAMELRUN_API_KEY", group: "CamelAI", label: "API Key", secret: true },
  { key: "NEXT_PUBLIC_APP_URL", group: "General", label: "App URL", secret: false },
];

function mask(value: string): string {
  if (!value) return "";
  if (value.length <= 8) return "••••";
  return value.slice(0, 4) + "••••" + value.slice(-4);
}

async function readEnv(): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  try {
    const raw = await fs.readFile(ENV_PATH, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const idx = trimmed.indexOf("=");
      if (idx === -1) continue;
      const key = trimmed.slice(0, idx).trim();
      let val = trimmed.slice(idx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      result[key] = val;
    }
  } catch {
    // file may not exist
  }
  return result;
}

async function writeEnv(updates: Record<string, string>): Promise<void> {
  let lines: string[] = [];
  try {
    const raw = await fs.readFile(ENV_PATH, "utf8");
    lines = raw.split(/\r?\n/);
  } catch {
    lines = [];
  }

  const keySet = new Set(Object.keys(updates));
  // Update existing lines
  const updated = new Set<string>();
  const newLines = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return line;
    const idx = trimmed.indexOf("=");
    if (idx === -1) return line;
    const key = trimmed.slice(0, idx).trim();
    if (keySet.has(key)) {
      updated.add(key);
      const newVal = updates[key];
      if (newVal === "") return `${key}=`;
      return `${key}=${newVal}`;
    }
    return line;
  });
  // Append new keys
  for (const key of Object.keys(updates)) {
    if (!updated.has(key)) {
      newLines.push(`${key}=${updates[key]}`);
    }
  }
  await fs.writeFile(ENV_PATH, newLines.join("\n"), "utf8");
}

export async function GET() {
  const env = await readEnv();
  const items = KNOWN_KEYS.map((k) => ({
    key: k.key,
    group: k.group,
    label: k.label,
    secret: !!k.secret,
    configured: !!env[k.key],
    value: env[k.key] || "",
    masked: mask(env[k.key] || ""),
  }));
  return NextResponse.json({ items });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const updates = body?.updates;
    if (!updates || typeof updates !== "object") {
      return NextResponse.json({ error: "Missing updates" }, { status: 400 });
    }
    // Only allow known keys
    const safe: Record<string, string> = {};
    const allowed = new Set(KNOWN_KEYS.map((k) => k.key));
    for (const [k, v] of Object.entries(updates)) {
      if (allowed.has(k)) safe[k] = String(v ?? "");
    }
    await writeEnv(safe);
    return NextResponse.json({ ok: true, message: "Saved. Restart the dev server for changes to take effect." });
  } catch (error) {
    console.error("Admin config save error:", error);
    return NextResponse.json({ error: "Failed to save" }, { status: 500 });
  }
}
