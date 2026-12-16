import { NextRequest, NextResponse } from "next/server";
import { getChannelState, getOrCreateConversation, addMessage, getMessages, getConversations, hasAiReplied, markAiReplied } from "@/lib/store";
import { syncToStore as syncTgPersonal } from "@/lib/telegram-personal";
import { fetchSocialProfile } from "@/lib/profile";
import { generateAiReply } from "@/lib/gemini";

const GRAPH = "https://graph.facebook.com/v18.0";

async function syncMessenger(token: string, pageId: string): Promise<{ conversations: number; messages: number; error?: string }> {
  let convCount = 0;
  let msgCount = 0;
  try {
    let url: string | null = `${GRAPH}/me/conversations?platform=messenger&fields=id,participants{id,name,username,profile_pic},updated_time&access_token=${encodeURIComponent(token)}&limit=50`;
    while (url) {
      const res = await fetch(url as string);
      const data: any = await res.json();
      if (data?.error) {
        console.error("Messenger conversations error:", data.error);
        return { conversations: convCount, messages: msgCount, error: data.error.message };
      }
      for (const conv of data?.data || []) {
        const participants = conv.participants?.data || [];
        const customer = participants.find((p: any) => p.id !== pageId) || participants[0];
        const senderId = customer?.id;
        const senderName = customer?.name || customer?.id;
        if (!senderId) continue;

        const localConv = getOrCreateConversation("facebook", senderId, senderName, customer?.profile_pic);
        convCount++;

        let mUrl: string | null = `${GRAPH}/${conv.id}/messages?fields=message,from,created_time,attachments{id,mime_type,name,size,image_data,video_data,file_url}&access_token=${encodeURIComponent(token)}&limit=50`;
        while (mUrl) {
          const mRes = await fetch(mUrl as string);
          const mData: any = await mRes.json();
          if (mData?.error) {
            console.error("Messenger messages error:", mData.error);
            break;
          }
          for (const m of mData?.data || []) {
            const mid = m.id;
            const fromId = m.from?.id;
            const direction = fromId === pageId ? "outgoing" : "incoming";
            const text = m.message || "";

            let attachments: any[] | undefined;
            if (m.attachments?.data?.length) {
              attachments = m.attachments.data.map((a: any) => {
                const mime = a.mime_type || "";
                let detected = a.type;
                if (!detected || detected === "file") {
                  if (mime.startsWith("image/")) detected = "image";
                  else if (mime.startsWith("video/")) detected = "video";
                  else if (mime.startsWith("audio/")) detected = "audio";
                  else detected = "file";
                }
                const type = detected === "image" || detected === "sticker" || detected === "video" || detected === "audio" ? detected : "file";
                return {
                  type,
                  url: a.image_data?.url || a.video_data?.url || a.file_url || a.payload?.url,
                  mimeType: mime || undefined,
                  fileName: a.name || undefined,
                };
              });
            }

            if (!text && !attachments?.length) continue;

            const incomingTs = m.created_time ? new Date(m.created_time).toISOString() : new Date().toISOString();
            const exists = getMessages("facebook").some((x) => x.metadata?.mid === mid);

            // Auto-reply for fresh incoming messages (webhook may not have fired)
            if (direction === "incoming" && !hasAiReplied(mid)) {
              const ageMs = Date.now() - new Date(incomingTs).getTime();
              const alreadyReplied = getMessages("facebook").some(
                (x) => x.conversationId === localConv.id && x.direction === "outgoing" && new Date(x.timestamp).getTime() >= new Date(incomingTs).getTime()
              );
              if (ageMs >= 0 && ageMs < 10 * 60 * 1000 && !alreadyReplied) {
                markAiReplied(mid);
                const imgAtt = (attachments || []).find((a: any) => a.type === "image" && a.url);
                (async () => {
                  try {
                    const aiReply = await generateAiReply({
                      conversationId: localConv.id,
                      message: text || "Customer sent a message",
                      senderName,
                      channel: "facebook",
                      imageUrl: imgAtt?.url,
                    });
                    if (aiReply) {
                      const st = getChannelState("facebook");
                      if (st.connected && st.pageAccessToken) {
                        try {
                          await fetch(`https://graph.facebook.com/v18.0/me/messages?access_token=${st.pageAccessToken}`, {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ recipient: { id: senderId }, message: { text: aiReply }, messaging_type: "RESPONSE" }),
                          });
                        } catch (e) { console.error("sync FB send failed", e); }
                      }
                      addMessage({
                        channel: "facebook",
                        senderId,
                        senderName,
                        text: aiReply,
                        type: "text",
                        direction: "outgoing",
                        timestamp: new Date().toISOString(),
                        conversationId: localConv.id,
                      });
                    }
                  } catch (e) { console.error("sync FB auto-reply failed", e); }
                })();
              }
            }

            if (!exists) {
              addMessage({
                channel: "facebook",
                senderId,
                senderName,
                text: text || "",
                type: attachments?.[0]?.type || "text",
                attachments,
                metadata: { mid },
                direction,
                timestamp: incomingTs,
                conversationId: localConv.id,
              });
              msgCount++;
            }
          }
          mUrl = mData?.paging?.next || null;
        }
      }
      url = data?.paging?.next || null;
    }
    return { conversations: convCount, messages: msgCount };
  } catch (e: any) {
    console.error("syncMessenger error:", e);
    return { conversations: convCount, messages: msgCount, error: e?.message };
  }
}

