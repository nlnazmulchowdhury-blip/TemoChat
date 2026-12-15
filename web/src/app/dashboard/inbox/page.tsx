"use client";

import { useState, useEffect, useRef, useCallback } from "react";

const TABS = ["Waiting", "Unread", "Open", "Done"];

interface Conversation {
  id: string;
  channel: string;
  senderId: string;
  senderName?: string;
  lastMessage?: string;
  lastMessageAt?: string;
  unread: boolean;
}

interface Message {
  id: string;
  channel: string;
  senderId: string;
  senderName?: string;
  text: string;
  direction: "incoming" | "outgoing";
  timestamp: string;
  conversationId: string;
}

export default function InboxPage() {
  const [activeTab, setActiveTab] = useState("Open");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConv, setSelectedConv] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState("");
  const eventSourceRef = useRef<EventSource | null>(null);

  // Fetch conversations
  const fetchConversations = useCallback(async () => {
    try {
      const res = await fetch("/api/messages");
      const data = await res.json();
      setConversations(data.conversations || []);
    } catch (error) {
      console.error("Failed to fetch conversations:", error);
    }
  }, []);

  // Fetch messages for selected conversation
  const fetchMessages = useCallback(async (convId: string) => {
    try {
      const res = await fetch(`/api/messages?conversationId=${encodeURIComponent(convId)}`);
      const data = await res.json();
      setMessages(data.messages || []);
    } catch (error) {
      console.error("Failed to fetch messages:", error);
    }
  }, []);

  // Initial load
  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  // Load messages when conversation selected
  useEffect(() => {
    if (selectedConv) {
      fetchMessages(selectedConv);
    }
  }, [selectedConv, fetchMessages]);

  // SSE for realtime updates
  useEffect(() => {
    const es = new EventSource("/api/realtime");
    eventSourceRef.current = es;

    es.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        if (parsed.event === "new_message") {
          const msg = parsed.data as Message;
          // Add to messages if it belongs to selected conversation
          if (msg.conversationId === selectedConv) {
            setMessages((prev) => {
              if (prev.some((m) => m.id === msg.id)) return prev;
              return [...prev, msg];
            });
          }
          // Refresh conversations list
          fetchConversations();
        }
      } catch (e) {
        // Ignore parse errors (heartbeats)
      }
    };

    es.onerror = () => {
      // Reconnect handled by browser automatically
    };

    return () => {
      es.close();
      eventSourceRef.current = null;
    };
  }, [selectedConv, fetchConversations]);

  const handleSend = async () => {
    if (!inputText.trim() || !selectedConv) return;

    const conv = conversations.find((c) => c.id === selectedConv);
    if (!conv) return;

    try {
      await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: conv.channel,
          senderId: conv.senderId,
          senderName: conv.senderName,
          text: inputText,
          conversationId: selectedConv,
        }),
      });
      setInputText("");
    } catch (error) {
      console.error("Failed to send message:", error);
    }
  };

  const selectedConversation = conversations.find((c) => c.id === selectedConv);

  return (
    <div className="flex h-full">
      {/* Conversation list */}
      <div className="w-80 border-r border-gray-200 bg-white flex flex-col">
        <div className="p-3 border-b border-gray-200">
          <div className="flex items-center gap-2 mb-3">
            <h1 className="text-lg font-bold text-gray-900">Inbox</h1>
            <span className="text-xs text-gray-400">{conversations.length} conversations</span>
          </div>
          <div className="flex gap-1 mb-3">
            {TABS.map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-3 py-1 text-xs rounded-full transition-colors ${
                  activeTab === tab
                    ? "bg-primary text-primary-foreground"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
          <input
            type="text"
            placeholder="Search conversations..."
            className="w-full px-3 py-1.5 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>
        <div className="flex-1 overflow-y-auto">
          {conversations.length === 0 ? (
            <div className="p-4 text-center text-sm text-gray-400">
              No conversations yet. Messages from connected channels will appear here.
            </div>
          ) : (
            conversations.map((conv) => (
              <button
                key={conv.id}
                onClick={() => setSelectedConv(conv.id)}
                className={`w-full text-left p-3 border-b border-gray-100 hover:bg-gray-50 transition-colors ${
                  selectedConv === conv.id ? "bg-accent" : ""
                }`}
              >
                <div className="flex items-start gap-2">
                  <div className="w-8 h-8 rounded-full bg-accent flex items-center justify-center text-primary text-xs font-bold flex-shrink-0">
                    {(conv.senderName || "?").charAt(0)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-gray-900 truncate">
                        {conv.senderName || conv.senderId}
                      </p>
                      <span className="text-xs text-gray-400">
                        {conv.lastMessageAt
                          ? new Date(conv.lastMessageAt).toLocaleTimeString()
                          : ""}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 truncate">{conv.lastMessage}</p>
                    <div className="flex gap-1 mt-1">
                      <span className="text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded">
                        {conv.channel}
                      </span>
                      {conv.unread && (
                        <span className="text-xs bg-accent text-primary px-1.5 py-0.5 rounded">
                          Unread
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Chat view */}
      <div className="flex-1 flex flex-col bg-white">
        {selectedConversation ? (
          <>
            <div className="p-3 border-b border-gray-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-gray-900">
                  {selectedConversation.senderName || selectedConversation.senderId}
                </h2>
                <p className="text-xs text-gray-500">
                  {selectedConversation.channel} · {selectedConversation.senderId}
                </p>
              </div>
              <div className="flex gap-2">
                <button className="text-xs px-3 py-1.5 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200">
                  AI or Person
                </button>
                <button className="text-xs px-3 py-1.5 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200">
                  More
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.direction === "outgoing" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`rounded-lg px-3 py-2 max-w-xs text-sm ${
                      msg.direction === "outgoing"
                        ? "bg-primary text-primary-foreground"
                        : "bg-gray-100 text-gray-900"
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}
            </div>
            <div className="p-3 border-t border-gray-200">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSend()}
                  placeholder="Type a message..."
                  className="flex-1 px-3 py-2 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                />
                <button
                  onClick={handleSend}
                  className="px-4 py-2 bg-primary text-primary-foreground text-sm rounded-md hover:bg-primary/90"
                >
                  Send
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-gray-400">
            Select a conversation
          </div>
        )}
      </div>

      {/* Customer detail panel */}
      <div className="w-72 border-l border-gray-200 bg-white p-4 overflow-y-auto">
        <h3 className="text-sm font-semibold text-gray-900 mb-3">Customer details</h3>
        {selectedConversation ? (
          <div className="space-y-3">
            <div>
              <p className="text-xs text-gray-500">Name</p>
              <p className="text-sm text-gray-900">{selectedConversation.senderName || "Unknown"}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Channel</p>
              <p className="text-sm text-gray-900">{selectedConversation.channel}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Sender ID</p>
              <p className="text-sm text-gray-900 break-all">{selectedConversation.senderId}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Team note</p>
              <textarea
                className="w-full text-sm border border-gray-200 rounded-md p-2 mt-1"
                rows={2}
                placeholder="Add a note..."
              />
            </div>
          </div>
        ) : (
          <p className="text-sm text-gray-400">Select a conversation to see details.</p>
        )}
      </div>
    </div>
  );
}
