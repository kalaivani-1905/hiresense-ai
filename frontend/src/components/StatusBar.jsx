import { useState } from "react";
import { Database, RefreshCw, Server, Sparkles } from "lucide-react";
import { api } from "../services/api";
import UserProfileMenu from "./UserProfileMenu";

function Badge({ ok, icon: Icon, label, value, title }) {
  return (
    <div
      title={title}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
        ok
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-amber-200 bg-amber-50 text-amber-800"
      }`}
    >
      <Icon className="h-3.5 w-3.5" />
      <span className="text-slate-600">{label}:</span>
      <span>{value}</span>
    </div>
  );
}

export default function StatusBar({
  health,
  healthError,
  loading,
  onRefresh,
  recruiter,
  onLogout,
  loggingOut,
}) {
  const [checkingLlm, setCheckingLlm] = useState(false);
  const [llmCheckResult, setLlmCheckResult] = useState(null);

  const apiOk = Boolean(health) && !healthError;
  const mongoOk = Boolean(health?.mongodb_connected);
  const llmOk = Boolean(health?.llm_configured);

  async function handleValidateLlm() {
    if (!recruiter) return;
    setCheckingLlm(true);
    try {
      const res = await api.validateLlm();
      setLlmCheckResult(res);
    } catch (err) {
      setLlmCheckResult({ ok: false, message: err.message || "LLM check failed." });
    } finally {
      setCheckingLlm(false);
    }
  }

  return (
    <div className="border-b border-slate-200 bg-white px-4 py-2.5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            ok={apiOk}
            icon={Server}
            label="API"
            value={apiOk ? "Online" : "Offline"}
          />
          <Badge
            ok={mongoOk}
            icon={Database}
            label="MongoDB"
            value={mongoOk ? "Connected" : "Disconnected"}
          />
          <button
            type="button"
            onClick={handleValidateLlm}
            disabled={checkingLlm || !recruiter}
            title={
              health?.llm_message ||
              "Click to validate LLM API connectivity (keys are never exposed)"
            }
            className="rounded-full focus:outline-none disabled:cursor-default"
          >
            <Badge
              ok={llmCheckResult ? llmCheckResult.ok : llmOk}
              icon={Sparkles}
              label="LLM"
              value={
                checkingLlm
                  ? "Checking..."
                  : llmOk
                  ? `${health.llm_provider} (${health.llm_model || "model"})`
                  : "Fallback mode"
              }
            />
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setLlmCheckResult(null);
              onRefresh();
            }}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <UserProfileMenu
            recruiter={recruiter}
            onLogout={onLogout}
            loggingOut={loggingOut}
          />
        </div>
      </div>
      {llmCheckResult && (
        <div
          className={`mt-2 flex items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-xs ${
            llmCheckResult.ok
              ? "bg-emerald-50 text-emerald-800"
              : "bg-amber-50 text-amber-900"
          }`}
        >
          <span>{llmCheckResult.message}</span>
          <button
            type="button"
            onClick={() => setLlmCheckResult(null)}
            className="font-semibold underline hover:no-underline"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
