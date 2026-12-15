"use client";

import { useState, useEffect } from "react";

type ChannelStatus = "disconnected" | "connecting" | "connected" | "error";

interface Channel {
  id: string;
  name: string;
  icon: string;
  description: string;
  status: ChannelStatus;
  connectedAccount?: string;
  connectedAt?: string;
}

const INITIAL_CHANNELS: Channel[] = [
  {
    id: "facebook",
    name: "Facebook Page Messenger",
    icon: "📘",
    description: "Connect your Facebook Page to receive and reply to Messenger messages.",
    status: "disconnected",
  },
  {
    id: "instagram",
    name: "Instagram Direct",
    icon: "📸",
    description: "Connect your Instagram Business account for DM management.",
    status: "disconnected",
  },
  {
    id: "whatsapp",
    name: "WhatsApp Business",
    icon: "💬",
    description: "Connect WhatsApp Business API for customer messaging.",
    status: "disconnected",
  },
];

export default function ChannelsPage() {
  const [channels, setChannels] = useState<Channel[]>(INITIAL_CHANNELS);
  const [loading, setLoading] = useState(true);

  // Handle OAuth callback query params
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connected = params.get("connected");
    const error = params.get("error");
    if (connected) {
      // Refresh channel states after OAuth redirect
      fetch("/api/channels")
        .then((res) => res.json())
        .then((data) => {
          if (data.channels) {
            setChannels((prev) =>
              prev.map((ch) => ({
                ...ch,
                status: data.channels[ch.id]?.connected ? "connected" : ch.status,
                connectedAccount: data.channels[ch.id]?.account || ch.connectedAccount,
                connectedAt: data.channels[ch.id]?.connectedAt || ch.connectedAt,
              }))
            );
          }
        });
    }
    if (error) {
      console.error("OAuth error:", error);
    }
  }, []);

  // Fetch channel statuses on mount
  useEffect(() => {
    fetch("/api/channels")
      .then((res) => res.json())
      .then((data) => {
        if (data.channels) {
          setChannels((prev) =>
            prev.map((ch) => ({
              ...ch,
              status: data.channels[ch.id]?.connected ? "connected" : "disconnected",
              connectedAccount: data.channels[ch.id]?.account,
              connectedAt: data.channels[ch.id]?.connectedAt,
            }))
          );
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const handleConnect = async (id: string) => {
    setChannels((prev) =>
      prev.map((ch) =>
        ch.id === id ? { ...ch, status: "connecting" } : ch
      )
    );

    if (id === "facebook") {
      // Redirect to Facebook OAuth
      const appId = process.env.NEXT_PUBLIC_FACEBOOK_APP_ID || "";
      const redirectUri = encodeURIComponent(
        `${window.location.origin}/api/auth/facebook/callback`
      );
      const scope = encodeURIComponent("pages_messaging,pages_manage_metadata");
      window.location.href = `https://www.facebook.com/v18.0/dialog/oauth?client_id=${appId}&redirect_uri=${redirectUri}&scope=${scope}&response_type=code`;
      return;
    }

    // For Instagram and WhatsApp, use API connect
    try {
      const res = await fetch("/api/channels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: id, action: "connect" }),
      });
      const data = await res.json();
      if (data.channel) {
        setChannels((prev) =>
          prev.map((ch) =>
            ch.id === id
              ? {
                  ...ch,
                  status: "connected",
                  connectedAccount: data.channel.account,
                  connectedAt: data.channel.connectedAt,
                }
              : ch
          )
        );
      }
    } catch {
      setChannels((prev) =>
        prev.map((ch) =>
          ch.id === id ? { ...ch, status: "error" } : ch
        )
      );
    }
  };

  const handleDisconnect = async (id: string) => {
    try {
      await fetch("/api/channels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: id, action: "disconnect" }),
      });
      setChannels((prev) =>
        prev.map((ch) =>
          ch.id === id
            ? { ...ch, status: "disconnected", connectedAccount: undefined, connectedAt: undefined }
            : ch
        )
      );
    } catch (error) {
      console.error("Disconnect error:", error);
    }
  };

  const statusColor = (status: ChannelStatus) => {
    switch (status) {
      case "connected":
        return "bg-green-100 text-green-700";
      case "connecting":
        return "bg-yellow-100 text-yellow-700";
      case "error":
        return "bg-red-100 text-red-700";
      default:
        return "bg-gray-100 text-gray-600";
    }
  };

  const statusLabel = (status: ChannelStatus) => {
    switch (status) {
      case "connected":
        return "Connected";
      case "connecting":
        return "Connecting...";
      case "error":
        return "Error";
      default:
        return "Not connected";
    }
  };

  if (loading) {
    return (
      <div className="p-6">
        <p className="text-gray-500">Loading channels...</p>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="mb-6">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">SET UP</p>
        <h1 className="text-2xl font-bold text-gray-900">Channels</h1>
        <p className="text-sm text-gray-500 mt-1">
          Connect your messaging channels to receive and reply to customer messages.
        </p>
      </div>

      <div className="space-y-4">
        {channels.map((channel) => (
          <div
            key={channel.id}
            className="bg-white rounded-lg border border-gray-200 p-6"
          >
            <div className="flex items-start justify-between">
              <div className="flex items-start gap-4">
                <span className="text-3xl">{channel.icon}</span>
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">{channel.name}</h2>
                  <p className="text-sm text-gray-500 mt-1">{channel.description}</p>
                  <div className="flex items-center gap-2 mt-3">
                    <span
                      className={`text-xs px-2 py-1 rounded-full ${statusColor(channel.status)}`}
                    >
                      {statusLabel(channel.status)}
                    </span>
                    {channel.connectedAccount && (
                      <span className="text-xs text-gray-400">
                        Account: {channel.connectedAccount}
                      </span>
                    )}
                    {channel.connectedAt && (
                      <span className="text-xs text-gray-400">
                        Connected: {new Date(channel.connectedAt).toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex gap-2">
                {channel.status === "connected" ? (
                  <button
                    onClick={() => handleDisconnect(channel.id)}
                    className="px-4 py-2 text-sm text-red-600 border border-red-200 rounded-md hover:bg-red-50"
                  >
                    Disconnect
                  </button>
                ) : (
                  <button
                    onClick={() => handleConnect(channel.id)}
                    disabled={channel.status === "connecting"}
                    className="px-4 py-2 text-sm bg-primary text-primary-foreground rounded-md hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {channel.status === "connecting" ? "Connecting..." : "Connect"}
                  </button>
                )}
              </div>
            </div>

            {channel.status === "connected" && (
              <div className="mt-4 pt-4 border-t border-gray-100">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
                  Webhook Configuration
                </p>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-500 w-24">Webhook URL:</span>
                    <code className="text-xs bg-gray-100 px-2 py-1 rounded flex-1">
                      {typeof window !== "undefined" ? window.location.origin : ""}/api/webhooks/{channel.id}
                    </code>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-500 w-24">Verify Token:</span>
                    <code className="text-xs bg-gray-100 px-2 py-1 rounded">
                      temochat_verify_token
                    </code>
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="mt-8 bg-accent rounded-lg border border-border p-6">
        <h3 className="text-sm font-semibold text-foreground mb-2">Setup Instructions</h3>
        <ul className="text-sm text-foreground space-y-1">
          <li>• <strong>Facebook:</strong> Create a Meta App at developers.facebook.com, add Messenger product, get Page Access Token.</li>
          <li>• <strong>Instagram:</strong> Link Instagram Business account to Facebook Page, add Instagram product to Meta App.</li>
          <li>• <strong>WhatsApp:</strong> Set up WhatsApp Business API via Meta Business Suite, get Phone Number ID and Access Token.</li>
        </ul>
      </div>
    </div>
  );
}
