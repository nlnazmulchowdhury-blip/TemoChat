"use client";

import { useState, useEffect, useCallback } from "react";

interface ConfigItem {
  key: string;
  group: string;
  label: string;
  secret: boolean;
  configured: boolean;
  value: string;
  masked: string;
}

export default function AdminPage() {
  const [items, setItems] = useState<ConfigItem[]>([]);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  const fetchConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/config");
      const data = await res.json();
      setItems(data.items || []);
      const e: Record<string, string> = {};
      for (const it of data.items || []) e[it.key] = "";
      setEdits(e);
    } catch (err) {
      setError("Failed to load config");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchConfig();
  }, [fetchConfig]);

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const updates: Record<string, string> = {};
      for (const [k, v] of Object.entries(edits)) {
        if (v.trim() !== "") updates[k] = v.trim();
      }
      if (Object.keys(updates).length === 0) {
        setMessage("No changes to save.");
        setSaving(false);
        return;
      }
      const res = await fetch("/api/admin/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ updates }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Save failed");
      } else {
        setMessage(data.message || "Saved.");
        await fetchConfig();
      }
    } catch {
      setError("Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleTestGemini = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/admin/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ service: "gemini" }),
      });
      const data = await res.json();
      if (data.ok) setTestResult(`✅ Gemini OK: ${data.reply}`);
      else setTestResult(`❌ ${data.error || "Failed"}`);
    } catch {
      setTestResult("❌ Test failed");
    } finally {
      setTesting(false);
    }
  };

  const groups = Array.from(new Set(items.map((i) => i.group)));

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="mb-6">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">ADMIN</p>
        <h1 className="text-2xl font-bold text-gray-900">API Management</h1>
        <p className="text-sm text-gray-500 mt-1">
          Manage API keys and credentials. Changes are saved to .env.local; restart the dev server to apply.
        </p>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700">✕</button>
        </div>
      )}
      {message && (
        <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg text-sm text-green-700 flex items-center justify-between">
          <span>{message}</span>
          <button onClick={() => setMessage(null)} className="text-green-500 hover:text-green-700">✕</button>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-gray-500">Loading...</p>
      ) : (
        <>
          {groups.map((group) => (
            <div key={group} className="mb-6 bg-white rounded-2xl border border-gray-200 p-5">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">{group}</h2>
              <div className="space-y-3">
                {items
                  .filter((i) => i.group === group)
                  .map((it) => (
                    <div key={it.key} className="flex flex-col sm:flex-row sm:items-center gap-2">
                      <div className="sm:w-48">
                        <p className="text-sm font-medium text-gray-700">{it.label}</p>
                        <p className="text-[10px] text-gray-400 font-mono">{it.key}</p>
                      </div>
                      <div className="flex-1 flex items-center gap-2">
                        <span
                          className={`text-xs px-2 py-0.5 rounded-full border ${
                            it.configured
                              ? "text-green-700 bg-green-50 border-green-100"
                              : "text-gray-500 bg-gray-50 border-gray-200"
                          }`}
                        >
                          {it.configured ? "Configured" : "Not set"}
                        </span>
                        {it.configured && (
                          <span className="text-xs text-gray-400 font-mono">{it.masked}</span>
                        )}
                      </div>
                      <input
                        type={it.secret ? "password" : "text"}
                        value={edits[it.key] ?? ""}
                        onChange={(e) => setEdits((prev) => ({ ...prev, [it.key]: e.target.value }))}
                        placeholder={it.configured ? "Enter new value to replace" : "Enter value"}
                        className="sm:w-64 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#fcb800]"
                      />
                    </div>
                  ))}
              </div>
            </div>
          ))}

          <div className="flex items-center gap-3 mb-6">
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-5 py-2 text-sm text-white rounded-lg font-medium bg-[#fcb800] text-black hover:bg-[#e5a800] disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
            <button
              onClick={handleTestGemini}
              disabled={testing}
              className="px-5 py-2 text-sm text-gray-700 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50"
            >
              {testing ? "Testing..." : "Test Gemini"}
            </button>
          </div>

          {testResult && (
            <div className="mb-6 p-3 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700">
              {testResult}
            </div>
          )}

          <div className="bg-gray-50 rounded-2xl border border-gray-200 p-6">
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Webhook Endpoints</h3>
            <ul className="text-sm text-gray-600 space-y-1 font-mono text-xs">
              <li>POST /api/webhooks/facebook</li>
              <li>POST /api/webhooks/instagram</li>
              <li>POST /api/webhooks/whatsapp</li>
              <li>POST /api/webhooks/telegram</li>
            </ul>
            <h3 className="text-sm font-semibold text-gray-900 mt-4 mb-2">App API Endpoints</h3>
            <ul className="text-sm text-gray-600 space-y-1 font-mono text-xs">
              <li>POST /api/ai-reply — generate AI reply</li>
              <li>GET/POST /api/messages — inbox messages</li>
              <li>GET/POST /api/products — product catalog</li>
              <li>POST /api/sync — sync channel messages</li>
              <li>POST /api/admin/config — read/write API keys</li>
              <li>POST /api/admin/test — test a service</li>
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
