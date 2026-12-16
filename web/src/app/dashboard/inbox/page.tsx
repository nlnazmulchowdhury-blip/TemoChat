"use client";

import { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import { EMOJI_GROUPS } from "@/lib/emoji-data";

function EmojiPanel({
  onPick,
  className = "",
}: {
  onPick: (emoji: string) => void;
  className?: string;
}) {
  const [groupIndex, setGroupIndex] = useState(0);
  const group = EMOJI_GROUPS[groupIndex];
  return (
    <div className={className}>
      <div className="flex items-center gap-0.5 border-b border-gray-100 pb-1.5 mb-1.5">
        {EMOJI_GROUPS.map((g, i) => (
          <button
            key={g.name}
            type="button"
            title={g.name}
            onClick={() => setGroupIndex(i)}
            className={`flex-1 h-7 rounded-md text-base leading-none flex items-center justify-center hover:bg-gray-100 ${
              i === groupIndex ? "bg-gray-100" : "opacity-60"
            }`}
          >
            {g.icon}
          </button>
        ))}
      </div>
      <div className="max-h-56 overflow-y-auto grid grid-cols-8 gap-0.5">
        {group.emojis.map((em) => (
          <button
            key={em}
            type="button"
            onClick={() => onPick(em)}
            className="text-lg leading-none hover:bg-gray-100 rounded p-1 flex items-center justify-center"
          >
            {em}
          </button>
        ))}
      </div>
    </div>
  );
}

const TABS = ["All", "Open", "Resolved", "Expired"];

interface Attachment {
  type: string;
  url?: string;
  mimeType?: string;
  fileName?: string;
  latitude?: number;
  longitude?: number;
  payload?: any;
}

interface Conversation {
  id: string;
  channel: string;
  senderId: string;
  senderName?: string;
  profilePic?: string;
  lastMessage?: string;
  lastMessageAt?: string;
  unread: boolean;
  status?: "open" | "resolved" | "expired";
  assignedTo?: string;
}

interface Message {
  id: string;
  channel: string;
  senderId: string;
  senderName?: string;
  text?: string;
  type?: string;
  attachments?: Attachment[];
  metadata?: Record<string, any>;
  direction: "incoming" | "outgoing";
  timestamp: string;
  conversationId: string;
}

function Avatar({
  src,
  name,
  size = "w-9 h-9",
  textSize = "text-sm",
  className = "",
}: {
  src?: string;
  name?: string;
  size?: string;
  textSize?: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const initial = (name || "?").trim().charAt(0).toUpperCase() || "?";
  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name || "Customer"}
        referrerPolicy="no-referrer"
        className={`${size} rounded-full object-cover ${className}`}
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <div
      className={`${size} rounded-full bg-gray-200 flex items-center justify-center text-gray-700 font-bold ${textSize} ${className}`}
    >
      {initial}
    </div>
  );
}

