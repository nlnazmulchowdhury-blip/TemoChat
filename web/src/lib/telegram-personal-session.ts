import mongoose from "mongoose";

const USER_KEY = "default";

const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI || "";

const supabaseUrl = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
const supabaseServiceKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || "";

const useSupabase = Boolean(supabaseUrl && supabaseServiceKey);

// ---------- Mongo fallback ----------

let mongoConnected = false;

async function connectMongo(): Promise<boolean> {
  if (mongoConnected) return true;
  if (!mongoUri) return false;
  try {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(mongoUri);
    }
    mongoConnected = true;
    return true;
  } catch {
    mongoConnected = false;
    return false;
  }
}

const schema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true, default: USER_KEY },
    encryptedSession: { type: String, default: "" },
    account: { type: Object, default: null },
    status: { type: String, default: "disconnected" },
    lastSyncedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const TelegramPersonalSession =
  (mongoose.models.TelegramPersonalSession as mongoose.Model<any>) ||
  mongoose.model("TelegramPersonalSession", schema);

// ---------- Supabase helpers ----------

function sbHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    apikey: supabaseServiceKey,
    Authorization: `Bearer ${supabaseServiceKey}`,
    "Content-Type": "application/json",
    ...extra,
  };
}

export interface PersistedTelegramPersonal {
  encryptedSession: string;
  account: any;
  status: string;
  lastSyncedAt: string | null;
}

export async function loadPersistedSession(): Promise<PersistedTelegramPersonal | null> {
  // Supabase path
  if (useSupabase) {
    try {
      const res = await fetch(
        `${supabaseUrl}/rest/v1/telegram_personal_sessions?user_id=eq.${USER_KEY}&select=encrypted_session,account,status,last_synced_at`,
        { headers: sbHeaders(), cache: "no-store" }
      );
      if (!res.ok) return null;
      const rows = (await res.json()) as any[];
      if (!Array.isArray(rows) || rows.length === 0) return null;
      const doc = rows[0];
      return {
        encryptedSession: String(doc.encrypted_session || ""),
        account: doc.account || null,
        status: String(doc.status || "disconnected"),
        lastSyncedAt: doc.last_synced_at ? new Date(doc.last_synced_at).toISOString() : null,
      };
    } catch {
      return null;
    }
  }

  // Mongo fallback
  if (!(await connectMongo())) return null;
  try {
    const doc = await TelegramPersonalSession.findOne({ userId: USER_KEY }).lean();
    if (!doc) return null;
    return {
      encryptedSession: String(doc.encryptedSession || ""),
      account: doc.account || null,
      status: String(doc.status || "disconnected"),
      lastSyncedAt: doc.lastSyncedAt ? new Date(doc.lastSyncedAt).toISOString() : null,
    };
  } catch {
    return null;
  }
}

export async function savePersistedSession(data: {
  encryptedSession: string;
  account: any;
  status: string;
  lastSyncedAt?: string | null;
}): Promise<void> {
  // Supabase path
  if (useSupabase) {
    try {
      await fetch(`${supabaseUrl}/rest/v1/telegram_personal_sessions?on_conflict=user_id`, {
        method: "POST",
        headers: sbHeaders({ Prefer: "resolution=merge-duplicates,return=minimal" }),
        body: JSON.stringify({
          user_id: USER_KEY,
          encrypted_session: data.encryptedSession,
          account: data.account,
          status: data.status,
          last_synced_at: data.lastSyncedAt ? new Date(data.lastSyncedAt).toISOString() : null,
          updated_at: new Date().toISOString(),
        }),
      });
    } catch {
      // Never log secrets; fail silently.
    }
    return;
  }

  // Mongo fallback
  if (!(await connectMongo())) return;
  try {
    await TelegramPersonalSession.findOneAndUpdate(
      { userId: USER_KEY },
      {
        userId: USER_KEY,
        encryptedSession: data.encryptedSession,
        account: data.account,
        status: data.status,
        lastSyncedAt: data.lastSyncedAt ? new Date(data.lastSyncedAt) : null,
      },
      { upsert: true, new: true }
    );
  } catch {
    // Never log secrets; fail silently to avoid leaking state.
  }
}

export async function clearPersistedSession(): Promise<void> {
  // Supabase path
  if (useSupabase) {
    try {
      await fetch(`${supabaseUrl}/rest/v1/telegram_personal_sessions?user_id=eq.${USER_KEY}`, {
        method: "DELETE",
        headers: sbHeaders(),
      });
    } catch {}
    return;
  }

  // Mongo fallback
  if (!(await connectMongo())) return;
  try {
    await TelegramPersonalSession.deleteOne({ userId: USER_KEY });
  } catch {}
}