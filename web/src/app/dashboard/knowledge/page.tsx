export default function KnowledgePage() {
  return (
    <div className="p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">WHAT THE AI CAN LOOK UP</p>
          <h1 className="text-2xl font-bold text-gray-900">Knowledge</h1>
        </div>
        <button className="px-4 py-2 bg-primary text-primary-foreground text-sm rounded-md hover:bg-primary/90">
          + Add
        </button>
      </div>
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <div className="text-center py-12">
          <p className="text-gray-500 text-sm">Nothing uploaded yet</p>
          <p className="text-gray-400 text-xs mt-1">
            Add documents the AI can look up when answering customer questions.
          </p>
        </div>
      </div>
    </div>
  );
}