async function syncInstagram(token: string, pageId: string): Promise<{ conversations: number; messages: number; error?: string }> {
  let convCount = 0;
  let msgCount = 0;
  try {
    let url: string | null = `${GRAPH}/me/conversations?platform=instagram&fields=id,participants{id,name,username,profile_pic},updated_time&access_token=${encodeURIComponent(token)}&limit=50`;
    while (url) {
      const res = await fetch(url as string);
      const data: any = await res.json();
      if (data?.error) {
        console.error("Instagram conversations error:", data.error);
        return { conversations: convCount, messages: msgCount, error: data.error.message };
      }
      for (const conv of data?.data || []) {
        const participants = conv.participants?.data || [];
        const customer = participants.find((p: any) => p.id !== pageId) || participants[0];
        const senderId = customer?.id;
        const senderName = customer?.username || customer?.name || customer?.id;
        if (!senderId) continue;

        const localConv = getOrCreateConversation("instagram", senderId, senderName, customer?.profile_pic);
        convCount++;

        let mUrl: string | null = `${GRAPH}/${conv.id}/messages?fields=message,from,created_time,attachments{id,mime_type,name,size,image_data,video_data,file_url}&access_token=${encodeURIComponent(token)}&limit=50`;
        while (mUrl) {
          const mRes = await fetch(mUrl as string);
          const mData: any = await mRes.json();
          if (mData?.error) {
            console.error("Instagram messages error:", mData.error);
            break;
          }
          for (const m of mData?.data || []) {
            const mid = m.id;
            const fromId = m.from?.id;
            const direction = fromId === pageId ? "outgoing" : "incoming";
            const text = m.message || "";

            let attachments: any[] | undefined;
            if (m.attachments?.data?.length) {
              attachments = m.attachments.data.map((a: any) => {
                const mime = a.mime_type || "";
                let detected = a.type;
                if (!detected || detected === "file") {
                  if (mime.startsWith("image/")) detected = "image";
                  else if (mime.startsWith("video/")) detected = "video";
                  else if (mime.startsWith("audio/")) detected = "audio";
                  else detected = "file";
                }
                const type = detected === "image" || detected === "sticker" || detected === "video" || detected === "audio" ? detected : "file";
                return {
                  type,
                  url: a.image_data?.url || a.video_data?.url || a.file_url || a.payload?.url,
                  mimeType: mime || undefined,
                  fileName: a.name || undefined,
                };
              });
            }

            if (!text && !attachments?.length) continue;

            const incomingTsIg = m.created_time ? new Date(m.created_time).toISOString() : new Date().toISOString();
            const existsIg = getMessages("instagram").some((x) => x.metadata?.mid === mid);

            if (direction === "incoming" && !hasAiReplied(mid)) {
              const ageMsIg = Date.now() - new Date(incomingTsIg).getTime();
              const alreadyRepliedIg = getMessages("instagram").some(
                (x) => x.conversationId === localConv.id && x.direction === "outgoing" && new Date(x.timestamp).getTime() >= new Date(incomingTsIg).getTime()
              );
              if (ageMsIg >= 0 && ageMsIg < 10 * 60 * 1000 && !alreadyRepliedIg) {
                markAiReplied(mid);
                const imgAttIg = (attachments || []).find((a: any) => a.type === "image" && a.url);
                (async () => {
                  try {
                    const aiReply = await generateAiReply({
                      conversationId: localConv.id,
                      message: text || "Customer sent a message",
                      senderName,
                      channel: "instagram",
                      imageUrl: imgAttIg?.url,
                    });
                    if (aiReply) {
                      const st = getChannelState("instagram");
                      if (st.connected && st.pageAccessToken) {
                        try {
                          await fetch(`https://graph.facebook.com/v18.0/me/messages?access_token=${st.pageAccessToken}`, {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ recipient: { id: senderId }, message: { text: aiReply }, messaging_type: "RESPONSE" }),
                          });
                        } catch (e) { console.error("sync IG send failed", e); }
                      }
                      addMessage({
                        channel: "instagram",
                        senderId,
                        senderName,
                        text: aiReply,
                        type: "text",
                        direction: "outgoing",
                        timestamp: new Date().toISOString(),
                        conversationId: localConv.id,
                      });
                    }
                  } catch (e) { console.error("sync IG auto-reply failed", e); }
                })();
              }
            }

            if (!existsIg) {
              addMessage({
                channel: "instagram",
                senderId,
                senderName,
                text: text || "",
                type: attachments?.[0]?.type || "text",
                attachments,
                metadata: { mid },
                direction,
                timestamp: incomingTsIg,
                conversationId: localConv.id,
              });
              msgCount++;
            }
          }
          mUrl = mData?.paging?.next || null;
        }
      }
      url = data?.paging?.next || null;
    }
    return { conversations: convCount, messages: msgCount };
  } catch (e: any) {
    console.error("syncInstagram error:", e);
    return { conversations: convCount, messages: msgCount, error: e?.message };
  }
}

