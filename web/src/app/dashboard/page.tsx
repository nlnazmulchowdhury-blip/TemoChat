export default function OverviewPage() {
  return (
    <div className="p-6">
      <div className="mb-6">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">OVERVIEW</p>
        <h1 className="text-2xl font-bold text-gray-900">Overview</h1>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          { label: "Open conversations", value: "1" },
          { label: "Unread messages", value: "0" },
          { label: "Waiting customers", value: "1" },
          { label: "Done today", value: "0" },
        ].map((card) => (
          <div key={card.label} className="bg-white rounded-lg border border-gray-200 p-4">
            <p className="text-sm text-gray-500">{card.label}</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">{card.value}</p>
          </div>
        ))}
      </div>
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Recent activity</h2>
        <p className="text-sm text-gray-500">No recent activity to show.</p>
      </div>
    </div>
  );
}
