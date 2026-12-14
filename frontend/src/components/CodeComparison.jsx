
import React from "react";

export default function CodeComparison({
  originalCode = "",
  suggestedCode = "",
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="rounded-lg border border-red-300 overflow-hidden">
        <div className="bg-red-50 px-4 py-2 font-semibold text-red-700">
          Original Code
        </div>
        <pre className="p-4 overflow-auto text-sm bg-slate-950 text-white">
          <code>{originalCode}</code>
        </pre>
      </div>

      <div className="rounded-lg border border-green-300 overflow-hidden">
        <div className="bg-green-50 px-4 py-2 font-semibold text-green-700">
          Suggested Fix
        </div>
        <pre className="p-4 overflow-auto text-sm bg-slate-950 text-white">
          <code>{suggestedCode}</code>
        </pre>
      </div>
    </div>
  );
}
