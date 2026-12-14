
import { useState } from "react";
import { apiRequest } from "../services/api";
import CodeComparison from "./CodeComparison";

export default function FixSuggestion({ finding, sourceCode }) {
  const [loading, setLoading] = useState(false);
  const [suggestion, setSuggestion] = useState(null);
  const [error, setError] = useState("");

  const generateSuggestion = async () => {
    try {
      setLoading(true);
      setError("");
      setSuggestion(null);

      const data = await apiRequest("/auto-fix/suggest", {
        method: "POST",
        body: JSON.stringify({
          finding,
          source_code: sourceCode,
        }),
      });

      setSuggestion(data.suggestion);
    } catch (err) {
      setError(err.message || "Failed to generate suggestion");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <button
        onClick={generateSuggestion}
        disabled={loading || !sourceCode}
        className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
      >
        {loading ? "Generating..." : "Generate AI Fix"}
      </button>

      {error && (
        <p className="text-sm text-red-600">{error}</p>
      )}

      {suggestion && (
        <div className="space-y-4 rounded-lg border p-4">
          <div>
            <h3 className="font-semibold">AI Explanation</h3>
            <p>{suggestion.explanation}</p>
          </div>

          <div>
            <h3 className="font-semibold">Potential Impact</h3>
            <p>{suggestion.impact}</p>
          </div>

          <div>
            <h3 className="font-semibold">Fix Summary</h3>
            <p>{suggestion.fix_summary}</p>
          </div>

          <CodeComparison
            originalCode={sourceCode}
            suggestedCode={suggestion.suggested_code}
          />

          <p className="text-xs text-amber-700">
            Review the suggested code before applying it.
            This suggestion does not modify your repository.
          </p>
        </div>
      )}
    </div>
  );
}
