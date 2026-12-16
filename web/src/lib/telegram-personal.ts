// Server-side Telegram Personal Account (MTProto) integration using GramJS.
// Requires TELEGRAM_API_ID and TELEGRAM_API_HASH in env.

import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions";
import { Api } from "telegram/tl";
import QRCode from "qrcode";
import crypto from "crypto";
import { loadPersistedSession, savePersistedSession, clearPersistedSession } from "@/lib/telegram-personal-session";
import {
  connectChannel,
  disconnectChannel,
  getChannelState,
  getOrCreateConversation,
  addMessage,
  getMessages,
  getConversations,
  updateMessage,
  removeMessage,
  broadcastMessage,
} from "@/lib/store";

let client: any = null;
let sessionStr = "";
let status: "disconnected" | "connecting" | "connected" | "expired" | "error" = "disconnected";
let accountInfo: any = null;
let lastError: string | null = null;

let phoneAuth: { phoneNumber: string; phoneCodeHash: string; isCodeViaApp: boolean } | null = null;
let passwordResolver: ((p: string) => void) | null = null;

let qrToken: { token: string; expires: number } | null = null;
let qrImageDataUrl: string | null = null;
let qrRunning = false;

const loginAttemptTimes: number[] = [];
function checkRateLimit(): void {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  while (loginAttemptTimes.length && now - loginAttemptTimes[0] > windowMs) loginAttemptTimes.shift();
  if (loginAttemptTimes.length >= 5) {
    throw new Error("Too many login attempts. Try again later.");
  }
  loginAttemptTimes.push(now);
}

function getSessionKey(): Buffer {
  const secret = process.env.TELEGRAM_SESSION_SECRET;
  if (!secret) {
    throw new Error("TELEGRAM_SESSION_SECRET must be set in environment");
  }
  return crypto.createHash("sha256").update(secret).digest();
}

// Load persisted session on startup (best effort).
void (async () => {
  try {
    const persisted = await loadPersistedSession();
    if (!persisted) return;
    if (persisted.encryptedSession) {
      sessionStr = decryptSession(persisted.encryptedSession);
    }
    accountInfo = persisted.account;
    status = persisted.status === "connected" ? "connected" : (persisted.status as any) || "disconnected";
  } catch {
    // Keep running without persisted session.
  }
})();

function encryptSession(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getSessionKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64");
}

function decryptSession(enc: string): string {
  const buf = Buffer.from(enc, "base64");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const data = buf.subarray(28);
  const decipher = crypto.createDecipheriv("aes-256-gcm", getSessionKey(), iv);
  decipher.setAuthTag(tag);
  return decipher.update(data, undefined, "utf8") + decipher.final("utf8");
}

function handleAuthError(e: any): void {
  const msg = String(e?.errorMessage || e?.message || e);
  if (/SESSION_REVOKED|AUTH_KEY_UNREGISTERED|USER_DEACTIVATED|SESSION_EXPIRED/i.test(msg)) {
    status = "expired";
    lastError = "Session expired. Please reconnect.";
    client = null;
    sessionStr = "";
    accountInfo = null;
    void clearPersistedSession();
    disconnectChannel("telegram-personal");
  }
}

function getApiCreds(): { apiId: number; apiHash: string } {
  const apiId = Number(process.env.TELEGRAM_API_ID || 0);
  const apiHash = process.env.TELEGRAM_API_HASH || "";
  if (!apiId || !apiHash) {
    throw new Error("TELEGRAM_API_ID and TELEGRAM_API_HASH must be set in environment");
  }
  return { apiId, apiHash };
}

export function isConfigured(): boolean {
  try {
    getApiCreds();
    return true;
  } catch {
    return false;
  }
}

async function ensureClient(): Promise<any> {
  if (client) return client;
  if (!sessionStr) {
    try {
      const st = getChannelState("telegram-personal");
      if (st.pageAccessToken) sessionStr = decryptSession(st.pageAccessToken);
    } catch {}
  }
  const creds = getApiCreds();
  const session = new StringSession(sessionStr);
  client = new TelegramClient(session, creds.apiId, creds.apiHash, {
    connectionRetries: 5,
  });
  await client.connect();
  return client;
}

