// In-memory store for channel connections, messages, and audio files.
// In production, replace with a real database (Supabase/PostgreSQL).

export interface MessageAttachment {
  type: "image" | "audio" | "video" | "file" | "sticker" | "location" | "template";
  url?: string;
  mimeType?: string;
  fileName?: string;
  latitude?: number;
  longitude?: number;
  payload?: any;
}

export interface Message {
  id: string;
  channel: string;
  senderId: string;
  senderName?: string;
  text?: string;
  type?:
    | "text"
    | "audio"
    | "image"
    | "video"
    | "file"
    | "sticker"
    | "location"
    | "postback"
    | "reaction"
    | "quick_reply";
  attachments?: MessageAttachment[];
  metadata?: Record<string, any>;
  direction: "incoming" | "outgoing";
  timestamp: string;
  conversationId: string;
}

export type ConversationStatus = "open" | "resolved" | "expired";

export interface Conversation {
  id: string;
  channel: string;
  senderId: string;
  senderName?: string;
  profilePic?: string;
  lastMessage?: string;
  lastMessageAt?: string;
  unread: boolean;
  status?: ConversationStatus;
  assignedTo?: string;
  chatType?: string;
  onlineStatus?: string;
  pinned?: boolean;
  archived?: boolean;
}

// Module-level state (persists within process lifetime)
const channelConnections: Record<string, ChannelConnection> = {
  facebook: { connected: false },
  instagram: { connected: false },
  whatsapp: { connected: false },
  telegram: { connected: false },
  "telegram-personal": { connected: false },
};

export interface ChannelConnection {
  connected: boolean;
  account?: string;
  pageId?: string;
  pageAccessToken?: string;
  connectedAt?: string;
}

// Auto-connect Facebook if env vars are present
const FB_PAGE_ID = process.env.FACEBOOK_PAGE_ID;
const FB_PAGE_TOKEN = process.env.FACEBOOK_PAGE_ACCESS_TOKEN;
if (FB_PAGE_ID && FB_PAGE_TOKEN) {
  channelConnections.facebook = {
    connected: true,
    account: FB_PAGE_ID,
    pageId: FB_PAGE_ID,
    pageAccessToken: FB_PAGE_TOKEN,
    connectedAt: new Date().toISOString(),
  };
  channelConnections.instagram = {
    connected: true,
    account: FB_PAGE_ID,
    pageId: FB_PAGE_ID,
    pageAccessToken: FB_PAGE_TOKEN,
    connectedAt: new Date().toISOString(),
  };
}

const WA_PHONE_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;
const WA_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;
if (WA_PHONE_ID && WA_TOKEN) {
  channelConnections.whatsapp = {
    connected: true,
    account: WA_PHONE_ID,
    pageId: WA_PHONE_ID,
    pageAccessToken: WA_TOKEN,
    connectedAt: new Date().toISOString(),
  };
}

const TG_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
if (TG_BOT_TOKEN) {
  channelConnections.telegram = {
    connected: true,
    account: "bot",
    pageAccessToken: TG_BOT_TOKEN,
    connectedAt: new Date().toISOString(),
  };
}

const messages: Message[] = [];
const conversations: Map<string, Conversation> = new Map();

// In-memory audio file store for voice messages
const audioFiles: Map<string, { data: Buffer; mimeType: string; createdAt: string }> = new Map();

// SSE clients for realtime broadcasting
const sseClients: Set<(data: string) => void> = new Set();

export function getChannelState(channel: string): ChannelConnection {
  return channelConnections[channel] || { connected: false };
}

export function getAllChannelStates(): Record<string, ChannelConnection> {
  return { ...channelConnections };
}

export function connectChannel(
  channel: string,
  account: string,
  pageId?: string,
  pageAccessToken?: string
): void {
  channelConnections[channel] = {
    connected: true,
    account,
    pageId,
    pageAccessToken,
    connectedAt: new Date().toISOString(),
  };
}

export function disconnectChannel(channel: string): void {
  channelConnections[channel] = { connected: false };
}

export function getOrCreateConversation(
  channel: string,
  senderId: string,
  senderName?: string,
  profilePic?: string
): Conversation {
  const key = `${channel}:${senderId}`;
  if (!conversations.has(key)) {
    const conv: Conversation = {
      id: key,
      channel,
      senderId,
      senderName: senderName || senderId,
      profilePic,
      unread: true,
      status: "open",
    };
    conversations.set(key, conv);
  } else if (profilePic || senderName) {
    const conv = conversations.get(key)!;
    if (profilePic && conv.profilePic !== profilePic) conv.profilePic = profilePic;
    if (senderName && conv.senderName !== senderName) conv.senderName = senderName;
  }
  return conversations.get(key)!;
}

