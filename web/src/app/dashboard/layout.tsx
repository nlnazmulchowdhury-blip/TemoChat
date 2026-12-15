"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const NAV_SECTIONS = [
  {
    label: "WORK",
    items: [
      { name: "Overview", href: "/dashboard", icon: "📊" },
      { name: "Inbox", href: "/dashboard/inbox", icon: "💬", badge: 1 },
      { name: "Notifications", href: "/dashboard/notifications", icon: "🔔", badge: 1 },
      { name: "Comments", href: "/dashboard/comments", icon: "💭" },
      { name: "Saved Replies", href: "/dashboard/saved-replies", icon: "⚡", tag: "Auto" },
      { name: "Orders", href: "/dashboard/orders", icon: "📦" },
      { name: "Analytics", href: "/dashboard/analytics", icon: "📈" },
      { name: "Call Desk", href: "/dashboard/calls", icon: "📞" },
      { name: "Tickets", href: "/dashboard/tickets", icon: "🎫" },
      { name: "Activity", href: "/dashboard/activity", icon: "🕐" },
      { name: "Announcements", href: "/dashboard/announcements", icon: "📢" },
    ],
  },
  {
    label: "GROW",
    items: [
      { name: "Follow-ups", href: "/dashboard/follow-ups", icon: "🔄" },
      { name: "Broadcasts", href: "/dashboard/broadcasts", icon: "📣" },
      { name: "Products", href: "/dashboard/products", icon: "🛍️" },
      { name: "Inventory", href: "/dashboard/inventory", icon: "📋" },
      { name: "Delivery", href: "/dashboard/delivery", icon: "🚚" },
      { name: "Offers", href: "/dashboard/offers", icon: "🏷️" },
      { name: "Posts", href: "/dashboard/posts", icon: "📝" },
      { name: "Knowledge", href: "/dashboard/knowledge", icon: "📚" },
      { name: "Website Chat", href: "/dashboard/website-chat", icon: "🌐" },
      { name: "Agent Desk", href: "/dashboard/agent-desk", icon: "🤖" },
      { name: "Social Desk", href: "/dashboard/social-desk", icon: "📱" },
    ],
  },
  {
    label: "SET UP",
    items: [
      { name: "Channels", href: "/dashboard/channels", icon: "🔗" },
      { name: "Business Details", href: "/dashboard/business", icon: "🏢" },
      { name: "Billing", href: "/dashboard/billing", icon: "💳" },
      { name: "Team", href: "/dashboard/team", icon: "👥" },
      { name: "Developers", href: "/dashboard/developers", icon: "💻" },
      { name: "Video Guide", href: "/dashboard/video-guide", icon: "🎬" },
    ],
  },
  {
    label: "HELP",
    items: [
      { name: "Help", href: "/dashboard/help", icon: "❓" },
      { name: "Feedback", href: "/dashboard/feedback", icon: "💬" },
    ],
  },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [onDuty, setOnDuty] = useState(true);

  return (
    <div className="flex h-screen bg-gray-50">
      <aside className="w-64 bg-white border-r border-gray-200 flex flex-col overflow-y-auto">
        <div className="p-4 border-b border-gray-200">
          <h1 className="text-xl font-bold text-gray-900">TemoChat</h1>
        </div>
        <nav className="flex-1 p-3 space-y-4">
          {NAV_SECTIONS.map((section) => (
            <div key={section.label}>
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider px-2 mb-1">
                {section.label}
              </p>
              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  const active = pathname === item.href;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={`flex items-center gap-2 px-2 py-1.5 rounded-md text-sm transition-colors ${
                          active
                            ? "bg-accent text-primary font-medium"
                            : "text-gray-700 hover:bg-gray-100"
                        }`}
                      >
                        <span>{item.icon}</span>
                        <span className="flex-1">{item.name}</span>
                        {item.badge && (
                          <span className="bg-red-500 text-white text-xs rounded-full px-1.5 py-0.5 min-w-[18px] text-center">
                            {item.badge}
                          </span>
                        )}
                        {item.tag && (
                          <span className="text-xs text-gray-400">{item.tag}</span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="p-3 border-t border-gray-200 space-y-2">
          <div className="text-xs text-gray-500">
            <p className="font-semibold text-gray-700">SIGNED IN ·</p>
            <p className="font-semibold text-gray-700">BUSINESS OWNER</p>
            <p className="truncate">nlnazmulchowdhury@gmail.com</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setOnDuty(!onDuty)}
              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                onDuty ? "bg-green-500" : "bg-gray-300"
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                  onDuty ? "translate-x-5" : "translate-x-0.5"
                }`}
              />
            </button>
            <span className="text-xs text-gray-600">On duty</span>
          </div>
          <button className="w-full text-xs text-gray-500 hover:text-gray-700 text-left px-2 py-1">
            Sign out
          </button>
        </div>
      </aside>
      <main className="flex-1 overflow-y-auto">{children}</main>
    </div>
  );
}
