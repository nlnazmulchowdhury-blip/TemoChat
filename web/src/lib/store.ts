// In-memory store for channel connections and messages.
// In production, replace with a real database (Supabase/PostgreSQL).

export interface ChannelConnection {
  connected: boolean;
  account?: string;
  pageId?: string;
  pageAccessToken?: string;
  connectedAt?: string;
}

export interface Message {
  id: string;
  channel: string;
  senderId: string;
  senderName?: string;
  text: string;
  direction: "incoming" | "outgoing";
  timestamp: string;
  conversationId: string;
}

export interface Conversation {
  id: string;
  channel: string;
  senderId: string;
  senderName?: string;
  lastMessage?: string;
  lastMessageAt?: string;
  unread: boolean;
}

// Module-level state (persists within process lifetime)
const channelConnections: Record<string, ChannelConnection> = {
  facebook: { connected: false },
  instagram: { connected: false },
  whatsapp: { connected: false },
};

const messages: Message[] = [];
const conversations: Map<string, Conversation> = new Map();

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
  senderName?: string
): Conversation {
  const key = `${channel}:${senderId}`;
  if (!conversations.has(key)) {
    const conv: Conversation = {
      id: key,
      channel,
      senderId,
      senderName: senderName || senderId,
      unread: true,
    };
    conversations.set(key, conv);
  }
  return conversations.get(key)!;
}

export function addMessage(msg: Omit<Message, "id">): Message {
  const message: Message = {
    ...msg,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  };
  messages.push(message);

  // Update conversation
  const conv = getOrCreateConversation(msg.channel, msg.senderId, msg.senderName);
  conv.lastMessage = msg.text;
  conv.lastMessageAt = msg.timestamp;
  if (msg.direction === "incoming") {
    conv.unread = true;
  }

  // Broadcast to SSE clients
  broadcastMessage("new_message", message);

  return message;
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

export function getConversations(): Conversation[] {
  return Array.from(conversations.values());
}

export function markConversationRead(conversationId: string): void {
  const conv = conversations.get(conversationId);
  if (conv) {
    conv.unread = false;
  }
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