function toBase64Url(buf: Buffer): string {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function onAuthorized(user: any): Promise<void> {
  status = "connected";
  lastError = null;
  accountInfo = {
    id: String(user?.id ?? ""),
    firstName: user?.firstName ?? "",
    lastName: user?.lastName ?? "",
    username: user?.username ?? "",
    phone: user?.phone ?? "",
    photo: null,
    lastSynced: null,
  };
  try {
    const photoBuf = await client.downloadProfilePhoto(user, { isBig: false });
    if (photoBuf && photoBuf.length) {
      accountInfo.photo = `data:image/jpeg;base64,${photoBuf.toString("base64")}`;
    }
  } catch {}
  if (client) {
    sessionStr = client.session.save();
  }
  connectChannel("telegram-personal", accountInfo.username || accountInfo.firstName || "telegram", accountInfo.id, encryptSession(sessionStr));
  void savePersistedSession({ encryptedSession: encryptSession(sessionStr), account: accountInfo, status: "connected", lastSyncedAt: accountInfo.lastSynced });
  registerHandlers();
  syncToStore().catch((e) => console.error("tg-personal sync error:", e));
}

function registerHandlers(): void {
  if (!client) return;
  try {
    client.addEventHandler(async (update: any) => {
      try {
        const className = update?.className || update?.constructor?.name;
        // New message
        if (className === "UpdateNewMessage" || className === "UpdateNewChannelMessage") {
          const msg = update.message;
          if (!msg) return;
          const peer = msg.peerId;
          const chatId = String(peer?.userId ?? peer?.chatId ?? peer?.channelId ?? "");
          if (!chatId) return;

          let name = chatId;
          try {
            const entity = await client.getEntity(chatId);
            name = entity?.username || entity?.firstName || entity?.title || chatId;
          } catch {}

          const mid = String(msg.id);
          const convId = `telegram-personal:${chatId}`;
          const existing = getMessages("telegram-personal").some(
            (x) => x.metadata?.mid === mid && x.conversationId === convId
          );
          if (existing) return;

          const direction = msg.out ? "outgoing" : "incoming";
          const text = msg.message || msg.text || "";
          const attachments: any[] = [];
          if (msg.photo) attachments.push({ type: "image" });
          if (msg.document) attachments.push({ type: "file", fileName: msg.document?.attributes?.find?.((a: any) => a.fileName)?.fileName });
          if (msg.voice || msg.audio) attachments.push({ type: "audio" });
          if (msg.video) attachments.push({ type: "video" });
          if (!text && !attachments.length) return;

          const conv = getOrCreateConversation("telegram-personal", chatId, name);
          addMessage({
            channel: "telegram-personal",
            senderId: chatId,
            senderName: name,
            text: text || "",
            type: (attachments[0]?.type as any) || "text",
            attachments: attachments.length ? attachments : undefined,
            metadata: { mid },
            direction,
            timestamp: new Date((msg.date || Date.now() / 1000) * 1000).toISOString(),
            conversationId: conv.id,
          });
          return;
        }

        // Edited message
        if (className === "UpdateEditMessage" || className === "UpdateEditChannelMessage") {
          const msg = update.message;
          if (!msg) return;
          const peer = msg.peerId;
          const chatId = String(peer?.userId ?? peer?.chatId ?? peer?.channelId ?? "");
          const mid = String(msg.id);
          const convId = `telegram-personal:${chatId}`;
          const local = getMessages("telegram-personal").find(
            (x) => x.metadata?.mid === mid && x.conversationId === convId
          );
          if (local) {
            updateMessage(local.id, {
              text: msg.message || msg.text || local.text,
              metadata: { ...(local.metadata || {}), edited: true },
            });
          }
          return;
        }

        // Deleted messages
        if (className === "UpdateDeleteMessages" || className === "UpdateDeleteChannelMessages") {
          const ids = update.messages || [];
          for (const id of ids) {
            const local = getMessages("telegram-personal").find((x) => String(x.metadata?.mid) === String(id));
            if (local) {
              // remove from store array
              const idx = (global as any).__tgMessages?.indexOf?.(local);
            }
          }
          // Remove via store helper if available
          for (const id of ids) {
            const local = getMessages("telegram-personal").find((x) => String(x.metadata?.mid) === String(id));
            if (local) removeMessage(local.id);
          }
          return;
        }

        // Read history updates
        if (className === "UpdateReadHistoryInbox" || className === "UpdateReadHistoryOutbox") {
          const peer = update.peer;
          const chatId = String(peer?.userId ?? peer?.chatId ?? peer?.channelId ?? "");
          if (chatId) {
            const conv = getConversations("telegram-personal").find((c) => c.id === `telegram-personal:${chatId}`);
            if (conv) conv.unread = false;
          }
          return;
        }
      } catch (e) {
        console.error("tg-personal handler error:", e);
      }
    });
  } catch (e) {
    console.error("tg-personal registerHandlers error:", e);
  }
}

export async function syncToStore(): Promise<{ dialogs: number; messages: number }> {
  if (!client || status !== "connected") return { dialogs: 0, messages: 0 };
  let dialogCount = 0;
  let msgCount = 0;
  try {
    const dialogs = await client.getDialogs({ limit: 100 });
    for (const d of dialogs) {
      const entity = d.entity;
      if (!entity) continue;
      const chatId = String(entity.id);
      const name = d.title || entity.username || entity.firstName || entity.lastName || chatId;
      const conv = getOrCreateConversation("telegram-personal", chatId, name);
      dialogCount++;
      if (typeof d.unreadCount === "number") conv.unread = d.unreadCount > 0;
      // chat type
      let chatType = "private";
      if (entity.className === "Channel") chatType = entity.broadcast ? "channel" : entity.megagroup ? "supergroup" : "channel";
      else if (entity.className === "Chat") chatType = entity.megagroup ? "supergroup" : "group";
      if (String(entity.id) === String(accountInfo?.id)) chatType = "saved";
      (conv as any).chatType = chatType;
      (conv as any).pinned = !!d.pinned;
      (conv as any).archived = !!d.archived;
      if (entity.status) {
        (conv as any).onlineStatus = entity.status.online ? "online" : entity.status.wasOnline ? new Date(entity.status.wasOnline * 1000).toISOString() : "offline";
      }
      // profile photo (best effort)
      try {
        const buf = await client.downloadProfilePhoto(entity, { isBig: false });
        if (buf && buf.length) conv.profilePic = `data:image/jpeg;base64,${buf.toString("base64")}`;
      } catch {}
      try {
        const msgs = await client.getMessages(entity, { limit: 30 });
        for (const m of (msgs || []).slice().reverse()) {
          const mid = String(m.id);
          const convId = conv.id;
          const exists = getMessages("telegram-personal").some(
            (x) => x.metadata?.mid === mid && x.conversationId === convId
          );
          if (exists) continue;
          const direction = m.out ? "outgoing" : "incoming";
          const text = m.message || "";
          const attachments: any[] = [];
          if (m.photo) attachments.push({ type: "image" });
          if (m.document) attachments.push({ type: "file", fileName: m.document?.attributes?.find?.((a: any) => a.fileName)?.fileName });
          if (m.voice || m.audio) attachments.push({ type: "audio" });
          if (m.video) attachments.push({ type: "video" });
          if (!text && !attachments.length) continue;
          addMessage({
            channel: "telegram-personal",
            senderId: chatId,
            senderName: name,
            text: text || "",
            type: (attachments[0]?.type as any) || "text",
            attachments: attachments.length ? attachments : undefined,
            metadata: { mid },
            direction,
            timestamp: new Date((m.date || Date.now() / 1000) * 1000).toISOString(),
            conversationId: conv.id,
          });
          msgCount++;
        }
        if (d.message) {
          conv.lastMessage = d.message.message || (d.message.photo ? "📷 Photo" : "New message");
          conv.lastMessageAt = new Date((d.message.date || Date.now() / 1000) * 1000).toISOString();
        }
      } catch (e) {
        console.error("tg-personal getMessages error:", e);
      }
    }
    if (accountInfo) accountInfo.lastSynced = new Date().toISOString();
    void savePersistedSession({ encryptedSession: sessionStr ? encryptSession(sessionStr) : "", account: accountInfo, status: "connected", lastSyncedAt: accountInfo?.lastSynced });
    return { dialogs: dialogCount, messages: msgCount };
  } catch (e: any) {
    lastError = e?.message || String(e);
    console.error("tg-personal syncToStore error:", e);
    return { dialogs: dialogCount, messages: msgCount };
  }
}

export async function startPhoneAuth(phoneNumber: string): Promise<{ isCodeViaApp: boolean }> {
  checkRateLimit();
  const c = await ensureClient();
  const creds = getApiCreds();
  const res = await c.sendCode(creds, phoneNumber);
  phoneAuth = { phoneNumber, phoneCodeHash: res.phoneCodeHash, isCodeViaApp: res.isCodeViaApp };
  status = "connecting";
  lastError = null;
  return { isCodeViaApp: res.isCodeViaApp };
}

export async function submitCode(code: string): Promise<{ needsPassword: boolean }> {
  if (!phoneAuth) throw new Error("No pending phone auth. Start phone auth first.");
  const c = await ensureClient();
  try {
    const result = await c.invoke(
      new Api.auth.SignIn({
        phoneNumber: phoneAuth.phoneNumber,
        phoneCodeHash: phoneAuth.phoneCodeHash,
        phoneCode: code,
      })
    );
    await onAuthorized(result?.user ?? result);
    phoneAuth = null;
    return { needsPassword: false };
  } catch (e: any) {
    if (e?.errorMessage === "SESSION_PASSWORD_NEEDED") {
      return { needsPassword: true };
    }
    lastError = e?.message || String(e);
    status = "error";
    throw e;
  }
}

export async function submitPassword(password: string): Promise<any> {
  // If a QR flow is waiting for 2FA password, resolve it.
  if (passwordResolver) {
    passwordResolver(password);
    passwordResolver = null;
    return {};
  }
  if (!phoneAuth) throw new Error("No pending auth.");
  const c = await ensureClient();
  try {
    const pwdResult = await c.invoke(new Api.account.GetPassword());
    const tg: any = await import("telegram");
    const check = await tg.password.computeCheck(pwdResult, password);
    const result = await c.invoke(new Api.auth.CheckPassword({ password: check }));
    await onAuthorized(result?.user ?? result);
    phoneAuth = null;
    return {};
  } catch (e: any) {
    lastError = e?.message || String(e);
    status = "error";
    throw e;
  }
}

export async function startQrAuth(): Promise<{ started: boolean }> {
  if (qrRunning) return { started: true };
  checkRateLimit();
  const c = await ensureClient();
  const creds = getApiCreds();
  qrRunning = true;
  status = "connecting";
  lastError = null;
  qrToken = null;

  (async () => {
    try {
      const user = await c.signInUserWithQrCode(creds, {
        qrCode: async (qr: { token: Buffer; expires: number }) => {
          const t = toBase64Url(qr.token);
          qrToken = { token: t, expires: qr.expires };
          try {
            qrImageDataUrl = await QRCode.toDataURL(`tg://login?token=${t}`);
          } catch {
            qrImageDataUrl = null;
          }
        },
        password: (hint?: string) => {
          return new Promise<string>((resolve) => {
            passwordResolver = resolve;
          });
        },
        onError: async (err: any) => {
          lastError = err?.message || String(err);
          return false;
        },
      } as any);
      await onAuthorized(user);
    } catch (e: any) {
      if (e?.message !== "AUTH_USER_CANCEL") {
        lastError = e?.message || String(e);
        status = "error";
      }
    } finally {
      qrRunning = false;
      qrToken = null;
      qrImageDataUrl = null;
    }
  })();

  return { started: true };
}

export async function disconnectPersonal(): Promise<void> {
  try {
    await client?.disconnect();
  } catch {}
  client = null;
  sessionStr = "";
  status = "disconnected";
  accountInfo = null;
  phoneAuth = null;
  qrToken = null;
  qrImageDataUrl = null;
  qrRunning = false;
  passwordResolver = null;
  lastError = null;
  void clearPersistedSession();
  disconnectChannel("telegram-personal");
}

export async function getMessagesPage(chatId: string, limit = 50, offsetId?: number): Promise<{ messages: any[]; nextOffsetId: string | null; error?: string }> {
  if (!client || status !== "connected") return { messages: [], nextOffsetId: null, error: "not connected" };
  try {
    const entity = await client.getEntity(chatId);
    const params: any = { limit };
    if (offsetId) params.offsetId = offsetId;
    const msgs = await client.getMessages(entity, params);
    const normalized = (msgs || []).map((m: any) => ({
      id: String(m.id),
      text: m.message || "",
      date: new Date((m.date || Date.now() / 1000) * 1000).toISOString(),
      fromId: String(m.senderId?.userId ?? m.senderId?.chatId ?? m.senderId?.channelId ?? chatId),
      out: !!m.out,
      attachments: m.photo ? [{ type: "image" }] : m.document ? [{ type: "file", fileName: m.document?.attributes?.find?.((a: any) => a.fileName)?.fileName }] : m.voice || m.audio ? [{ type: "audio" }] : m.video ? [{ type: "video" }] : undefined,
    }));
    const conv = getOrCreateConversation("telegram-personal", chatId, chatId);
    for (const m of normalized.slice().reverse()) {
      const exists = getMessages("telegram-personal").some((x) => x.metadata?.mid === m.id && x.conversationId === conv.id);
      if (exists) continue;
      addMessage({
        channel: "telegram-personal",
        senderId: chatId,
        senderName: conv.senderName || chatId,
        text: m.text,
        type: (m.attachments?.[0]?.type as any) || "text",
        attachments: m.attachments,
        metadata: { mid: m.id },
        direction: m.out ? "outgoing" : "incoming",
        timestamp: m.date,
        conversationId: conv.id,
      });
    }
    const nextOffsetId = normalized.length ? normalized[normalized.length - 1].id : null;
    return { messages: normalized, nextOffsetId };
  } catch (e: any) {
    handleAuthError(e);
    return { messages: [], nextOffsetId: null, error: e?.message || "failed" };
  }
}

export async function editMessage(chatId: string, messageId: string, text: string): Promise<{ id?: string; error?: string }> {
  if (!client || status !== "connected") return { error: "not connected" };
  try {
    const entity = await client.getEntity(chatId);
    const res = await client.editMessage(entity, { message: messageId, text });
    const local = getMessages("telegram-personal").find((x) => x.metadata?.mid === messageId && x.conversationId === `telegram-personal:${chatId}`);
    if (local) updateMessage(local.id, { text, metadata: { ...(local.metadata || {}), edited: true } });
    return { id: String(res?.id ?? messageId) };
  } catch (e: any) {
    handleAuthError(e);
    return { error: e?.message || "edit failed" };
  }
}

export async function deleteMessages(chatId: string, messageIds: string[], revoke = true): Promise<{ ok?: boolean; error?: string }> {
  if (!client || status !== "connected") return { error: "not connected" };
  try {
    const entity = await client.getEntity(chatId);
    await client.deleteMessages(entity, messageIds, { revoke });
    for (const id of messageIds) {
      const local = getMessages("telegram-personal").find((x) => String(x.metadata?.mid) === String(id));
      if (local) removeMessage(local.id);
    }
    return { ok: true };
  } catch (e: any) {
    handleAuthError(e);
    return { error: e?.message || "delete failed" };
  }
}

export async function forwardMessages(toChatId: string, fromChatId: string, messageIds: string[]): Promise<{ ids?: string[]; error?: string }> {
  if (!client || status !== "connected") return { error: "not connected" };
  try {
    const toEntity = await client.getEntity(toChatId);
    const res = await client.forwardMessages(toEntity, { messages: messageIds, fromPeer: fromChatId });
    const ids = (res || []).map((m: any) => String(m.id));
    const conv = getOrCreateConversation("telegram-personal", toChatId, toChatId);
    for (const m of res || []) {
      addMessage({
        channel: "telegram-personal",
        senderId: toChatId,
        senderName: conv.senderName || toChatId,
        text: m.message || "",
        type: "text",
        metadata: { mid: String(m.id), forwarded: true },
        direction: "outgoing",
        timestamp: new Date((m.date || Date.now() / 1000) * 1000).toISOString(),
        conversationId: conv.id,
      });
    }
    return { ids };
  } catch (e: any) {
    handleAuthError(e);
    return { error: e?.message || "forward failed" };
  }
}

export async function sendMedia(chatId: string, fileBase64: string, mimeType: string, fileName?: string, caption?: string, type?: string): Promise<{ id?: string; error?: string }> {
  if (!client || status !== "connected") return { error: "not connected" };
  try {
    const entity = await client.getEntity(chatId);
    const buffer = Buffer.from(fileBase64, "base64");
    const params: any = { file: buffer, caption: caption || undefined, forceDocument: type === "file" };
    if (type === "audio" || type === "voice") params.voiceNote = true;
    if (fileName) params.attributes = [{ _: "documentAttributeFilename", fileName }];
    const res = await client.sendFile(entity, params);
    const conv = getOrCreateConversation("telegram-personal", chatId, chatId);
    addMessage({
      channel: "telegram-personal",
      senderId: chatId,
      senderName: conv.senderName || chatId,
      text: caption || "",
      type: (type as any) || "file",
      attachments: [{ type: (type as any) || "file", fileName, mimeType }],
      metadata: { mid: String(res?.id ?? "") },
      direction: "outgoing",
      timestamp: new Date().toISOString(),
      conversationId: conv.id,
    });
    return { id: String(res?.id ?? "") };
  } catch (e: any) {
    handleAuthError(e);
    return { error: e?.message || "media send failed" };
  }
}

export async function searchMessages(chatId: string | undefined, query: string, limit = 50): Promise<{ messages: any[]; error?: string }> {
  if (!client || status !== "connected") return { messages: [], error: "not connected" };
  try {
    if (chatId) {
      const entity = await client.getEntity(chatId);
      const msgs = await client.getMessages(entity, { search: query, limit });
      return { messages: (msgs || []).map((m: any) => ({ id: String(m.id), text: m.message || "", date: new Date((m.date || 0) * 1000).toISOString(), chatId, out: !!m.out })) };
    }
    const res: any = await client.invoke(new Api.messages.SearchGlobal({ q: query, limit }));
    const msgs = res?.messages || [];
    return { messages: msgs.map((m: any) => {
      const peer = m.peerId || m.toId;
      const chatId = String(peer?.userId ?? peer?.chatId ?? peer?.channelId ?? "");
      return { id: String(m.id), text: m.message || "", date: new Date((m.date || 0) * 1000).toISOString(), chatId, out: !!m.out };
    }) };
  } catch (e: any) {
    handleAuthError(e);
    return { messages: [], error: e?.message || "search failed" };
  }
}

export async function pinMessage(chatId: string, messageId: string, unpin = false): Promise<{ ok?: boolean; error?: string }> {
  if (!client || status !== "connected") return { error: "not connected" };
  try {
    const entity = await client.getEntity(chatId);
    if (unpin) await client.unpinMessage(entity, messageId);
    else await client.pinMessage(entity, messageId);
    const local = getMessages("telegram-personal").find((x) => x.metadata?.mid === messageId);
    if (local) updateMessage(local.id, { metadata: { ...(local.metadata || {}), pinned: !unpin } });
    return { ok: true };
  } catch (e: any) {
    handleAuthError(e);
    return { error: e?.message || "pin failed" };
  }
}

export async function markAsRead(chatId: string): Promise<{ ok?: boolean; error?: string }> {
  if (!client || status !== "connected") return { error: "not connected" };
  try {
    const entity = await client.getEntity(chatId);
    await client.markAsRead(entity);
    const conv = getConversations("telegram-personal").find((c) => c.id === `telegram-personal:${chatId}`);
    if (conv) conv.unread = false;
    return { ok: true };
  } catch (e: any) {
    handleAuthError(e);
    return { error: e?.message || "mark read failed" };
  }
}

export async function getMessage(chatId: string, messageId: string): Promise<{ message?: any; error?: string }> {
  if (!client || status !== "connected") return { error: "not connected" };
  try {
    const entity = await client.getEntity(chatId);
    const msgs = await client.getMessages(entity, { ids: [Number(messageId)] });
    const m = (msgs || [])[0];
    if (!m) return { error: "not found" };
    const normalized = {
      id: String(m.id),
      text: m.message || "",
      date: new Date((m.date || Date.now() / 1000) * 1000).toISOString(),
      fromId: String(m.senderId?.userId ?? m.senderId?.chatId ?? m.senderId?.channelId ?? chatId),
      out: !!m.out,
    };
    const conv = getOrCreateConversation("telegram-personal", chatId, chatId);
    const exists = getMessages("telegram-personal").some((x) => x.metadata?.mid === normalized.id && x.conversationId === conv.id);
    if (!exists) {
      addMessage({
        channel: "telegram-personal",
        senderId: chatId,
        senderName: conv.senderName || chatId,
        text: normalized.text,
        type: "text",
        metadata: { mid: normalized.id },
        direction: normalized.out ? "outgoing" : "incoming",
        timestamp: normalized.date,
        conversationId: conv.id,
      });
    }
    return { message: normalized };
  } catch (e: any) {
    handleAuthError(e);
    return { error: e?.message || "failed" };
  }
}

export function getStatus(): {
  configured: boolean;
  status: string;
  account: any;
  error: string | null;
  qr: { token: string; expires: number } | null;
  qrImage: string | null;
  qrRunning: boolean;
} {
  return {
    configured: isConfigured(),
    status: status === "connecting" && accountInfo ? "connected" : status,
    account: accountInfo,
    error: lastError,
    qr: qrToken,
    qrImage: qrImageDataUrl,
    qrRunning,
  };
}

export async function sendMessage(chatId: string, text: string, replyTo?: string): Promise<{ id?: string; error?: string }> {
  if (!client || status !== "connected") return { error: "not connected" };
  try {
    const entity = await client.getEntity(chatId);
    const params: any = { message: text };
    if (replyTo) params.replyTo = Number(replyTo);
    const result = await client.sendMessage(entity, params);
    return { id: String(result?.id ?? "") };
  } catch (e: any) {
    return { error: e?.message || "send failed" };
  }
}

export async function getDialogs(): Promise<any[]> {
  if (!client || status !== "connected") return [];
  try {
    const dialogs = await client.getDialogs({ limit: 100 });
    return (dialogs || []).map((d: any) => ({
      id: String(d.entity?.id ?? ""),
      name: d.title || d.entity?.username || d.entity?.firstName || String(d.entity?.id ?? ""),
      unreadCount: d.unreadCount ?? 0,
      lastMessage: d.message?.message ?? "",
      lastMessageAt: d.message?.date ? new Date(d.message.date * 1000).toISOString() : null,
    }));
  } catch (e: any) {
    lastError = e?.message || String(e);
    return [];
  }
}