export function addMessage(msg: Omit<Message, "id">): Message {
  // Dedup by platform message id (mid / messageId) so the same message is not
  // stored twice when it arrives via both webhook and periodic sync.
  const platformId = msg.metadata?.mid || msg.metadata?.messageId;
  if (platformId) {
    const existing = messages.find(
      (m) => m.metadata?.mid === platformId || m.metadata?.messageId === platformId
    );
    if (existing) {
      return existing;
    }
  }

  const message: Message = {
    ...msg,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  };
  messages.push(message);

  // Update conversation
  const conv = getOrCreateConversation(msg.channel, msg.senderId, msg.senderName);
  const lastMsgText =
    msg.text ||
    (msg.type === "audio"
      ? "🎤 Voice message"
      : msg.type === "image"
      ? "📷 Image"
      : msg.type === "video"
      ? "🎥 Video"
      : msg.type === "file"
      ? "📎 File"
      : msg.type === "sticker"
      ? "😀 Sticker"
      : msg.type === "location"
      ? "📍 Location"
      : msg.type === "postback"
      ? `🔘 ${msg.metadata?.title || "Button tap"}`
      : msg.type === "reaction"
      ? `${msg.metadata?.emoji || "👍"} Reaction`
      : "New message");
  conv.lastMessage = lastMsgText;
  conv.lastMessageAt = msg.timestamp;
  if (msg.direction === "incoming") {
    conv.unread = true;
  }

  // Broadcast to SSE clients
  broadcastMessage("new_message", message);
  broadcastMessage("conversation_updated", conv);

  return message;
}

// Track which inbound messages have already triggered an AI auto-reply (prevents duplicates across webhook + sync)
const repliedMessageIds: Set<string> = new Set();
export function hasAiReplied(messageId: string): boolean {
  return repliedMessageIds.has(messageId);
}
export function markAiReplied(messageId: string): void {
  repliedMessageIds.add(messageId);
}

export function getMessages(channel?: string, conversationId?: string): Message[] {
  let result = [...messages];
  if (channel) {
    result = result.filter((m) => m.channel === channel);
  }
  if (conversationId) {
    result = result.filter((m) => m.conversationId === conversationId);
  }
  return result;
}

export function removeMessage(id: string): void {
  const idx = messages.findIndex((m) => m.id === id);
  if (idx !== -1) {
    const removed = messages.splice(idx, 1)[0];
    broadcastMessage("message_deleted", { id });
  }
}

export function getMessageById(id: string): Message | undefined {
  return messages.find((m) => m.id === id);
}

export function updateMessage(id: string, patch: Partial<Message>): Message | undefined {
  const idx = messages.findIndex((m) => m.id === id);
  if (idx === -1) return undefined;
  const updated = { ...messages[idx], ...patch };
  messages[idx] = updated;
  broadcastMessage("message_updated", updated);
  return updated;
}

export function getConversations(channel?: string): Conversation[] {
  const all = Array.from(conversations.values());
  if (!channel || channel === "all") return all;
  return all.filter((c) => c.channel === channel);
}

export function markConversationRead(conversationId: string): void {
  const conv = conversations.get(conversationId);
  if (conv) {
    conv.unread = false;
  }
}

export function updateConversation(
  conversationId: string,
  patch: Partial<Pick<Conversation, "status" | "assignedTo" | "unread">>
): Conversation | undefined {
  const conv = conversations.get(conversationId);
  if (!conv) return undefined;
  if (patch.status !== undefined) conv.status = patch.status;
  if (patch.assignedTo !== undefined) conv.assignedTo = patch.assignedTo;
  if (patch.unread !== undefined) conv.unread = patch.unread;
  broadcastMessage("conversation_updated", conv);
  return conv;
}

// Audio file storage for voice messages
export function storeAudioFile(id: string, data: Buffer, mimeType: string): void {
  audioFiles.set(id, { data, mimeType, createdAt: new Date().toISOString() });
}

export function getAudioFile(id: string): { data: Buffer; mimeType: string } | undefined {
  return audioFiles.get(id);
}

export function listAudioFiles(): string[] {
  return Array.from(audioFiles.keys());
}

// SSE client management
export function addSSEClient(callback: (data: string) => void): void {
  sseClients.add(callback);
}

export function removeSSEClient(callback: (data: string) => void): void {
  sseClients.delete(callback);
}

export function broadcastMessage(event: string, data: unknown): void {
  const payload = JSON.stringify({ event, data, timestamp: new Date().toISOString() });
  for (const client of sseClients) {
    try {
      client(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}