export default function InboxPage() {
  const [activeTab, setActiveTab] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [channelFilter, setChannelFilter] = useState("all");
  const [tgDialogFilter, setTgDialogFilter] = useState("all");
  const [conversations, setConversations] = useState<Conversation[]>([]);

  // Reset selection when platform filter changes
  useEffect(() => {
    setSelectedConv(null);
    setMessages([]);
  }, [channelFilter]);
  const [selectedConv, setSelectedConv] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [isSending, setIsSending] = useState(false);
  const [isAiReplying, setIsAiReplying] = useState(false);
  const [transcribing, setTranscribing] = useState<Record<string, boolean>>({});
  const [transcriptions, setTranscriptions] = useState<Record<string, string>>({});
  const eventSourceRef = useRef<EventSource | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showStickerPicker, setShowStickerPicker] = useState(false);
  const [reactPickerFor, setReactPickerFor] = useState<string | null>(null);
  const [customReactFor, setCustomReactFor] = useState<string | null>(null);
  const [actionMenuFor, setActionMenuFor] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [forwardMsg, setForwardMsg] = useState<Message | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [forwardSent, setForwardSent] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<string | null>(null);
  const REACTIONS = ["❤️", "😆", "😮", "😢", "😡", "👍"];
  const STICKERS = [
    "😀","😂","😍","🥰","😎","🤩","🥳","😢","😡","🤔",
    "👍","👏","🙏","🙌","❤️","🔥","🎉","🎁","⭐","💯",
    "☕","🍕","🌹","🌈","🚀","💪","👋","😴","🤝","✅",
  ];
  const showToast = (text: string) => {
    setToast(text);
    setTimeout(() => setToast((t) => (t === text ? null : t)), 2200);
  };
  // Lazy message rendering: only show the latest page; load older on scroll up.
  const MESSAGE_PAGE_SIZE = 20;
  const [visibleCount, setVisibleCount] = useState(MESSAGE_PAGE_SIZE);
  const [tgOffsetId, setTgOffsetId] = useState<string | null>(null);
  const [tgSearchQuery, setTgSearchQuery] = useState("");
  const [tgSearchResults, setTgSearchResults] = useState<any[]>([]);
  const [tgSearchLoading, setTgSearchLoading] = useState(false);
  const [tgHighlightedId, setTgHighlightedId] = useState<string | null>(null);
  const [tgDisabledActions, setTgDisabledActions] = useState<Record<string, string[]>>({});
  const [tgGlobalQuery, setTgGlobalQuery] = useState("");
  const [tgGlobalResults, setTgGlobalResults] = useState<any[]>([]);
  const [tgGlobalLoading, setTgGlobalLoading] = useState(false);
  const [tgGlobalOpen, setTgGlobalOpen] = useState(false);
  const scrollAdjustRef = useRef<{ prevHeight: number; prevTop: number } | null>(null);

  // Fetch conversations
  const fetchConversations = useCallback(async () => {
    try {
      const url =
        channelFilter && channelFilter !== "all"
          ? `/api/messages?channel=${encodeURIComponent(channelFilter)}`
          : "/api/messages";
      const res = await fetch(url);
      const data = await res.json();
      const next = data.conversations || [];
      setConversations((prev) =>
        JSON.stringify(prev) === JSON.stringify(next) ? prev : next
      );
    } catch (error) {
      console.error("Failed to fetch conversations:", error);
    }
  }, [channelFilter]);

  // Fetch messages for selected conversation
  const fetchMessages = useCallback(async (convId: string) => {
    try {
      const res = await fetch(`/api/messages?conversationId=${encodeURIComponent(convId)}`);
      const data = await res.json();
      const next = data.messages || [];
      setMessages((prev) =>
        JSON.stringify(prev) === JSON.stringify(next) ? prev : next
      );
    } catch (error) {
      console.error("Failed to fetch messages:", error);
    }
  }, []);

  const loadOlderTelegram = useCallback(async () => {
    if (!selectedConv || !tgOffsetId) return;
    const conv = conversations.find((c) => c.id === selectedConv);
    if (conv?.channel !== "telegram-personal") return;
    const chatId = selectedConv.split(":").slice(1).join(":");
    try {
      const res = await fetch(`/api/telegram-personal/messages?chatId=${encodeURIComponent(chatId)}&limit=30&offsetId=${encodeURIComponent(tgOffsetId)}`);
      const data = await res.json();
      await fetchMessages(selectedConv);
      if (data.nextOffsetId) setTgOffsetId(data.nextOffsetId);
      else setTgOffsetId(null);
    } catch (e) {
      console.error("Load older failed", e);
    }
  }, [selectedConv, tgOffsetId, conversations, fetchMessages]);

  // Initial load: pull existing conversations from connected channels, then list them
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await fetch("/api/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
      } catch (e) {
        console.error("Sync failed:", e);
      }
      if (!cancelled) fetchConversations();
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchConversations]);

  // Load messages when conversation selected
  useEffect(() => {
    if (selectedConv) {
      setVisibleCount(MESSAGE_PAGE_SIZE);
      setTgOffsetId(null);
      fetchMessages(selectedConv);
    }
  }, [selectedConv, fetchMessages]);

  useEffect(() => {
    if (!selectedConv || !messages.length) return;
    const conv = conversations.find((c) => c.id === selectedConv);
    if (conv?.channel !== "telegram-personal") return;
    const oldest = messages[0];
    const mid = oldest?.metadata?.mid || oldest?.metadata?.messageId;
    if (mid) setTgOffsetId(String(mid));
  }, [selectedConv, messages, conversations]);

  // Auto-scroll to bottom when switching conversation or when new messages arrive
  const prevMsgCountRef = useRef(0);
  const prevConvRef = useRef<string | null>(null);
  useEffect(() => {
    const convChanged = prevConvRef.current !== selectedConv;
    if (convChanged || messages.length > prevMsgCountRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: convChanged ? "auto" : "smooth" });
    }
    prevConvRef.current = selectedConv;
    prevMsgCountRef.current = messages.length;
  }, [messages, selectedConv]);

  // Keep scroll position when older messages are prepended on scroll up
  useLayoutEffect(() => {
    const adj = scrollAdjustRef.current;
    const c = messagesContainerRef.current;
    if (adj && c) {
      c.scrollTop = c.scrollHeight - adj.prevHeight + adj.prevTop;
      scrollAdjustRef.current = null;
    }
  }, [visibleCount]);

  const loadOlderMessages = useCallback(() => {
    setVisibleCount((prev) => {
      if (prev >= messages.length) return prev;
      const c = messagesContainerRef.current;
      if (c) scrollAdjustRef.current = { prevHeight: c.scrollHeight, prevTop: c.scrollTop };
      return Math.min(messages.length, prev + MESSAGE_PAGE_SIZE);
    });
  }, [messages.length]);

  const handleMessagesScroll = () => {
    const c = messagesContainerRef.current;
    if (!c) return;
    if (c.scrollTop <= 40 && visibleCount < messages.length) {
      loadOlderMessages();
    }
  };

  // Polling fallback so new messages/conversations appear without a manual reload,
  // even if the SSE connection drops. Also re-sync from connected channels so
  // incoming messages are pulled from the platform (not only local store).
  const syncingRef = useRef(false);
  // Light refresh of local state (no sync) keeps UI up to date without heavy re-renders.
  useEffect(() => {
    const id = setInterval(() => {
      fetchConversations();
      if (selectedConv) fetchMessages(selectedConv);
    }, 6000);
    return () => clearInterval(id);
  }, [selectedConv, fetchConversations, fetchMessages]);

  // Heavier platform sync runs less often as a fallback for missed webhooks.
  useEffect(() => {
    const id = setInterval(async () => {
      if (syncingRef.current) return;
      syncingRef.current = true;
      try {
        await fetch("/api/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            channel: channelFilter === "all" ? "all" : channelFilter,
          }),
        });
        fetchConversations();
        if (selectedConv) fetchMessages(selectedConv);
      } catch (e) {
        console.error("Polling sync failed:", e);
      } finally {
        syncingRef.current = false;
      }
    }, 20000);
    return () => clearInterval(id);
  }, [selectedConv, fetchConversations, fetchMessages, channelFilter]);

  // SSE for realtime updates
  useEffect(() => {
    const es = new EventSource("/api/realtime");
    eventSourceRef.current = es;

    es.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        if (parsed.event === "new_message") {
          const msg = parsed.data as Message;
          if (msg.conversationId === selectedConv) {
            setMessages((prev) => {
              if (prev.some((m) => m.id === msg.id || (m.metadata?.mid && m.metadata.mid === msg.metadata?.mid))) return prev;
              return [...prev, msg];
            });
          }
          fetchConversations();
          if (Notification.permission === "granted" && msg.direction === "incoming") {
            try { new Notification("New message", { body: msg.text || "New message" }); } catch {}
          }
        } else if (parsed.event === "message_updated") {
          const updated = parsed.data as Message;
          setMessages((prev) =>
            prev.map((m) => (m.id === updated.id ? updated : m))
          );
        } else if (parsed.event === "message_deleted") {
          const id = parsed.data?.id;
          if (id) setMessages((prev) => prev.filter((m) => m.id !== id));
        } else if (parsed.event === "conversation_updated") {
          const conv = parsed.data as Conversation;
          setConversations((prev) => prev.map((c) => (c.id === conv.id ? conv : c)));
        }
      } catch (e) {
        // Ignore parse errors (heartbeats)
      }
    };

    let reconnectAttempt = 0;
    es.onerror = () => {
      es.close();
      eventSourceRef.current = null;
      const base = 1000;
      const max = 30000;
      const delay = Math.min(max, base * Math.pow(2, reconnectAttempt)) + Math.random() * 1000;
      reconnectAttempt += 1;
      setTimeout(() => {
        if (!eventSourceRef.current) {
          const next = new EventSource("/api/realtime");
          eventSourceRef.current = next;
          next.onopen = () => {
            reconnectAttempt = 0;
            // Background sync on reconnect
            fetch("/api/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ channel: channelFilter === "all" ? "all" : channelFilter }) }).catch(() => {});
            fetchConversations();
            if (selectedConv) fetchMessages(selectedConv);
          };
          next.onmessage = es.onmessage;
          next.onerror = es.onerror;
        }
      }, delay);
    };

    return () => {
      es.close();
      eventSourceRef.current = null;
    };
  }, [selectedConv, fetchConversations]);

  const handleFileUpload = async (file: File) => {
    if (!selectedConv || !file) return;
    const conv = conversations.find((c) => c.id === selectedConv);
    if (!conv) return;

    setIsUploading(true);
    try {
      const reader = new FileReader();
      const base64Promise = new Promise<string>((resolve, reject) => {
        reader.onloadend = () => {
          const res = reader.result as string;
          resolve(res.split(",")[1] || "");
        };
        reader.onerror = () => reject(new Error("read failed"));
        reader.readAsDataURL(file);
      });
      const base64 = await base64Promise;

      const upRes = await fetch("/api/audio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audioBase64: base64, mimeType: file.type }),
      });
      const upData = await upRes.json();
      if (!upData?.url) throw new Error("upload failed");

      const isVideo = file.type.startsWith("video/");
      const isImage = file.type.startsWith("image/");
      const msgType = isVideo ? "video" : isImage ? "image" : "file";

      const sendRes = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: conv.channel,
          senderId: conv.senderId,
          senderName: conv.senderName,
          text: file.name,
          type: msgType,
          conversationId: selectedConv,
          attachments: [{ type: msgType, url: upData.url, mimeType: file.type, fileName: file.name }],
        }),
      });
      const sendData = await sendRes.json();
      if (sendData?.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === sendData.message.id) ? prev : [...prev, sendData.message]
        );
      }
    } catch (error) {
      console.error("File upload failed:", error);
      alert("Upload failed. Please try again.");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSend = async () => {
    if (!inputText.trim() || !selectedConv) return;

    const conv = conversations.find((c) => c.id === selectedConv);
    if (!conv) return;

    setIsSending(true);
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: conv.channel,
          senderId: conv.senderId,
          senderName: conv.senderName,
          text: inputText,
          conversationId: selectedConv,
          replyToMid: replyTo && conv.channel !== "facebook" ? replyTo.metadata?.mid : undefined,
          metadata: replyTo && conv.channel !== "facebook"
            ? {
                replyTo: {
                  id: replyTo.id,
                  text:
                    replyTo.text ||
                    (replyTo.type && replyTo.type !== "text"
                      ? `[${replyTo.type}]`
                      : ""),
                  senderName:
                    replyTo.direction === "outgoing"
                      ? "You"
                      : conv.senderName || conv.senderId,
                },
              }
            : undefined,
        }),
      });
      const data = await res.json();
      if (data?.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message]
        );
      }
      if (data?.warning) {
        showToast(`Message saved, but not delivered: ${data.warning}`);
      }
      setInputText("");
      setReplyTo(null);
    } catch (error) {
      console.error("Failed to send message:", error);
    } finally {
      setIsSending(false);
    }
  };

  // Voice recording
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        const reader = new FileReader();
        reader.onloadend = async () => {
          const base64 = (reader.result as string).split(",")[1];
          await sendVoiceMessage(base64);
        };
        reader.readAsDataURL(audioBlob);

        // Stop all tracks
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);

      recordingTimerRef.current = setInterval(() => {
        setRecordingTime((prev) => prev + 1);
      }, 1000);
    } catch (error) {
      console.error("Failed to start recording:", error);
      alert("Microphone access denied or not available.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }
    }
  };

  const sendVoiceMessage = async (base64Audio: string) => {
    if (!selectedConv) return;
    const conv = conversations.find((c) => c.id === selectedConv);
    if (!conv) return;

    setIsSending(true);
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: conv.channel,
          senderId: conv.senderId,
          senderName: conv.senderName,
          text: "🎤 Voice message",
          type: "audio",
          conversationId: selectedConv,
          audioBase64: base64Audio,
          audioMimeType: "audio/webm",
        }),
      });
      const data = await res.json();
      if (data?.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message]
        );
      }
    } catch (error) {
      console.error("Failed to send voice message:", error);
    } finally {
      setIsSending(false);
      setRecordingTime(0);
    }
  };

  const handleTranscribe = async (msg: Message, attIndex: number) => {
    const att = msg.attachments?.[attIndex];
    if (!att?.url) return;

    setTranscribing((prev) => ({ ...prev, [msg.id]: true }));
    try {
      // Fetch audio as base64
      const audioRes = await fetch(att.url);
      const blob = await audioRes.blob();
      const reader = new FileReader();
      const base64Promise = new Promise<string>((resolve) => {
        reader.onloadend = () => {
          const base64 = (reader.result as string).split(",")[1];
          resolve(base64);
        };
        reader.readAsDataURL(blob);
      });
      const audioBase64 = await base64Promise;

      const res = await fetch("/api/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audioBase64, filename: "voice.webm" }),
      });
      const data = await res.json();
      if (data.text) {
        setTranscriptions((prev) => ({ ...prev, [msg.id]: data.text }));
      }
    } catch (error) {
      console.error("Transcription failed:", error);
    } finally {
      setTranscribing((prev) => ({ ...prev, [msg.id]: false }));
    }
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const handleAiReply = async () => {
    if (!selectedConv || messages.length === 0) return;
    const conv = conversations.find((c) => c.id === selectedConv);
    if (!conv) return;

    // Find last incoming message
    const lastIncoming = [...messages].reverse().find((m) => m.direction === "incoming");
    if (!lastIncoming) return;

    const lastText = lastIncoming.text || (lastIncoming.type === "audio" ? "Voice message" : "");
    if (!lastText) return;

    setIsAiReplying(true);
    try {
      const res = await fetch("/api/ai-reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: selectedConv,
          message: lastText,
          channel: conv.channel,
          senderId: conv.senderId,
          senderName: conv.senderName,
        }),
      });
      const data = await res.json();
      if (data.reply) {
        setInputText(data.reply);
      }
    } catch (error) {
      console.error("AI reply failed:", error);
    } finally {
      setIsAiReplying(false);
    }
  };

  const handleReact = async (msg: Message, emoji: string) => {
    const isSame = msg.metadata?.reaction === emoji;
    setReactPickerFor(null);
    setCustomReactFor(null);
    setActionMenuFor(null);
    try {
      const res = await fetch("/api/messages/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: isSame ? "unreact" : "react",
          messageId: msg.id,
          emoji,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(`Reaction not sent: ${data?.error || "platform error"}`);
        return;
      }
      if (data?.message) {
        setMessages((prev) => prev.map((m) => (m.id === msg.id ? data.message : m)));
      }
    } catch (error) {
      console.error("Reaction failed:", error);
      showToast("Reaction not sent");
    }
  };

  const handleRemoveReaction = async (msg: Message) => {
    setActionMenuFor(null);
    try {
      const res = await fetch("/api/messages/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "unreact", messageId: msg.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(`Could not remove reaction: ${data?.error || "platform error"}`);
        return;
      }
      if (data?.message) {
        setMessages((prev) => prev.map((m) => (m.id === msg.id ? data.message : m)));
      }
    } catch (error) {
      console.error("Remove reaction failed:", error);
      showToast("Could not remove reaction");
    }
  };

  const handleReport = async (msg: Message) => {
    setActionMenuFor(null);
    try {
      await fetch("/api/messages/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "report", messageId: msg.id }),
      });
      showToast("Message reported");
    } catch (error) {
      console.error("Report failed:", error);
    }
  };

  const handleReply = (msg: Message) => {
    setActionMenuFor(null);
    setReplyTo(msg);
    inputRef.current?.focus();
  };

  const handleForwardSend = async (target: Conversation) => {
    if (!forwardMsg) return;
    setForwardSent((prev) => ({ ...prev, [target.id]: true }));
    try {
      await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: target.channel,
          senderId: target.senderId,
          senderName: target.senderName,
          text: forwardMsg.text,
          type: forwardMsg.type || "text",
          conversationId: target.id,
          attachments: forwardMsg.attachments,
          metadata: { forwarded: true },
        }),
      });
      showToast("Message forwarded");
      fetchConversations();
      if (target.id === selectedConv) fetchMessages(target.id);
      setTimeout(() => {
        setForwardMsg(null);
        setForwardSent({});
      }, 700);
    } catch (error) {
      console.error("Forward failed:", error);
      setForwardSent((prev) => ({ ...prev, [target.id]: false }));
    }
  };

  const handleTgEditSave = async (msg: Message, newText: string) => {
    if (!newText.trim()) return;
    setEditingText(newText);
    const conv = conversations.find((c) => c.id === selectedConv);
    if (!conv || conv.channel !== "telegram-personal") return;
    const chatId = conv.senderId;
    const mid = msg.metadata?.mid || msg.metadata?.messageId;
    if (!mid) return;
    try {
      const res = await fetch("/api/telegram-personal/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "edit", chatId, messageId: mid, text: newText }),
      });
      const data = await res.json();
      if (!res.ok || data?.error) {
        const msgErr = data?.error || "Edit failed";
        if (/right|permission|admin/i.test(msgErr)) {
          setTgDisabledActions((prev) => ({ ...prev, [msg.id]: [...(prev[msg.id] || []), "edit"] }));
        }
        alert(msgErr);
        return;
      }
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, text: newText, metadata: { ...(m.metadata || {}), edited: true } } : m)));
      setEditingMsgId(null);
      setEditingText("");
      showToast("Message edited");
    } catch (e) {
      console.error("Edit failed", e);
      alert("Edit failed");
    }
  };

  const handleTgDelete = async (msg: Message) => {
    const conv = conversations.find((c) => c.id === selectedConv);
    if (!conv || conv.channel !== "telegram-personal") return;
    const chatId = conv.senderId;
    const mid = msg.metadata?.mid || msg.metadata?.messageId;
    if (!mid) return;
    try {
      const res = await fetch("/api/telegram-personal/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", chatId, messageIds: [mid] }),
      });
      const data = await res.json();
      if (!res.ok || data?.error) {
        const msgErr = data?.error || "Delete failed";
        if (/right|permission|admin/i.test(msgErr)) {
          setTgDisabledActions((prev) => ({ ...prev, [msg.id]: [...(prev[msg.id] || []), "delete"] }));
        }
        alert(msgErr);
        return;
      }
      setMessages((prev) => prev.filter((m) => m.id !== msg.id));
      showToast("Message deleted");
    } catch (e) {
      console.error("Delete failed", e);
      alert("Delete failed");
    }
  };

  const handleTgPin = async (msg: Message, unpin = false) => {
    const conv = conversations.find((c) => c.id === selectedConv);
    if (!conv || conv.channel !== "telegram-personal") return;
    const chatId = conv.senderId;
    const mid = msg.metadata?.mid || msg.metadata?.messageId;
    if (!mid) return;
    try {
      const res = await fetch("/api/telegram-personal/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: unpin ? "unpin" : "pin", chatId, messageId: mid }),
      });
      const data = await res.json();
      if (!res.ok || data?.error) {
        const msgErr = data?.error || "Pin failed";
        if (/right|permission|admin/i.test(msgErr)) {
          setTgDisabledActions((prev) => ({ ...prev, [msg.id]: [...(prev[msg.id] || []), "pin"] }));
        }
        alert(msgErr);
        return;
      }
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, metadata: { ...(m.metadata || {}), pinned: !unpin } } : m))
      );
      showToast(unpin ? "Unpinned" : "Pinned");
    } catch (e) {
      console.error("Pin failed", e);
      alert("Pin failed");
    }
  };

  const handleTgGlobalSearch = async (query: string) => {
    if (!query.trim()) {
      setTgGlobalResults([]);
      return;
    }
    setTgGlobalLoading(true);
    try {
      const res = await fetch(`/api/telegram-personal/search?q=${encodeURIComponent(query)}`);
      const data = await res.json();
      setTgGlobalResults(Array.isArray(data.messages) ? data.messages : []);
    } catch (e) {
      console.error("Global search failed", e);
      setTgGlobalResults([]);
    } finally {
      setTgGlobalLoading(false);
    }
  };

  const handleTgGlobalJump = async (result: any) => {
    if (!result.chatId) return;
    const convId = `telegram-personal:${result.chatId}`;
    setSelectedConv(convId);
    await fetchMessages(convId);
    setTgHighlightedId(String(result.id));
    setTimeout(() => {
      const el = document.getElementById(`tg-msg-${result.id}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => setTgHighlightedId(null), 2000);
    }, 100);
  };

  const handleTgSearch = async (query: string) => {
    const conv = conversations.find((c) => c.id === selectedConv);
    if (!conv || conv.channel !== "telegram-personal") return;
    const chatId = conv.senderId;
    setTgSearchQuery(query);
    if (!query.trim()) {
      setTgSearchResults([]);
      return;
    }
    setTgSearchLoading(true);
    try {
      const res = await fetch(`/api/telegram-personal/search?chatId=${encodeURIComponent(chatId)}&q=${encodeURIComponent(query)}`);
      const data = await res.json();
      setTgSearchResults(Array.isArray(data.messages) ? data.messages : []);
    } catch (e) {
      console.error("Search failed", e);
      setTgSearchResults([]);
    } finally {
      setTgSearchLoading(false);
    }
  };

  const handleTgSearchJump = async (result: any) => {
    if (!selectedConv) return;
    const conv = conversations.find((c) => c.id === selectedConv);
    if (!conv || conv.channel !== "telegram-personal") return;
    const chatId = conv.senderId;
    try {
      await fetch(`/api/telegram-personal/message?chatId=${encodeURIComponent(chatId)}&id=${encodeURIComponent(result.id)}`);
      await fetchMessages(selectedConv);
      setTgHighlightedId(String(result.id));
      setTimeout(() => {
        const el = document.getElementById(`tg-msg-${result.id}`);
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        setTimeout(() => setTgHighlightedId(null), 2000);
      }, 100);
    } catch (e) {
      console.error("Jump failed", e);
    }
  };

  const updateConvStatus = useCallback(async (convId: string, status: "open" | "resolved" | "expired") => {
    try {
      await fetch("/api/conversations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: convId, status }),
      });
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, status } : c))
      );
    } catch (e) {
      console.error("Status update failed", e);
    }
  }, []);

  const selectedConversation = conversations.find((c) => c.id === selectedConv);

  const filteredConversations = conversations
    .filter((c) => {
      const q = searchQuery.trim().toLowerCase();
      if (q && !((c.senderName || "").toLowerCase().includes(q) || c.senderId.toLowerCase().includes(q))) return false;
      const st = c.status || "open";
      if (activeTab === "Open") return st === "open";
      if (activeTab === "Resolved") return st === "resolved";
      if (activeTab === "Expired") return st === "expired";
      if (channelFilter === "telegram-personal" && tgDialogFilter !== "all") {
        const ct = (c as any).chatType || "private";
        const pinned = !!(c as any).pinned;
        const archived = !!(c as any).archived;
        const saved = ct === "saved";
        if (tgDialogFilter === "private") return ct === "private" && !archived;
        if (tgDialogFilter === "group") return ct === "group" && !archived;
        if (tgDialogFilter === "supergroup") return ct === "supergroup" && !archived;
        if (tgDialogFilter === "channel") return ct === "channel" && !archived;
        if (tgDialogFilter === "archived") return archived;
        if (tgDialogFilter === "pinned") return pinned;
        if (tgDialogFilter === "saved") return saved;
      }
      return true;
    })
    .sort((a, b) => {
      const ta = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
      const tb = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
      return tb - ta;
    });

  const formatListTime = (iso?: string) => {
    if (!iso) return "";
    const d = new Date(iso);
    const diff = Date.now() - d.getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "now";
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h`;
    const days = Math.floor(hrs / 24);
    if (days < 7) return `${days}d`;
    return d.toLocaleDateString([], { day: "numeric", month: "short" });
  };

  // Render message content based on type
  const renderMessageContent = (msg: Message) => {
    let type = msg.type || "text";
    const firstAtt = msg.attachments?.[0];
    if (firstAtt) {
      const mt = firstAtt.mimeType || "";
      if (type === "file") {
        if (firstAtt.type === "image" || mt.startsWith("image/")) type = "image";
        else if (firstAtt.type === "video" || mt.startsWith("video/")) type = "video";
        else if (firstAtt.type === "audio" || mt.startsWith("audio/")) type = "audio";
      }
    }
    const isGenericAttachmentText =
      !msg.text || msg.text === "Attachment" || msg.text === "📎 Attachment";

    switch (type) {
      case "audio":
        return (
          <div className="space-y-1">
            {msg.text && msg.text !== "🎤 Voice message" && (
              <p className="text-sm mb-1">{msg.text}</p>
            )}
            {msg.attachments?.map((att, i) => (
              <div key={i} className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-lg">🎤</span>
                  {att.url ? (
                    <audio controls className="max-w-full" style={{ height: "32px" }}>
                      <source src={att.url} type={att.mimeType || "audio/webm"} />
                      Your browser does not support audio.
                    </audio>
                  ) : (
                    <span className="text-xs opacity-70">Voice message</span>
                  )}
                </div>
                {att.url && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleTranscribe(msg, i)}
                      disabled={transcribing[msg.id]}
                      className="text-xs px-2 py-1 bg-black/10 rounded hover:bg-black/20 disabled:opacity-50"
                    >
                      {transcribing[msg.id] ? "Transcribing..." : "📝 Transcribe"}
                    </button>
                  </div>
                )}
                {transcriptions[msg.id] && (
                  <div className="text-xs italic opacity-80 bg-black/5 rounded px-2 py-1">
                    📝 {transcriptions[msg.id]}
                  </div>
                )}
              </div>
            ))}
            {!msg.attachments?.length && (
              <div className="flex items-center gap-2">
                <span className="text-lg">🎤</span>
                <span className="text-xs opacity-70">Voice message</span>
              </div>
            )}
          </div>
        );

      case "image":
      case "sticker":
        return (
          <div className="space-y-1">
            {msg.text && !isGenericAttachmentText && (
              <p className="text-sm mb-1">{msg.text}</p>
            )}
            <div className="flex flex-wrap gap-2">
              {msg.attachments?.map((att, i) => (
                <div key={i}>
                  {att.url ? (
                    <a href={att.url} target="_blank" rel="noopener noreferrer">
                      <img
                        src={att.url}
                        alt={type === "sticker" ? "Sticker" : "Image"}
                        className={`rounded-lg max-w-[200px] max-h-[200px] object-cover ${
                          type === "sticker" ? "w-24 h-24" : ""
                        }`}
                        onError={(e) => {
                          const img = e.target as HTMLImageElement;
                          img.style.display = "none";
                          const fallback = img.nextElementSibling as HTMLElement | null;
                          if (fallback) fallback.style.display = "flex";
                        }}
                      />
                      <div
                        className="hidden w-24 h-24 bg-gray-200 rounded-lg items-center justify-center text-gray-400 text-xs"
                        style={{ display: "none" }}
                      >
                        Image unavailable
                      </div>
                    </a>
                  ) : (
                    <div className="w-24 h-24 bg-gray-200 rounded-lg flex items-center justify-center text-gray-400 text-xs">
                      {type === "sticker" ? "😀" : "📷"}
                    </div>
                  )}
                </div>
              ))}
            </div>
            {type === "sticker" && !msg.attachments?.length && (
              <span className="text-2xl">😀</span>
            )}
          </div>
        );

      case "video":
        return (
          <div className="space-y-1">
            {msg.text && !isGenericAttachmentText && (
              <p className="text-sm mb-1">{msg.text}</p>
            )}
            <div className="flex flex-wrap gap-2">
              {msg.attachments?.map((att, i) => (
                <div key={i}>
                  {att.url ? (
                    <video
                      controls
                      className="rounded-lg max-w-[240px] max-h-[240px]"
                      style={{ maxHeight: "240px" }}
                    >
                      <source src={att.url} type={att.mimeType || "video/mp4"} />
                      Your browser does not support video.
                    </video>
                  ) : (
                    <div className="w-32 h-24 bg-gray-200 rounded-lg flex items-center justify-center text-gray-400 text-xs">
                      🎥
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        );

      case "file":
        return (
          <div className="space-y-1">
            {msg.text && msg.text !== "Document" && !isGenericAttachmentText && (
              <p className="text-sm mb-1">{msg.text}</p>
            )}
            <div className="flex flex-wrap gap-2">
              {msg.attachments?.map((att, i) => (
                <div key={i} className="flex items-center gap-2 bg-black/10 rounded px-2 py-1">
                  <span>📎</span>
                  {att.url ? (
                    <a
                      href={att.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs underline"
                    >
                      {att.fileName || "Download file"}
                    </a>
                  ) : (
                    <span className="text-xs opacity-70">{att.fileName || "File"}</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        );

      case "location":
        return (
          <div className="space-y-1">
            {msg.text && (
              <p className="text-sm mb-1">{msg.text}</p>
            )}
            {msg.attachments?.map((att, i) => (
              <div key={i}>
                {att.latitude && att.longitude ? (
                  <a
                    href={`https://maps.google.com/?q=${att.latitude},${att.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 text-xs underline"
                  >
                    <span>📍</span>
                    Open in Maps ({att.latitude.toFixed(4)}, {att.longitude.toFixed(4)})
                  </a>
                ) : (
                  <span className="text-xs opacity-70">📍 Location</span>
                )}
              </div>
            ))}
          </div>
        );

      case "postback":
        return (
          <div className="flex items-center gap-2">
            <span>🔘</span>
            <span className="text-sm italic">{msg.text || msg.metadata?.title || "Button tapped"}</span>
          </div>
        );

      case "reaction":
        return (
          <div className="flex items-center gap-2">
            <span className="text-lg">{msg.metadata?.emoji || "👍"}</span>
            <span className="text-sm italic opacity-70">
              {msg.metadata?.action === "unreact" ? "Removed reaction" : "Reacted"}
            </span>
          </div>
        );

      case "quick_reply":
        return (
          <div className="space-y-1">
            {msg.text && <p className="text-sm">{msg.text}</p>}
            {msg.metadata?.payload && (
              <div className="text-xs opacity-70 italic">
                Quick reply: {msg.metadata.payload}
              </div>
            )}
          </div>
        );

      case "text":
      default:
        return <p className="text-sm">{msg.text || ""}</p>;
    }
  };

  return (
    <div className="flex h-full bg-gray-50">
      {/* Conversation list */}
      <div className="w-80 border-r border-gray-200 bg-white flex flex-col">
        <div className="px-4 pt-4 pb-1">
          <div className="flex items-center justify-between mb-3">
            <h1 className="text-2xl font-bold text-gray-900">Inbox</h1>
            <div className="flex items-center gap-2">
              <button
                onClick={async () => {
                  try {
                    await fetch("/api/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ channel: channelFilter === "all" ? "all" : channelFilter }) });
                    fetchConversations();
                  } catch (e) {
                    console.error(e);
                  }
                }}
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-700"
                title="Sync messages"
              >
                <i className="bi bi-arrow-repeat"></i>
              </button>
              <button
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-700"
                title="New message"
              >
                <i className="bi bi-pencil-square"></i>
              </button>
            </div>
          </div>
          <div className="relative mb-3">
            <i className="bi bi-search absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-sm"></i>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Messenger"
              className="w-full pl-9 pr-3 py-2 text-sm bg-gray-100 rounded-full placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[#0084ff]"
            />
          </div>
          <div className="flex items-center gap-1.5 pb-2 overflow-x-auto">
            {TABS.map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-3.5 py-1.5 text-sm font-medium rounded-full whitespace-nowrap transition-colors border ${
                  activeTab === tab
                    ? "bg-gray-100 text-purple-600 border-gray-200"
                    : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
        {channelFilter === "telegram-personal" && (
          <div className="px-2 pb-2">
            <button
              type="button"
              onClick={() => setTgGlobalOpen((v) => !v)}
              className="text-xs text-gray-600 bg-gray-100 rounded-full px-3 py-1.5"
            >
              {tgGlobalOpen ? "Hide global search" : "Global search"}
            </button>
            {tgGlobalOpen && (
              <div className="mt-2 space-y-2">
                <input
                  type="text"
                  value={tgGlobalQuery}
                  onChange={(e) => setTgGlobalQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleTgGlobalSearch(tgGlobalQuery);
                  }}
                  placeholder="Search all dialogs..."
                  className="w-full px-3 py-1.5 text-xs bg-gray-100 rounded-full focus:outline-none focus:ring-2 focus:ring-[#0084ff]"
                />
                {tgGlobalLoading && <div className="text-xs text-gray-400">Searching...</div>}
                {!tgGlobalLoading && tgGlobalResults.length > 0 && (
                  <div className="max-h-48 overflow-y-auto rounded-lg border border-gray-200 bg-white">
                    {tgGlobalResults.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => handleTgGlobalJump(r)}
                        className="w-full text-left px-3 py-2 hover:bg-gray-50 border-b border-gray-100 last:border-b-0"
                      >
                        <div className="text-xs text-gray-500">Chat {r.chatId} · {new Date(r.date).toLocaleString()}</div>
                        <div className="text-sm text-gray-800 truncate">{r.text || "(media)"}</div>
                      </button>
                    ))}
                  </div>
                )}
                {!tgGlobalLoading && tgGlobalQuery.trim() && tgGlobalResults.length === 0 && (
                  <div className="text-xs text-gray-400">No results</div>
                )}
              </div>
            )}
          </div>
        )}
        <div className="flex-1 overflow-y-auto px-2 pb-3">
          <div className="px-2 pb-2 flex items-center gap-2">
            <select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              className="text-xs text-gray-600 bg-gray-100 rounded-full px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#0084ff]"
            >
              <option value="all">All channels</option>
              <option value="facebook">Messenger</option>
              <option value="instagram">Instagram</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="telegram">Telegram</option>
              <option value="telegram-personal">Telegram Personal</option>
            </select>
            {channelFilter === "telegram-personal" && (
              <select
                value={tgDialogFilter}
                onChange={(e) => setTgDialogFilter(e.target.value)}
                className="text-xs text-gray-600 bg-gray-100 rounded-full px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#0084ff]"
              >
                <option value="all">All dialogs</option>
                <option value="private">Private</option>
                <option value="group">Groups</option>
                <option value="supergroup">Supergroups</option>
                <option value="channel">Channels</option>
                <option value="archived">Archived</option>
                <option value="pinned">Pinned</option>
                <option value="saved">Saved Messages</option>
              </select>
            )}
          </div>
          <div className="px-3 py-2 flex items-center gap-1.5 text-sm font-semibold text-gray-700">
            <i className="bi bi-caret-down-fill text-[10px] text-gray-400"></i>
            <span>Assign to me</span>
            <span className="ml-auto text-gray-400 font-medium">{filteredConversations.length}</span>
          </div>
          {filteredConversations.length === 0 ? (
            <div className="p-4 text-center text-sm text-gray-400">
              No conversations yet. Messages from connected channels will appear here.
            </div>
          ) : (
            <div className="space-y-1 px-1">
              {filteredConversations.map((conv) => {
                const isActive = selectedConv === conv.id;
                const channelColor =
                  conv.channel === "facebook"
                    ? "#0084ff"
                    : conv.channel === "instagram"
                    ? "#e4405f"
                    : conv.channel === "whatsapp"
                    ? "#25d366"
                    : conv.channel === "telegram"
                    ? "#0088cc"
                    : conv.channel === "telegram-personal"
                    ? "#0088cc"
                    : "#6b7280";
                const channelIcon =
                  conv.channel === "facebook"
                    ? "bi-chat-dots-fill"
                    : conv.channel === "instagram"
                    ? "bi-instagram"
                    : conv.channel === "whatsapp"
                    ? "bi-whatsapp"
                    : conv.channel === "telegram"
                    ? "bi-telegram"
                    : conv.channel === "telegram-personal"
                    ? "bi-telegram"
                    : "bi-globe";
                const status = conv.status || "open";
                const agentName = conv.assignedTo || "You";
                return (
                  <div
                    key={conv.id}
                    className={`group rounded-xl transition-colors ${
                      isActive ? "bg-gray-100" : "hover:bg-gray-50"
                    }`}
                  >
                    <button
                      onClick={() => setSelectedConv(conv.id)}
                      className="w-full text-left px-2 py-2.5 flex items-start gap-3"
                    >
                      <div className="relative shrink-0">
                        <Avatar
                          src={conv.profilePic}
                          name={conv.senderName || conv.senderId}
                          size="w-11 h-11"
                          textSize="text-base"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[14px] font-semibold text-gray-900 truncate">
                            {conv.senderName || conv.senderId}
                          </p>
                          {status === "expired" && (
                            <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-medium text-orange-600 bg-orange-50 border border-orange-100 rounded-full px-2 py-0.5">
                              <i className="bi bi-clock"></i> Expired
                            </span>
                          )}
                          {status === "resolved" && (
                            <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-medium text-green-600 bg-green-50 border border-green-100 rounded-full px-2 py-0.5">
                              <i className="bi bi-check-circle-fill"></i> Resolved
                            </span>
                          )}
                        </div>
                        <p className="text-[12px] text-gray-500 truncate mt-0.5">
                          {conv.lastMessage || "No messages yet"}
                        </p>
                        <div className="flex items-center gap-1.5 mt-1 text-[11px]" style={{ color: channelColor }}>
                          <i className={`bi ${channelIcon}`}></i>
                          <span className="font-medium">Assigned to</span>
                          <span className="text-gray-700 font-normal truncate">{agentName}</span>
                          {conv.lastMessageAt && (
                            <span className="ml-auto text-gray-400 shrink-0">
                              {formatListTime(conv.lastMessageAt)}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                    <div className="px-2 pb-1.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      {status !== "resolved" && (
                        <button
                          onClick={(e) => { e.stopPropagation(); updateConvStatus(conv.id, "resolved"); }}
                          className="text-[10px] px-2 py-0.5 rounded-full bg-green-50 text-green-700 hover:bg-green-100"
                        >
                          Resolve
                        </button>
                      )}
                      {status !== "expired" && (
                        <button
                          onClick={(e) => { e.stopPropagation(); updateConvStatus(conv.id, "expired"); }}
                          className="text-[10px] px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 hover:bg-orange-100"
                        >
                          Expire
                        </button>
                      )}
                      {status !== "open" && (
                        <button
                          onClick={(e) => { e.stopPropagation(); updateConvStatus(conv.id, "open"); }}
                          className="text-[10px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 hover:bg-gray-200"
                        >
                          Reopen
                        </button>
                      )}
                      {conv.unread && (
                        <span className="ml-auto w-2 h-2 rounded-full bg-[#0084ff]" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Chat view */}
      <div className="flex-1 flex flex-col bg-white">
        {selectedConversation ? (
          <>
            <div className="p-3 border-b border-gray-200 flex items-center justify-between bg-white">
              <div className="flex items-center gap-3">
                <div className="relative">
                  <Avatar
                    src={selectedConversation.profilePic}
                    name={selectedConversation.senderName || selectedConversation.senderId}
                  />
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-green-500 border-2 border-white" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-gray-900">
                    {selectedConversation.senderName || selectedConversation.senderId}
                  </h2>
                  <p className="text-xs text-gray-500 flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-green-500 inline-block" />
                    Online
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg text-sm" title="Profile"><i className="bi bi-person"></i></button>
                <button className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg text-sm" title="Tag"><i className="bi bi-tag"></i></button>
                <button className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg text-sm" title="More"><i className="bi bi-three-dots"></i></button>
                <button className="text-xs px-3 py-1.5 bg-[#fcb800] text-black font-semibold rounded-lg hover:bg-[#e5a800]">
                  <i className="bi bi-person"></i> Assign to Agent
                </button>
              </div>
            </div>
            {selectedConversation?.channel === "telegram-personal" && (
              <div className="px-3 py-2 border-b border-gray-100">
                <input
                  type="text"
                  value={tgSearchQuery}
                  onChange={(e) => setTgSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleTgSearch(tgSearchQuery);
                  }}
                  placeholder="Search messages..."
                  className="w-full px-3 py-1.5 text-sm bg-gray-100 rounded-full focus:outline-none focus:ring-2 focus:ring-[#0084ff]"
                />
                {tgSearchLoading && <div className="text-xs text-gray-400 mt-1">Searching...</div>}
                {!tgSearchLoading && tgSearchResults.length > 0 && (
                  <div className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-gray-200 bg-white">
                    {tgSearchResults.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => handleTgSearchJump(r)}
                        className="w-full text-left px-3 py-2 hover:bg-gray-50 border-b border-gray-100 last:border-b-0"
                      >
                        <div className="text-xs text-gray-500">{r.out ? "You" : selectedConversation?.senderName || "Contact"} · {new Date(r.date).toLocaleString()}</div>
                        <div className="text-sm text-gray-800 truncate">{r.text || "(media)"}</div>
                      </button>
                    ))}
                  </div>
                )}
                {!tgSearchLoading && tgSearchQuery.trim() && tgSearchResults.length === 0 && (
                  <div className="text-xs text-gray-400 mt-1">No results</div>
                )}
              </div>
            )}
            <div
              ref={messagesContainerRef}
              onScroll={handleMessagesScroll}
              className="flex-1 overflow-y-auto p-4 space-y-3"
            >
              <div className="text-center text-[11px] text-gray-400 my-2">Today, Dec 15, 2026</div>
              {selectedConversation?.channel === "telegram-personal" && tgOffsetId && (
                <div className="text-center py-1">
                  <button onClick={loadOlderTelegram} className="text-[11px] text-blue-600 hover:underline">Load older messages</button>
                </div>
              )}
              {visibleCount < messages.length && (
                <div className="text-center text-[11px] text-gray-400 py-1">Scroll up to load older messages</div>
              )}
              {messages.slice(Math.max(0, messages.length - visibleCount)).map((msg) => {
                const menuOpen = actionMenuFor === msg.id;
                const pickerOpen = reactPickerFor === msg.id;
                const customOpen = customReactFor === msg.id;
                const isOutgoing = msg.direction === "outgoing";
                const isSystemMessage = /assigned this conversation to/i.test(msg.text || "");
                if (isSystemMessage) {
                  return (
                    <div key={msg.id} className="flex justify-center px-4">
                      <span className="text-xs text-gray-500 text-center">{msg.text}</span>
                    </div>
                  );
                }
                return (
                <div
                  key={msg.id}
                  id={`tg-msg-${msg.metadata?.mid || msg.id}`}
                  className={`group flex flex-col ${isOutgoing ? "items-end" : "items-start"} ${tgHighlightedId && (msg.metadata?.mid === tgHighlightedId || msg.id === tgHighlightedId) ? "ring-2 ring-blue-400 rounded-lg" : ""}`}
                >
                  <div className="flex items-end gap-2 max-w-xs">
                    {!isOutgoing && (
                      <Avatar
                        src={selectedConversation.profilePic}
                        name={selectedConversation.senderName || selectedConversation.senderId}
                        size="w-7 h-7"
                        textSize="text-xs"
                        className="shrink-0"
                      />
                    )}
                    <div className="relative min-w-0">
                      <div
                        className={`rounded-2xl px-3.5 py-2 text-sm ${
                          isOutgoing
                            ? "bg-[#0084ff] text-white rounded-br-md"
                            : "bg-[#f0f2f5] text-gray-900 rounded-bl-md"
                        }`}
                      >
                        {msg.metadata?.forwarded && (
                          <p className={`text-[10px] italic mb-1 ${isOutgoing ? "text-white/70" : "text-gray-500"}`}>
                            Forwarded
                          </p>
                        )}
                        {msg.metadata?.replyTo && selectedConversation.channel !== "facebook" && (
                          <div
                            className={`mb-1.5 rounded-lg px-2 py-1 border-l-2 text-xs ${
                              isOutgoing
                                ? "border-white/70 bg-white/15 text-white/90"
                                : "border-[#0084ff] bg-black/5 text-gray-700"
                            }`}
                          >
                            <p className="font-semibold truncate">{msg.metadata.replyTo.senderName}</p>
                            <p className="truncate opacity-80">{msg.metadata.replyTo.text || "Message"}</p>
                          </div>
                        )}
                        {renderMessageContent(msg)}
                      </div>
                      {msg.metadata?.reaction && (
                        <span className="absolute -bottom-2.5 right-1 bg-white rounded-full shadow border border-gray-100 w-6 h-6 flex items-center justify-center text-sm leading-none">
                          {msg.metadata.reaction}
                        </span>
                      )}
                    </div>
                    {isOutgoing && (
                      <div className="w-7 h-7 rounded-full bg-gray-200 flex items-center justify-center text-xs shrink-0"><i className="bi bi-robot"></i></div>
                    )}
                  </div>
                  {/* Hover action row */}
                  <div className="relative mt-1">
                    {(pickerOpen || menuOpen) && (
                      <div
                        className="fixed inset-0 z-30"
                        onClick={() => {
                          setReactPickerFor(null);
                          setCustomReactFor(null);
                          setActionMenuFor(null);
                        }}
                      />
                    )}
                    <div
                      className={`flex items-center gap-0.5 ${
                        isOutgoing ? "pr-1" : "pl-9"
                      } ${
                        menuOpen || pickerOpen || customOpen
                          ? "opacity-100"
                          : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"
                      } transition-opacity`}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActionMenuFor(null);
                          setCustomReactFor(null);
                          setReactPickerFor(pickerOpen ? null : msg.id);
                        }}
                        className="w-7 h-7 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-500"
                        title="React with an emoji"
                      >
                        <i className="bi bi-emoji-smile"></i>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setReactPickerFor(null);
                          setCustomReactFor(null);
                          setActionMenuFor(null);
                          setForwardSent({});
                          setForwardMsg(msg);
                        }}
                        className="w-7 h-7 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-500"
                        title="Forward"
                      >
                        <i className="bi bi-reply-fill" style={{ transform: "scaleX(-1)" }}></i>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setReactPickerFor(null);
                          setCustomReactFor(null);
                          setActionMenuFor(menuOpen ? null : msg.id);
                        }}
                        className="w-7 h-7 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-500"
                        title="More"
                      >
                        <i className="bi bi-three-dots"></i>
                      </button>
                      <span className="text-[11px] text-gray-400 ml-1 whitespace-nowrap">
                        {new Date(msg.timestamp).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                      </span>
                    </div>
                    {pickerOpen && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className={`absolute bottom-full mb-1 ${isOutgoing ? "right-0" : "left-0"} z-40 rounded-full bg-white shadow-lg border border-gray-200 px-2 py-1.5`}
                      >
                        <div className="flex items-center gap-0.5">
                          {REACTIONS.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => handleReact(msg, em)}
                              className={`text-xl leading-none w-8 h-8 rounded-full flex items-center justify-center hover:scale-125 transition-transform ${
                                msg.metadata?.reaction === em ? "bg-[#e7f0ff]" : ""
                              }`}
                            >
                              {em}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setCustomReactFor(customOpen ? null : msg.id)}
                            className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600"
                            title="More reactions"
                          >
                            <i className="bi bi-plus-lg text-sm"></i>
                          </button>
                        </div>
                        {customOpen && (
                          <div className="mt-1.5 pt-1.5 border-t border-gray-100">
                            <EmojiPanel
                              className="w-72"
                              onPick={(em) => handleReact(msg, em)}
                            />
                          </div>
                        )}
                      </div>
                    )}
                    {menuOpen && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className={`absolute bottom-full mb-1 ${isOutgoing ? "right-0" : "left-0"} z-40 w-36 bg-white rounded-xl shadow-lg border border-gray-200 py-1`}
                      >
                        {msg.metadata?.reaction && (
                          <button
                            type="button"
                            onClick={() => handleRemoveReaction(msg)}
                            className="w-full text-left px-3 py-2 text-sm text-gray-800 hover:bg-gray-100"
                          >
                            Remove
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleReply(msg)}
                          className="w-full text-left px-3 py-2 text-sm text-gray-800 hover:bg-gray-100"
                        >
                          Reply
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActionMenuFor(null);
                            setForwardSent({});
                            setForwardMsg(msg);
                          }}
                          className="w-full text-left px-3 py-2 text-sm text-gray-800 hover:bg-gray-100"
                        >
                          Forward
                        </button>
                        {selectedConversation?.channel === "telegram-personal" && (
                          <>
                            {!(tgDisabledActions[msg.id] || []).includes("edit") && (
                              <button
                                type="button"
                                onClick={() => {
                                  const nt = window.prompt("Edit message", msg.text || "");
                                  if (nt !== null) handleTgEditSave(msg, nt);
                                  setActionMenuFor(null);
                                }}
                                className="w-full text-left px-3 py-2 text-sm text-gray-800 hover:bg-gray-100"
                              >
                                Edit
                              </button>
                            )}
                            {!(tgDisabledActions[msg.id] || []).includes("delete") && (
                              <button
                                type="button"
                                onClick={() => {
                                  handleTgDelete(msg);
                                  setActionMenuFor(null);
                                }}
                                className="w-full text-left px-3 py-2 text-sm text-red-600 hover:bg-gray-100"
                              >
                                Delete
                              </button>
                            )}
                            {!(tgDisabledActions[msg.id] || []).includes("pin") && (
                              <button
                                type="button"
                                onClick={() => {
                                  handleTgPin(msg, !!msg.metadata?.pinned);
                                  setActionMenuFor(null);
                                }}
                                className="w-full text-left px-3 py-2 text-sm text-gray-800 hover:bg-gray-100"
                              >
                                {msg.metadata?.pinned ? "Unpin" : "Pin"}
                              </button>
                            )}
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => handleReport(msg)}
                          className="w-full text-left px-3 py-2 text-sm text-gray-800 hover:bg-gray-100"
                        >
                          {msg.metadata?.reported ? "Reported" : "Report"}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>
            <div className="p-3 border-t border-gray-200">
              {(showEmojiPicker || showStickerPicker) && (
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => {
                    setShowEmojiPicker(false);
                    setShowStickerPicker(false);
                  }}
                />
              )}
              {replyTo && (
                <div className="flex items-center justify-between gap-3 mb-2 px-3 py-2 rounded-xl bg-gray-50 border border-gray-200">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-gray-800">
                      Replying to {replyTo.direction === "outgoing" ? "yourself" : selectedConversation.senderName || selectedConversation.senderId}
                    </p>
                    <p className="text-xs text-gray-500 truncate">
                      {replyTo.text || (replyTo.type && replyTo.type !== "text" ? `[${replyTo.type}]` : "Message")}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyTo(null)}
                    className="w-7 h-7 rounded-full bg-gray-200 hover:bg-gray-300 flex items-center justify-center text-gray-600 shrink-0"
                    title="Cancel reply"
                  >
                    <i className="bi bi-x-lg text-xs"></i>
                  </button>
                </div>
              )}
              {isRecording ? (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2 flex-1">
                    <span className="w-3 h-3 bg-red-500 rounded-full animate-pulse" />
                    <span className="text-sm text-gray-700">
                      Recording... {formatTime(recordingTime)}
                    </span>
                  </div>
                  <button
                    onClick={stopRecording}
                    className="px-4 py-2 bg-red-500 text-white text-sm rounded-md hover:bg-red-600"
                  >
                    Stop &amp; Send
                  </button>
                  <button
                    onClick={() => {
                      setIsRecording(false);
                      if (mediaRecorderRef.current) {
                        mediaRecorderRef.current.stop();
                      }
                      if (recordingTimerRef.current) {
                        clearInterval(recordingTimerRef.current);
                        recordingTimerRef.current = null;
                      }
                    }}
                    className="px-3 py-2 bg-gray-200 text-gray-700 text-sm rounded-md hover:bg-gray-300"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <>
                <div className="flex items-center gap-1.5">
                  <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,video/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFileUpload(f);
                  }}
                  />
                  <button
                    type="button"
                    onClick={startRecording}
                    className="w-9 h-9 flex items-center justify-center text-[#0084ff] hover:bg-gray-100 rounded-full"
                    title="Voice message"
                  >
                    <i className="bi bi-mic-fill text-lg"></i>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploading}
                    className="w-9 h-9 flex items-center justify-center text-[#0084ff] hover:bg-gray-100 rounded-full disabled:opacity-50"
                    title="Attach image/video"
                  >
                    {isUploading ? <i className="bi bi-hourglass-split"></i> : <i className="bi bi-image-fill text-lg"></i>}
                  </button>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowStickerPicker((v) => !v);
                        setShowEmojiPicker(false);
                      }}
                      className="w-9 h-9 flex items-center justify-center text-[#0084ff] hover:bg-gray-100 rounded-full"
                      title="Sticker"
                    >
                      <i className="bi bi-sticky-fill text-lg"></i>
                    </button>
                    {showStickerPicker && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute bottom-12 left-0 z-30 w-72 max-h-56 overflow-y-auto bg-white border border-gray-200 rounded-xl shadow-lg p-2 grid grid-cols-6 gap-1"
                      >
                        {STICKERS.map((sticker) => (
                          <button
                            key={sticker}
                            type="button"
                            onClick={() => {
                              setInputText((prev) => prev + sticker);
                              setShowStickerPicker(false);
                              inputRef.current?.focus();
                            }}
                            className="text-3xl leading-none hover:bg-gray-100 rounded p-1.5"
                          >
                            {sticker}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => showToast("GIF search is not available yet")}
                    className="w-9 h-9 flex items-center justify-center hover:bg-gray-100 rounded-full"
                    title="GIF"
                  >
                    <span className="text-[10px] font-bold text-white bg-[#0084ff] rounded px-1.5 py-0.5">GIF</span>
                  </button>
                  <div className="relative flex-1">
                    <input
                      ref={inputRef}
                      type="text"
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && !isSending && handleSend()}
                      placeholder="Message"
                      disabled={isSending}
                      className="w-full pl-4 pr-10 py-2.5 text-sm bg-[#f0f2f5] rounded-full placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[#0084ff] disabled:opacity-50"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowEmojiPicker((v) => !v);
                        setShowStickerPicker(false);
                      }}
                      className={`absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center ${showEmojiPicker ? "bg-gray-200" : "hover:bg-gray-200"} text-[#0084ff]`}
                      title="Emoji"
                    >
                      <i className="bi bi-emoji-smile text-lg"></i>
                    </button>
                    {showEmojiPicker && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute bottom-12 right-0 z-30 w-80 bg-white border border-gray-200 rounded-xl shadow-lg p-2"
                      >
                        <EmojiPanel
                          onPick={(emoji) => {
                            setInputText((prev) => prev + emoji);
                            setShowEmojiPicker(false);
                            inputRef.current?.focus();
                          }}
                        />
                      </div>
                    )}
                  </div>
                  <button
                    onClick={handleSend}
                    disabled={isSending || !inputText.trim()}
                    className="w-10 h-10 flex items-center justify-center text-[#0084ff] disabled:text-gray-300"
                    title="Send"
                  >
                    <i className="bi bi-send-fill text-xl"></i>
                  </button>
                </div>
                <div className="flex gap-2 mt-2 flex-wrap">
                  <button onClick={handleAiReply} disabled={isAiReplying || isSending} className="text-[11px] px-2.5 py-1 bg-gray-100 text-gray-700 rounded-full hover:bg-gray-200 disabled:opacity-50"><i className="bi bi-robot"></i> AI Reply</button>
                  <button className="text-[11px] px-2.5 py-1 bg-gray-100 text-gray-700 rounded-full hover:bg-gray-200"><i className="bi bi-box-seam"></i> Order Status</button>
                  <button className="text-[11px] px-2.5 py-1 bg-gray-100 text-gray-700 rounded-full hover:bg-gray-200"><i className="bi bi-arrow-repeat"></i> Return Policy</button>
                  <button className="text-[11px] px-2.5 py-1 bg-gray-100 text-gray-700 rounded-full hover:bg-gray-200"><i className="bi bi-truck"></i> Delivery Info</button>
                  <button className="text-[11px] px-2.5 py-1 bg-gray-100 text-gray-700 rounded-full hover:bg-gray-200"><i className="bi bi-three-dots"></i> More</button>
                </div>
                </>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-gray-400">
            Select a conversation
          </div>
        )}
      </div>

      {/* Customer detail panel */}
      <div className="w-80 border-l border-gray-200 bg-white p-4 overflow-y-auto">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-gray-900">Customer Details</h3>
          <a href="#" className="text-xs text-blue-600 hover:underline">View Full Profile →</a>
        </div>
        {selectedConversation ? (
          <div className="space-y-4">
            {/* Profile card */}
            <div className="bg-gray-50 rounded-xl p-3 text-center">
              <div className="relative inline-block mb-2">
                <Avatar
                  src={selectedConversation.profilePic}
                  name={selectedConversation.senderName || selectedConversation.senderId}
                  size="w-14 h-14"
                  textSize="text-xl"
                  className="mx-auto"
                />
                <span className="absolute bottom-1 right-1 w-3 h-3 rounded-full bg-green-500 border-2 border-white" />
              </div>
              <p className="text-sm font-semibold text-gray-900 flex items-center justify-center gap-1">
                {selectedConversation.senderName || "Unknown"}
                <span className="text-green-600 text-xs"><i className="bi bi-check-circle"></i> Verified</span>
              </p>
              <p className="text-xs text-gray-500 mt-1">+880 1712 345678</p>
              <p className="text-xs text-gray-500">rahim@example.com</p>
              <p className="text-xs text-gray-500">Dhaka, Bangladesh</p>
            </div>
            {/* Metrics */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-gray-50 rounded-lg p-2">
                <p className="text-xs text-gray-500">Total Orders</p>
                <p className="text-sm font-bold text-gray-900">8</p>
              </div>
              <div className="bg-gray-50 rounded-lg p-2">
                <p className="text-xs text-gray-500">Total Spent</p>
                <p className="text-sm font-bold text-gray-900">৳24,850</p>
              </div>
              <div className="bg-gray-50 rounded-lg p-2">
                <p className="text-xs text-gray-500">Rating</p>
                <p className="text-sm font-bold text-gray-900">4.8 ⭐</p>
              </div>
            </div>
            {/* Quick actions */}
            <div>
              <p className="text-xs font-semibold text-gray-700 mb-2">Quick Actions</p>
              <div className="grid grid-cols-2 gap-2">
                <button className="text-xs px-2 py-2 bg-gray-100 rounded-lg hover:bg-gray-200"><i className="bi bi-cart"></i> View Orders</button>
                <button className="text-xs px-2 py-2 bg-gray-100 rounded-lg hover:bg-gray-200"><i className="bi bi-truck"></i> Track Order</button>
                <button className="text-xs px-2 py-2 bg-gray-100 rounded-lg hover:bg-gray-200"><i className="bi bi-pencil"></i> Add Note</button>
                <button className="text-xs px-2 py-2 bg-gray-100 rounded-lg hover:bg-gray-200"><i className="bi bi-headset"></i> Create Ticket</button>
              </div>
            </div>
            {/* Tags */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold text-gray-700">Conversation Tags</p>
                <button className="text-xs text-blue-600 hover:underline">Edit</button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <span className="text-[10px] bg-yellow-100 text-yellow-800 px-2 py-1 rounded-full"><i className="bi bi-star-fill"></i> VIP Customer</span>
                <span className="text-[10px] bg-blue-100 text-blue-800 px-2 py-1 rounded-full"><i className="bi bi-tag"></i> Order Query</span>
                <span className="text-[10px] bg-red-100 text-red-800 px-2 py-1 rounded-full"><i className="bi bi-flag"></i> High Priority</span>
              </div>
            </div>
            {/* Summary */}
            <div>
              <p className="text-xs font-semibold text-gray-700 mb-1 flex items-center gap-1"><i className="bi bi-bar-chart"></i> Conversation Summary <span className="text-gray-400">▾</span></p>
              <p className="text-xs text-gray-500">Customer is asking about order status.</p>
            </div>
            {/* Team note */}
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

      {/* Forward modal */}
      {forwardMsg && (
        <div
          className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center p-4"
          onClick={() => setForwardMsg(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-80 max-w-full max-h-[70vh] bg-white rounded-2xl shadow-xl flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
              <h3 className="text-base font-bold text-gray-900">Forward</h3>
              <button
                type="button"
                onClick={() => setForwardMsg(null)}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600"
                title="Close"
              >
                <i className="bi bi-x-lg text-sm"></i>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2">
              {conversations.filter((c) => c.id !== selectedConv).length === 0 ? (
                <p className="p-4 text-center text-sm text-gray-400">No other chats to forward to.</p>
              ) : (
                <div className="space-y-0.5">
                  {conversations
                    .filter((c) => c.id !== selectedConv)
                    .map((conv) => (
                      <div key={conv.id} className="flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-gray-50">
                        <Avatar
                          src={conv.profilePic}
                          name={conv.senderName || conv.senderId}
                          size="w-10 h-10"
                          textSize="text-sm"
                        />
                        <p className="flex-1 min-w-0 truncate text-sm font-medium text-gray-900">
                          {conv.senderName || conv.senderId}
                        </p>
                        <button
                          type="button"
                          disabled={!!forwardSent[conv.id]}
                          onClick={() => handleForwardSend(conv)}
                          className={`px-4 py-1.5 rounded-lg text-sm font-semibold ${
                            forwardSent[conv.id]
                              ? "bg-gray-100 text-gray-500"
                              : "bg-[#0084ff] text-white hover:bg-[#0073e0]"
                          }`}
                        >
                          {forwardSent[conv.id] ? "Sent" : "Send"}
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] bg-gray-900 text-white text-sm px-4 py-2 rounded-full shadow-lg pointer-events-none">
          {toast}
        </div>
      )}
    </div>
  );
}