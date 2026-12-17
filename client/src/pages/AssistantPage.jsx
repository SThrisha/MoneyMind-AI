import { useState } from "react";
import { aiApi } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatCurrency } from "../utils/format";

const QUICK_QUESTIONS = [
  "How much did I spend this month?",
  "Which category consumes most of my money?",
  "How much did I save this month?",
  "How much money is remaining in my budget?",
  "Compare this month with last month.",
  "Give me a summary of my financial situation.",
];

export default function AssistantPage() {
  const { activeWorkspace } = useAuth();
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const askQuestion = async (text) => {
    const q = (text ?? question).trim();
    if (!q || !activeWorkspace?.id) return;

    setError("");
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    if (!text) setQuestion("");
    setLoading(true);

    try {
      const res = await aiApi.ask(activeWorkspace.id, q);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: res.answer,
          provider: res.provider,
          facts: res.facts,
          suggestions: res.suggestions || [],
          disclaimer: res.disclaimer,
        },
      ]);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-4xl flex-col space-y-5 p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">AI Financial Assistant</h1>
        <p className="text-sm text-slate-500">
          Ask questions about {activeWorkspace?.name}. Answers use your verified workspace records.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            onClick={() => askQuestion(q)}
            disabled={loading}
            className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:border-emerald-400 hover:bg-emerald-50"
          >
            {q}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="min-h-[360px] space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        {messages.length === 0 ? (
          <div className="flex h-64 items-center justify-center text-center text-sm text-slate-400">
            Select a quick question above or ask anything about your income, expenses, budgets, or savings goals.
          </div>
        ) : (
          messages.map((msg, idx) => (
            <div
              key={idx}
              className={`rounded-xl p-4 text-sm ${
                msg.role === "user"
                  ? "ml-auto max-w-xl bg-emerald-600 text-white"
                  : "mr-auto max-w-2xl border border-slate-200 bg-slate-50 text-slate-800"
              }`}
            >
              <p className="whitespace-pre-line leading-relaxed">{msg.text}</p>

              {msg.facts && (
                <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-white p-2.5 text-xs text-slate-700">
                  <div>
                    <span className="text-slate-400">Income: </span>
                    <strong>{formatCurrency(msg.facts.currentMonth.income)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Expenses: </span>
                    <strong>{formatCurrency(msg.facts.currentMonth.expenses)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Balance: </span>
                    <strong>{formatCurrency(msg.facts.totalBalance)}</strong>
                  </div>
                </div>
              )}

              {msg.suggestions?.length > 0 && (
                <div className="mt-3 space-y-1 border-t border-slate-200 pt-2 text-xs text-slate-600">
                  <p className="font-semibold text-slate-700">Suggestions:</p>
                  {msg.suggestions.map((s, sIdx) => (
                    <p key={sIdx}>• {s}</p>
                  ))}
                </div>
              )}

              {msg.disclaimer && (
                <p className="mt-2 text-[11px] text-slate-400">
                  {msg.provider} • {msg.disclaimer}
                </p>
              )}
            </div>
          ))
        )}

        {loading && <p className="text-xs text-slate-400">Analyzing workspace records...</p>}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          askQuestion();
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about your spending, budgets, or savings..."
          className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm focus:border-emerald-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
        >
          Ask
        </button>
      </form>
    </div>
  );
}
