"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const NAV_SECTIONS = [
  {
    label: "WORKSPACE",
    items: [
      { name: "Overview", href: "/dashboard", icon: "bi-bar-chart-line" },
      { name: "Inbox", href: "/dashboard/inbox", icon: "bi-chat-dots", badge: 12 },
      { name: "Contacts & CRM", href: "/dashboard/orders", icon: "bi-people" },
    ],
  },
  {
    label: "ADMIN",
    items: [
      { name: "API Management", href: "/dashboard/admin", icon: "bi-key" },
      { name: "Channels", href: "/dashboard/channels", icon: "bi-plug" },
    ],
  },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [onDuty, setOnDuty] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [channelStatus, setChannelStatus] = useState<Record<string, boolean>>({});

  useEffect(() => {
    fetch("/api/channels")
      .then((r) => r.json())
      .then((data) => {
        if (data.channels) {
          const s: Record<string, boolean> = {};
          for (const id of ["facebook", "instagram", "whatsapp"]) {
            s[id] = !!data.channels[id]?.connected;
          }
          setChannelStatus(s);
        }
      })
      .catch(() => {});
  }, []);

  return (
    <div className="flex h-screen bg-gray-100">
      {/* Sidebar: collapsed (icons only) by default, expands on hover */}
      <aside
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => setExpanded(false)}
        className={`fixed left-0 top-0 h-screen bg-[#0f172a] text-white flex flex-col z-40 transition-all duration-200 ease-out overflow-hidden ${
          expanded ? "w-64 shadow-2xl" : "w-16"
        }`}
      >
        <div
          className={`p-4 flex items-center gap-2 border-b border-white/10 shrink-0 ${
            expanded ? "" : "justify-center"
          }`}
        >
          <div className="w-9 h-9 rounded-lg bg-[#fcb800] flex items-center justify-center shrink-0">
            <i className="bi bi-chat-dots-fill text-black text-lg"></i>
          </div>
          <div
            className={`transition-opacity duration-150 ${
              expanded ? "opacity-100" : "opacity-0 w-0 overflow-hidden"
            }`}
          >
            <h1 className="text-lg font-bold leading-tight whitespace-nowrap">TemoChat</h1>
            <p className="text-[10px] text-gray-400 whitespace-nowrap">AI Customer Support</p>
          </div>
        </div>
        {/* Channels connect (top option) */}
        <div className="p-3 border-b border-white/10">
          <Link
            href="/dashboard/channels"
            title={!expanded ? "Connect channels" : undefined}
            className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors text-gray-300 hover:bg-white/5 ${
              expanded ? "" : "justify-center px-0"
            }`}
          >
            <i className="bi bi-plug text-base shrink-0"></i>
            <span
              className={`flex-1 truncate transition-opacity duration-150 ${
                expanded ? "opacity-100" : "opacity-0 w-0 overflow-hidden"
              }`}
            >
              Connect channels
            </span>
          </Link>
          {expanded && (
            <div className="flex items-center gap-3 px-3 mt-1">
              {[
                { id: "facebook", icon: "bi-facebook", color: "#1877f2" },
                { id: "instagram", icon: "bi-instagram", color: "#e4405f" },
                { id: "whatsapp", icon: "bi-whatsapp", color: "#25d366" },
              ].map((c) => (
                <div key={c.id} className="flex items-center gap-1 text-xs text-gray-400" title={c.id}>
                  <i className={`bi ${c.icon}`} style={{ color: channelStatus[c.id] ? c.color : "#6b7280" }}></i>
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      channelStatus[c.id] ? "bg-green-500" : "bg-gray-600"
                    }`}
                  ></span>
                </div>
              ))}
            </div>
          )}
          {!expanded && (
            <div className="flex flex-col items-center gap-1 mt-1">
              {[
                { id: "facebook", color: "#1877f2" },
                { id: "instagram", color: "#e4405f" },
                { id: "whatsapp", color: "#25d366" },
              ].map((c) => (
                <span
                  key={c.id}
                  className={`w-1.5 h-1.5 rounded-full ${
                    channelStatus[c.id] ? "bg-green-500" : "bg-gray-600"
                  }`}
                ></span>
              ))}
            </div>
          )}
        </div>
        <nav className="flex-1 p-3 space-y-5 overflow-y-auto">
          {NAV_SECTIONS.map((section) => (
            <div key={section.label}>
              <p
                className={`text-[10px] font-semibold text-gray-500 uppercase tracking-wider px-2 mb-2 whitespace-nowrap transition-opacity duration-150 ${
                  expanded ? "opacity-100" : "opacity-0"
                }`}
              >
                {section.label}
              </p>
              <ul className="space-y-0.5">
                {section.items.map((item, idx) => {
                  const active = pathname === item.href;
                  return (
                    <li key={`${item.href}-${idx}`} className="relative">
                      <Link
                        href={item.href}
                        title={!expanded ? item.name : undefined}
                        className={`relative flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors ${
                          expanded ? "" : "justify-center px-0"
                        } ${
                          active
                            ? "bg-[#fcb800] text-black font-semibold"
                            : "text-gray-300 hover:bg-white/5"
                        }`}
                      >
                        <i className={`bi ${item.icon} text-base shrink-0`}></i>
                        <span
                          className={`flex-1 truncate transition-opacity duration-150 ${
                            expanded ? "opacity-100" : "opacity-0 w-0 overflow-hidden"
                          }`}
                        >
                          {item.name}
                        </span>
                        {item.badge && expanded && (
                          <span className="bg-red-500 text-white text-[10px] rounded-full px-1.5 py-0.5 min-w-[18px] text-center font-bold">
                            {item.badge}
                          </span>
                        )}
                        {item.badge && !expanded && (
                          <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full"></span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        {/* Upgrade card: only when expanded */}
        {expanded && (
          <div className="p-3">
            <div className="rounded-xl bg-gradient-to-br from-[#1e293b] to-[#0f172a] border border-white/10 p-4 text-center">
              <i className="bi bi-crown text-2xl mb-1"></i>
              <p className="font-semibold text-sm">Upgrade to Pro</p>
              <p className="text-[10px] text-gray-400 mb-3">Get more power with advanced features</p>
              <button className="w-full bg-[#fcb800] text-black text-xs font-semibold rounded-lg py-2 hover:bg-[#e5a800] transition-colors">
                Upgrade Now →
              </button>
            </div>
          </div>
        )}
        <div
          className={`p-3 border-t border-white/10 space-y-2 transition-opacity duration-150 ${
            expanded ? "opacity-100" : "opacity-0 overflow-hidden h-0 p-0"
          }`}
        >
          <div className="text-[10px] text-gray-400">
            <p className="font-semibold text-gray-300">SIGNED IN ·</p>
            <p className="font-semibold text-gray-300">BUSINESS OWNER</p>
            <p className="truncate">nlnazmulchowdhury@gmail.com</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setOnDuty(!onDuty)}
              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                onDuty ? "bg-green-500" : "bg-gray-600"
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                  onDuty ? "translate-x-5" : "translate-x-0.5"
                }`}
              />
            </button>
            <span className="text-xs text-gray-300">On duty</span>
          </div>
          <button className="w-full text-xs text-gray-400 hover:text-gray-200 text-left px-2 py-1">
            Sign out
          </button>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex-1 flex flex-col overflow-hidden ml-16">
        {/* Top header */}
        <header className="h-14 bg-white border-b border-gray-200 flex items-center gap-4 px-4 shrink-0">
          <button className="flex items-center gap-2 px-3 py-1.5 border border-gray-200 rounded-lg text-sm text-gray-700 hover:bg-gray-50">
            <i className="bi bi-shop"></i>
            <span className="font-medium">TemoBay Store</span>
            <span className="text-gray-400">▾</span>
          </button>
          <div className="flex-1 max-w-md">
            <div className="relative">
              <i className="bi bi-search absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"></i>
              <input
                type="text"
                placeholder="Search conversations... (Ctrl + K)"
                className="w-full pl-9 pr-3 py-1.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#fcb800]"
              />
            </div>
          </div>
          <div className="flex items-center gap-3 ml-auto">
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-green-50 text-green-700 rounded-full text-xs font-medium">
              <span className="w-2 h-2 rounded-full bg-green-500"></span>
              AI Active
            </div>
            <button className="relative p-2 text-gray-600 hover:bg-gray-100 rounded-lg">
              <i className="bi bi-bell"></i>
              <span className="absolute top-1 right-1 w-4 h-4 bg-red-500 text-white text-[9px] rounded-full flex items-center justify-center font-bold">3</span>
            </button>
            <button className="flex items-center gap-2 px-2 py-1 hover:bg-gray-100 rounded-lg">
              <div className="w-8 h-8 rounded-full bg-[#fcb800] flex items-center justify-center text-black font-bold text-sm">N</div>
              <span className="text-sm font-medium text-gray-700">Nazmul</span>
              <span className="text-gray-400 text-xs">▾</span>
            </button>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}