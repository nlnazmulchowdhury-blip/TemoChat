"use client";

import { useState, useEffect, useCallback } from "react";

type ChannelStatus = "disconnected" | "connecting" | "connected" | "expired" | "error";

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
    name: "Facebook Messenger",
    icon: "bi-facebook",
    description: "Receive and reply to messages from your Facebook Page inbox.",
    status: "disconnected",
  },
  {
    id: "instagram",
    name: "Instagram Direct",
    icon: "bi-instagram",
    description: "Manage Instagram DMs from your business account.",
    status: "disconnected",
  },
  {
    id: "whatsapp",
    name: "WhatsApp Business",
    icon: "bi-whatsapp",
    description: "Chat with customers on WhatsApp.",
    status: "disconnected",
  },
  {
    id: "telegram",
    name: "Telegram Bot",
    icon: "bi-telegram",
    description: "Receive and reply to messages via a Telegram bot.",
    status: "disconnected",
  },
  {
    id: "telegram-personal",
    name: "Telegram Personal",
    icon: "bi-telegram",
    description: "Connect your personal Telegram account and manage conversations.",
    status: "disconnected",
  },
];

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || (typeof window !== "undefined" ? window.location.origin : "");

function TelegramPersonalPanel() {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [needsPassword, setNeedsPassword] = useState(false);
  const [qrData, setQrData] = useState<string | null>(null);
  const [status, setStatus] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const refreshStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/telegram-personal/status");
      const data = await res.json();
      setStatus(data);
      if (data.qr?.token) {
        const url = `tg://login?token=${data.qr.token.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
        setQrData(url);
      }
      if (data.status === "connected") {
        setSuccess(`Connected as ${data.account?.username || data.account?.firstName || "account"}.`);
      }
    } catch {}
  }, []);

  useEffect(() => {
    refreshStatus();
    const t = setInterval(refreshStatus, 3000);
    return () => clearInterval(t);
  }, [refreshStatus]);

  const startPhone = async () => {
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/telegram-personal/auth", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "phone_start", phone }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Failed"); return; }
      setSuccess("Code sent. Enter the verification code.");
    } catch { setError("Failed"); }
    finally { setBusy(false); }
  };

  const submitCode = async () => {
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/telegram-personal/auth", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "phone_code", code }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Failed"); return; }
      if (data.needsPassword) { setNeedsPassword(true); setSuccess("Enter your 2FA password."); }
      else { setSuccess("Connected."); setCode(""); }
    } catch { setError("Failed"); }
    finally { setBusy(false); }
  };

  const submitPassword = async () => {
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/telegram-personal/auth", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "password", password }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Failed"); return; }
      setSuccess("Connected."); setPassword(""); setNeedsPassword(false);
    } catch { setError("Failed"); }
    finally { setBusy(false); }
  };

  const startQr = async () => {
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/telegram-personal/auth", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "qr_start" }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Failed"); return; }
      setSuccess("Scan the QR code with your Telegram app.");
    } catch { setError("Failed"); }
    finally { setBusy(false); }
  };

  const configured = status?.configured !== false;

  return (
    <div className="mt-4 pt-4 border-t border-gray-100 space-y-4">
      {!configured && (
        <p className="text-xs text-red-600">
          Set TELEGRAM_API_ID and TELEGRAM_API_HASH in your environment first.
        </p>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
      {success && <p className="text-xs text-green-600">{success}</p>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Phone login */}
        <div className="space-y-2">
          <p className="text-sm font-medium text-gray-700">Continue with Phone Number</p>
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+8801XXXXXXXXX"
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#fcb800]"
          />
          <button onClick={startPhone} disabled={busy || !phone.trim()} className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg disabled:opacity-50">
            Send Code
          </button>
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Verification code"
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#fcb800]"
          />
          <button onClick={submitCode} disabled={busy || !code.trim()} className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg disabled:opacity-50">
            Verify Code
          </button>
          {needsPassword && (
            <>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="2FA password"
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#fcb800]"
              />
              <button onClick={submitPassword} disabled={busy || !password} className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg disabled:opacity-50">
                Submit Password
              </button>
            </>
          )}
        </div>

        {/* QR login */}
        <div className="space-y-2">
          <p className="text-sm font-medium text-gray-700">Continue with QR Code</p>
          <button onClick={startQr} disabled={busy} className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg disabled:opacity-50">
            Generate QR
          </button>
          {status?.qrImage && (
            <img src={status.qrImage} alt="Telegram login QR" className="w-40 h-40 border rounded" />
          )}
          {status?.qr?.token && (
            <div className="text-xs text-gray-600 break-all bg-gray-100 p-2 rounded">
              tg://login?token={status.qr.token}
            </div>
          )}
          <p className="text-xs text-gray-400">Use the Telegram app to scan the login QR.</p>
      <p className="text-xs text-amber-600 mt-1">Secret chats are not fully supported by MTProto sync; only limited metadata may appear.</p>
        </div>
      </div>

      {status?.account && (
        <div className="flex items-center gap-3 mt-2 text-xs text-gray-600">
          {status.account.photo && (
            <img src={status.account.photo} alt="profile" className="w-10 h-10 rounded-full object-cover" />
          )}
          <div>
            <div className="font-medium text-gray-800">{status.account.firstName} {status.account.lastName}</div>
            <div>@{status.account.username || "—"} · ID {status.account.id}</div>
            <div>{status.account.phone || ""}</div>
            {status.account.lastSynced && <div>Last synced: {status.account.lastSynced}</div>}
            <div>Status: {status.status}</div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ChannelsPage() {
  const [channels, setChannels] = useState<Channel[]>(INITIAL_CHANNELS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Token-based connection form state (advanced)
  const [showAdvanced, setShowAdvanced] = useState<string | null>(null);
  const [tokenInput, setTokenInput] = useState("");
  const [pageIdInput, setPageIdInput] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [igSyncError, setIgSyncError] = useState<string | null>(null);

  const fetchChannels = useCallback(async () => {
    try {
      const res = await fetch("/api/channels");
      const data = await res.json();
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
      // Telegram Personal has its own 5-state status endpoint.
      try {
        const tgRes = await fetch("/api/telegram-personal/status");
        const tgData = await tgRes.json();
        if (tgData?.status) {
          setChannels((prev) =>
            prev.map((ch) =>
              ch.id === "telegram-personal"
                ? { ...ch, status: tgData.status as ChannelStatus }
                : ch
            )
          );
        }
      } catch {}
    } catch (e) {
      console.error("Failed to fetch channels:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchChannels();

    const params = new URLSearchParams(window.location.search);
    const connected = params.get("connected");
    const oauthError = params.get("error");
    const page = params.get("page");

    if (connected) {
      setSuccess(`Connected ${connected}${page ? ` (${page})` : ""} successfully.`);
      fetchChannels();
      try { fetch("/api/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) }); } catch {}
      window.history.replaceState({}, "", "/dashboard/channels");
    }
    if (oauthError) {
      setError(`Connection failed: ${oauthError}`);
      window.history.replaceState({}, "", "/dashboard/channels");
    }
  }, [fetchChannels]);

  // Check whether Instagram is actually usable (linked professional account)
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ channel: "instagram" }),
        });
        const data = await res.json();
        const err = data?.results?.instagram?.error;
        setIgSyncError(err || null);
      } catch (e) {
        setIgSyncError(null);
      }
    })();
  }, []);

  const handleOAuthConnect = (id: string) => {
    if (id === "facebook") {
      const appId = process.env.NEXT_PUBLIC_FACEBOOK_APP_ID || "";
      const configId = process.env.NEXT_PUBLIC_FACEBOOK_CONFIG_ID || "";
      const redirectUri = encodeURIComponent(`${APP_URL}/api/auth/facebook/callback`);
      const scope = encodeURIComponent("pages_messaging,pages_manage_metadata,pages_show_list,instagram_basic,instagram_manage_messages");
      let url = `https://www.facebook.com/v18.0/dialog/oauth?client_id=${appId}&redirect_uri=${redirectUri}&response_type=code`;
      if (configId) {
        url += `&config_id=${configId}`;
      } else {
        url += `&scope=${scope}`;
      }
      window.location.href = url;
    }
  };

  const handleTokenConnect = async (channelId: string) => {
    if (!tokenInput.trim()) {
      setError("Please enter an access token.");
      return;
    }
    if (channelId === "whatsapp" && !pageIdInput.trim()) {
      setError("Please enter a Phone Number ID for WhatsApp.");
      return;
    }

    setConnecting(true);
    setError(null);
    setSuccess(null);

    try {
      const body: Record<string, string> = {
        channel: channelId,
        action: "connect",
        token: tokenInput.trim(),
      };
      if (channelId === "whatsapp") {
        body.pageId = pageIdInput.trim();
      }

      const res = await fetch("/api/channels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Connection failed.");
        return;
      }

      setSuccess(data.message || `${channelId} connected successfully.`);
      setTokenInput("");
      setPageIdInput("");
      setShowAdvanced(null);
      await fetchChannels();
      try { await fetch("/api/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) }); } catch {}
    } catch (e) {
      setError("Connection failed. Please try again.");
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async (id: string) => {
    try {
      await fetch("/api/channels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: id, action: "disconnect" }),
      });
      await fetchChannels();
      setSuccess(`${id} disconnected.`);
    } catch (error) {
      console.error("Disconnect error:", error);
      setError("Disconnect failed.");
    }
  };

  const channelColor = (id: string) => {
    switch (id) {
      case "facebook": return "#1877f2";
      case "instagram": return "#e4405f";
      case "whatsapp": return "#25d366";
      case "telegram": return "#0088cc";
      case "telegram-personal": return "#0088cc";
      default: return "#6b7280";
    }
  };

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="mb-6 text-center">
        <h1 className="text-2xl font-bold text-gray-900">Connect your channels</h1>
        <p className="text-sm text-gray-500 mt-1">
          Connect Messenger, Instagram and WhatsApp to start receiving customer messages.
        </p>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700">✕</button>
        </div>
      )}
      {success && (
        <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg text-sm text-green-700 flex items-center justify-between">
          <span>{success}</span>
          <button onClick={() => setSuccess(null)} className="text-green-500 hover:text-green-700">✕</button>
        </div>
      )}

      <div className="space-y-4">
        {channels.map((channel) => {
          const connected = channel.status === "connected";
          return (
            <>
            <div
              key={channel.id}
              className="bg-white rounded-2xl border border-gray-200 p-5 flex items-center gap-4"
            >
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 text-white text-2xl"
                style={{ backgroundColor: channelColor(channel.id) }}
              >
                <i className={`bi ${channel.icon}`}></i>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold text-gray-900">{channel.name}</h2>
                  {(() => {
                    const st = channel.status;
                    const badge =
                      st === "connected"
                        ? { cls: "text-green-700 bg-green-50 border-green-100", icon: "bi-check-circle-fill", label: "Connected" }
                        : st === "connecting"
                        ? { cls: "text-amber-700 bg-amber-50 border-amber-100", icon: "bi-arrow-repeat", label: "Connecting" }
                        : st === "expired"
                        ? { cls: "text-orange-700 bg-orange-50 border-orange-100", icon: "bi-clock-history", label: "Connection Expired" }
                        : st === "error"
                        ? { cls: "text-red-700 bg-red-50 border-red-100", icon: "bi-x-circle-fill", label: "Connection Error" }
                        : { cls: "text-gray-600 bg-gray-50 border-gray-100", icon: "bi-dash-circle", label: "Not Connected" };
                    return (
                      <span className={`inline-flex items-center gap-1 text-xs font-medium border rounded-full px-2 py-0.5 ${badge.cls}`}>
                        <i className={`bi ${badge.icon}`}></i> {badge.label}
                      </span>
                    );
                  })()}
                </div>
                <p className="text-sm text-gray-500 mt-0.5">{channel.description}</p>
                {connected && channel.connectedAccount && (
                  <p className="text-xs text-gray-400 mt-1">Account: {channel.connectedAccount}</p>
                )}
                {channel.id === "instagram" && igSyncError && (
                  <p className="text-xs text-red-600 mt-1">
                    Instagram not ready: {igSyncError}. Link a professional Instagram account to your Facebook Page in Meta Business Suite.
                  </p>
                )}
              </div>
              <div className="flex flex-col items-end gap-2 shrink-0">
                {connected ? (
                  <button
                    onClick={() => handleDisconnect(channel.id)}
                    className="px-4 py-2 text-sm text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50"
                  >
                    Disconnect
                  </button>
                ) : (
                  <>
                    {channel.id === "facebook" && (
                      <button
                        onClick={() => handleOAuthConnect(channel.id)}
                        className="px-5 py-2 text-sm text-white rounded-lg font-medium"
                        style={{ backgroundColor: channelColor(channel.id) }}
                      >
                        Connect
                      </button>
                    )}
                    {channel.id !== "facebook" && (
                      <button
                        onClick={() => setShowAdvanced(showAdvanced === channel.id ? null : channel.id)}
                        className="px-5 py-2 text-sm text-white rounded-lg font-medium"
                        style={{ backgroundColor: channelColor(channel.id) }}
                      >
                        Connect
                      </button>
                    )}
                  </>
                )}
                {!connected && (
                  <button
                    onClick={() => setShowAdvanced(showAdvanced === channel.id ? null : channel.id)}
                    className="text-xs text-gray-400 hover:text-gray-600"
                  >
                    {showAdvanced === channel.id ? "Hide advanced" : "Advanced settings"}
                  </button>
                )}
              </div>
            </div>

            {/* Advanced token form */}
            {!connected && showAdvanced === channel.id && channel.id !== "telegram-personal" && (
              <div className="mt-4 pt-4 border-t border-gray-100 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    {channel.id === "whatsapp" ? "Access Token" : "Page Access Token"}
                  </label>
                  <input
                    type="password"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder={channel.id === "whatsapp" ? "WhatsApp Access Token" : "EAAO..."}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#fcb800]"
                  />
                </div>
                {channel.id === "whatsapp" && (
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Phone Number ID</label>
                    <input
                      type="text"
                      value={pageIdInput}
                      onChange={(e) => setPageIdInput(e.target.value)}
                      placeholder="1234567890"
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#fcb800]"
                    />
                  </div>
                )}
                {channel.id === "facebook" && (
                  <p className="text-xs text-gray-500">
                    Get your Page Access Token from{" "}
                    <a href="https://developers.facebook.com/tools/explorer/" target="_blank" rel="noopener noreferrer" className="text-[#fcb800] hover:underline">
                      Graph API Explorer
                    </a>
                    . Required permissions: pages_messaging, pages_manage_metadata
                  </p>
                )}
                <button
                  onClick={() => handleTokenConnect(channel.id)}
                  disabled={connecting}
                  className="px-4 py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
                >
                  {connecting ? "Verifying..." : "Connect"}
                </button>
              </div>
            )}

            {/* Telegram Personal auth panel */}
            {!connected && showAdvanced === channel.id && channel.id === "telegram-personal" && (
              <TelegramPersonalPanel />
            )}

            {/* Webhook info (connected) */}
            {connected && (
              <div className="mt-4 pt-4 border-t border-gray-100">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Webhook Configuration</p>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-500 w-24">Webhook URL:</span>
                    <code className="text-xs bg-gray-100 px-2 py-1 rounded flex-1 break-all">{APP_URL}/api/webhooks/{channel.id}</code>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-500 w-24">Verify Token:</span>
                    <code className="text-xs bg-gray-100 px-2 py-1 rounded">temochat_verify_token</code>
                  </div>
                </div>
                <p className="text-xs text-gray-400 mt-2">Configure this in your Meta App dashboard to receive messages.</p>
              </div>
            )}
          </>
        );
      })}
      </div>

      <div className="mt-8 bg-gray-50 rounded-2xl border border-gray-200 p-6">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">How to connect</h3>
        <ul className="text-sm text-gray-600 space-y-2">
          <li><strong>Facebook Messenger:</strong> Click Connect and sign in with Facebook, then select your Page.</li>
          <li><strong>Instagram:</strong> Link Instagram Business to your Facebook Page; DMs arrive via the same webhook.</li>
          <li><strong>WhatsApp:</strong> Open Advanced settings and enter your Access Token and Phone Number ID.</li>
          <li><strong>Telegram:</strong> Create a bot with @BotFather, then open Advanced settings and paste the bot token.</li>
        </ul>
      </div>
    </div>
  );
}