async function refreshMissingProfiles(channel: string, token: string): Promise<void> {
  const convs = getConversations(channel);
  for (const conv of convs) {
    if (conv.profilePic && conv.senderName && conv.senderName !== conv.senderId) continue;
    const profile = await fetchSocialProfile(conv.senderId, token);
    if (profile.profilePic || profile.name) {
      getOrCreateConversation(channel, conv.senderId, profile.name || conv.senderName, profile.profilePic);
    }
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const channel = body?.channel || "all";
    const results: Record<string, any> = {};

    if (channel === "all" || channel === "facebook") {
      const st = getChannelState("facebook");
      if (st.connected && st.pageAccessToken) {
        results.facebook = await syncMessenger(st.pageAccessToken, st.pageId || "");
        await refreshMissingProfiles("facebook", st.pageAccessToken);
      } else {
        results.facebook = { skipped: true, reason: "not connected" };
      }
    }

    if (channel === "all" || channel === "instagram") {
      const st = getChannelState("instagram");
      if (st.connected && st.pageAccessToken) {
        results.instagram = await syncInstagram(st.pageAccessToken, st.pageId || "");
        await refreshMissingProfiles("instagram", st.pageAccessToken);
      } else {
        results.instagram = { skipped: true, reason: "not connected" };
      }
    }

    if (channel === "all" || channel === "whatsapp") {
      results.whatsapp = { skipped: true, reason: "WhatsApp conversations are delivered via webhook only" };
    }

    if (channel === "all" || channel === "telegram") {
      const st = getChannelState("telegram");
      if (st.connected && st.pageAccessToken) {
        results.telegram = { skipped: true, reason: "Telegram conversations are delivered via webhook only" };
      } else {
        results.telegram = { skipped: true, reason: "not connected" };
      }
    }

    if (channel === "all" || channel === "telegram-personal") {
      const st = getChannelState("telegram-personal");
      if (st.connected) {
        results["telegram-personal"] = await syncTgPersonal();
      } else {
        results["telegram-personal"] = { skipped: true, reason: "not connected" };
      }
    }

    return NextResponse.json({ ok: true, results });
  } catch (error) {
    console.error("Sync API error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}