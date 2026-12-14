import { useState, useEffect } from "react";
import {
  Code2,
  TestTube2,
  BookOpen,
  X,
  ChevronRight,
  Play,
  Pause,
  CheckCircle2,
  Save,
  ShieldCheck,
  Activity,
  Bot,
  RotateCcw
} from "lucide-react";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

async function agentRequest(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (!response.ok) {
    throw new Error(`Request failed (${response.status})`);
  }

  return response.json();
}
const initialAgents = [
  {
    id: "security",
    name: "Security Agent",
    role: "Vulnerability detection",
    description: "Reviews code for security risks and maps findings to known security standards.",
    color: "red",
    icon: ShieldCheck,
    status: "Live",
    version: "1.0.0",
    capabilities: ["Semgrep security analysis","Bandit Python analysis","Gitleaks secret detection","security explanations"],
    config: { sensitivity: "High", maxFindings: 20 }
  },
  {
    id: "quality",
    name: "Code Quality Agent",
    role: "Code quality analysis",
    description: "Identifies maintainability issues, risky patterns, and code-quality problems.",
    color: "blue",
    icon: Code2,
    status: "Beta",
    version: "0.9.0",
    capabilities: ["Ruff static analysis","Python linting","Code quality findings","Severity-based reporting"],
    config: { sensitivity: "Medium", maxFindings: 15 }
  },
  {
    id: "testing",
    name: "Test Gap Agent",
    role: "Test coverage recommendations",
    description: "Finds missing test scenarios and recommends useful test cases.",
    color: "emerald",
    icon: TestTube2,
    status: "Beta",
    version: "0.8.0",
capabilities: ["Python AST analysis","Potential missing tests","Control-flow inspection","Test recommendations"],    
config: { sensitivity: "Medium", maxFindings: 12 }
  },
  {
    id: "documentation",
    name: "Documentation Agent",
    role: "Documentation review",
    description: "Checks documentation quality and identifies missing technical explanations.",
    color: "amber",
    icon: BookOpen,
    status: "Beta",
    version: "0.8.0",
    capabilities: ["Module docstring checks","Class docstring checks","Function docstring checks","Documentation recommendations"
],
    config: { sensitivity: "Low", maxFindings: 10 }
  }
];

const colorStyles = {
  red: "border-red-500/30 bg-red-500/10 text-red-300",
  blue: "border-blue-500/30 bg-blue-500/10 text-blue-300",
  emerald: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  amber: "border-amber-500/30 bg-amber-500/10 text-amber-300"
};


function AgentManagement() {
  const [agents, setAgents] = useState(initialAgents);
  const [selectedId, setSelectedId] = useState("security");
  const [tab, setTab] = useState("capabilities");
  const [notice, setNotice] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [activity, setActivity] = useState([]);
  const [activityLoading, setActivityLoading] = useState(false);

  const selected =
    agents.find((agent) => agent.id === selectedId) ||
    agents[0];

  const activeCount = agents.filter(
    (agent) => agent.enabled === true
  ).length;

  // Fetch persistent agent settings
  const loadAgents = async () => {
    setLoading(true);
    setError("");

    try {
      const data = await agentRequest("/agents");

      const mergedAgents = initialAgents.map((localAgent) => {
        const backendAgent = data.agents.find(
          (agent) => agent.id === localAgent.id
        );

        if (!backendAgent) {
          throw new Error(
            `Missing backend agent: ${localAgent.id}`
          );
        }

        return {
          ...localAgent,
          ...backendAgent,
        };
      });

      setAgents(mergedAgents);
      setConnected(true);
    } catch (err) {
      setConnected(false);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAgents();
  }, []);

  // Fetch real activity history
  useEffect(() => {
    if (!connected || tab !== "activity") return;

    let cancelled = false;

    const loadActivity = async () => {
      setActivity([]);
      setActivityLoading(true);
      setError("");

      try {
        const data = await agentRequest(
          `/agents/${selectedId}/activity`
        );

        if (!cancelled) {
          setActivity(data.activity || []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message);
        }
      } finally {
        if (!cancelled) {
          setActivityLoading(false);
        }
      }
    };

    loadActivity();

    return () => {
      cancelled = true;
    };
  }, [selectedId, tab, connected]);

  const updateAgent = (id, changes) => {
    setAgents((previous) =>
      previous.map((agent) =>
        agent.id === id
          ? { ...agent, ...changes }
          : agent
      )
    );
  };

  // Enable or disable actual agent execution
  const toggleAgent = async (id) => {
    const agent = agents.find((item) => item.id === id);

    if (!agent || saving || !connected) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const updated = await agentRequest(
        `/agents/${id}/toggle`,
        {
          method: "PATCH",
          body: JSON.stringify({
            enabled: !agent.enabled,
          }),
        }
      );

      updateAgent(id, updated);

      setNotice(
        `${agent.name} ${updated.enabled ? "enabled" : "disabled"
        } successfully.`
      );

      if (tab === "activity") {
        const data = await agentRequest(
          `/agents/${id}/activity`
        );

        setActivity(data.activity || []);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  // Edit configuration locally before saving
  const updateConfig = (field, value) => {
    updateAgent(selected.id, {
      config: {
        ...selected.config,
        [field]: value,
      },
    });

    setNotice("");
  };

  // Save persistent configuration
  const saveConfig = async () => {
    const maxFindings = Number(
      selected.config.maxFindings
    );

    if (
      !Number.isInteger(maxFindings) ||
      maxFindings < 1 ||
      maxFindings > 100
    ) {
      setError("Enter a whole number between 1 and 100.");
      return;
    }

    if (saving || !connected) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const updated = await agentRequest(
        `/agents/${selected.id}/config`,
        {
          method: "PUT",
          body: JSON.stringify({
            sensitivity: selected.config.sensitivity,
            maxFindings,
          }),
        }
      );

      updateAgent(selected.id, updated);

      setNotice(
        `${selected.name} configuration saved successfully.`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  // Restore persistent default configuration
  const resetConfig = async () => {
    if (saving || !connected) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const updated = await agentRequest(
        `/agents/${selected.id}/reset`,
        {
          method: "POST",
        }
      );

      updateAgent(selected.id, updated);

      setNotice(
        `${selected.name} settings restored to defaults.`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm text-cyan-400">WORKSPACE / INTELLIGENCE</p>
          <h1 className="mt-1 text-3xl font-bold text-white">
            Agent Management
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Manage review agents, capabilities, and configuration.
          </p>
        </div>

        <div className="rounded-xl border border-slate-700 bg-[#111B2E] px-4 py-3">
          <p className="text-xs text-slate-400">Active agents</p>
          <p className="mt-1 text-2xl font-bold text-white">
            {connected
              ? `${activeCount} / ${agents.length}`
              : "-- / 4"}
          </p>
        </div>
      </div>


      <div
        className={`rounded-xl border p-3 text-sm ${connected
          ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-300"
          : "border-amber-500/30 bg-amber-500/5 text-amber-300"
          }`}
      >
        {loading
          ? "Connecting to Agent Management backend..."
          : connected
            ? "Backend connected. Agent settings are saved persistently."
            : "Backend unavailable. Start the FastAPI server."}
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
          <span>{error}</span>

          <button onClick={() => setError("")}>
            <X size={16} />
          </button>
        </div>
      )}


      <div
        className={`flex items-center justify-between gap-3 rounded-lg border p-4 text-sm ${notice
          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
          : "hidden"
          }`}
      >
        <div className="flex items-center gap-2">
          <CheckCircle2 size={18} />
          <span>{notice}</span>
        </div>

        <button
          type="button"
          onClick={() => setNotice("")}
          aria-label="Dismiss notification"
        >
          <X size={16} />
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {agents.map((agent) => {
          const Icon = agent.icon;

          return (
            <button
              key={agent.id}
              onClick={() => {
                setSelectedId(agent.id);
                setTab("capabilities");
                setNotice("");
              }}
              className={`rounded-2xl border p-5 text-left transition ${selectedId === agent.id
                ? "border-cyan-400/60 bg-[#17243A]"
                : "border-slate-700 bg-[#111B2E] hover:border-slate-500"
                }`}
            >
              <div className="flex items-start justify-between">
                <div className={`rounded-xl border p-3 ${colorStyles[agent.color]}`}>
                  <Icon size={22} />
                </div>

                <span
                  className={`rounded-full px-2.5 py-1 text-xs ${agent.status === "Disabled"
                    ? "bg-slate-700 text-slate-300"
                    : "bg-emerald-500/10 text-emerald-300"
                    }`}
                >
                  {connected ? agent.status : "Unknown"}
                </span>
              </div>

              <h2 className="mt-4 font-semibold text-white">
                {agent.name}
              </h2>
              <p className="mt-1 text-xs text-slate-400">{agent.role}</p>
              <p className="mt-4 line-clamp-2 text-sm text-slate-400">
                {agent.description}
              </p>

              <div className="mt-5 flex items-center justify-between text-xs text-slate-500">
                <span>Version {agent.version}</span>
                <ChevronRight size={16} />
              </div>
            </button>
          );
        })}
      </div>

      <section className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        <div className="rounded-2xl border border-slate-700 bg-[#111B2E] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs text-cyan-400">SELECTED AGENT</p>
              <h2 className="mt-1 text-xl font-semibold text-white">
                {selected.name}
              </h2>
            </div>

            <button
              onClick={() => toggleAgent(selected.id)}
              disabled={saving || loading || !connected}
              className="flex items-center gap-2 rounded-lg border border-slate-600 px-3 py-2 text-sm text-slate-200 hover:bg-slate-800"
            >
              {selected.status === "Disabled" ? (
                <Play size={15} />
              ) : (
                <Pause size={15} />
              )}
              {selected.status === "Disabled" ? "Enable agent" : "Disable agent"}
            </button>
          </div>

          <p className="mt-3 text-sm leading-6 text-slate-400">
            {selected.description}
          </p>

          <div className="mt-5 flex gap-2 overflow-x-auto border-b border-slate-700">
            {["capabilities", "configuration", "activity"].map((item) => (
              <button
                key={item}
                onClick={() => setTab(item)}
                className={`border-b-2 px-3 py-3 text-sm capitalize ${tab === item
                  ? "border-cyan-400 text-cyan-300"
                  : "border-transparent text-slate-400"
                  }`}
              >
                {item}
              </button>
            ))}
          </div>

          {tab === "capabilities" && (
            <div className="grid gap-3 pt-5 sm:grid-cols-2">
              {selected.capabilities.map((item) => (
                <div
                  key={item}
                  className="flex items-center gap-2 rounded-lg bg-[#17243A] p-3 text-sm text-slate-200"
                >
                  <CheckCircle2 size={16} className="text-emerald-400" />
                  {item}
                </div>
              ))}
            </div>
          )}

          {tab === "configuration" && (
            <div className="space-y-5 pt-5">
              <div>
                <label className="mb-2 block text-sm text-slate-300">
                  Detection sensitivity
                </label>

                <select
                  value={selected.config.sensitivity}
                  onChange={(event) =>
                    updateConfig("sensitivity", event.target.value)
                  }
                  className="w-full rounded-lg border border-slate-600 bg-[#080D18] p-3 text-sm text-white"
                >
                  <option>Low</option>
                  <option>Medium</option>
                  <option>High</option>
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm text-slate-300">
                  Maximum findings per review
                </label>

                <input
                  type="number"
                  min="1"
                  max="100"
                  value={selected.config.maxFindings}
                  onChange={(event) => {
                    const value = event.target.value;
                    if (value === "") {
                      updateConfig("maxFindings", "");
                      return;
                    }

                    const number = Number(value);
                    if (number >= 1 && number <= 100) {
                      updateConfig("maxFindings", number);
                    }
                  }}
                  className="w-full rounded-lg border border-slate-600 bg-[#080D18] p-3 text-sm text-white"
                />
                <p className="mt-2 text-xs text-slate-500">
                  Enter a value between 1 and 100.
                </p>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  onClick={saveConfig}
                  disabled={
                    saving ||
                    loading ||
                    !connected ||
                    selected.config.maxFindings === "" ||
                    selected.config.maxFindings < 1 ||
                    selected.config.maxFindings > 100
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Save size={15} />
                  Save configuration
                </button>

                <button
                  onClick={resetConfig}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-600 px-4 py-2.5 text-sm text-slate-300 hover:bg-slate-800"
                >
                  <RotateCcw size={15} />
                  Restore defaults
                </button>
              </div>

              <p className="text-xs text-slate-500">
                <Save size={13} className="mr-1 inline" />
                Saved settings are stored in the backend database and applied to future multi-agent reviews.
              </p>
            </div>
          )}


          {tab === "activity" && (
            <div className="space-y-4 pt-5 text-sm">

              {activityLoading ? (
                <p className="text-slate-400">
                  Loading activity...
                </p>
              ) : !connected ? (
                <p className="text-slate-400">
                  Backend unavailable.
                </p>
              ) : activity.length === 0 ? (
                <p className="text-slate-400">
                  No activity recorded yet.
                </p>
              ) : (
                activity.map((event) => (
                  <div
                    key={event.id}
                    className="rounded-xl border border-slate-700 bg-[#17243A] p-4"
                  >
                    <div className="flex items-center gap-3">

                      <Activity
                        size={17}
                        className="text-cyan-400"
                      />

                      <span className="font-medium text-slate-200">
                        {event.event}
                      </span>

                      <span
                        className={`ml-auto rounded-full px-2 py-1 text-xs ${event.status === "success"
                            ? "bg-emerald-500/10 text-emerald-400"
                            : event.status === "failed"
                              ? "bg-red-500/10 text-red-400"
                              : "bg-amber-500/10 text-amber-400"
                          }`}
                      >
                        {event.status}
                      </span>

                    </div>

                    {event.details?.repository && (
                      <p className="mt-2 text-xs text-slate-400">
                        {event.details.repository}
                        {" · PR #"}
                        {event.details.pr_number}
                      </p>
                    )}

                    {event.details?.total_findings !== undefined && (
                      <p className="mt-2 text-xs text-slate-400">
                        Findings: {event.details.total_findings}
                      </p>
                    )}

                    {event.details?.duration_seconds !== undefined && (
                      <p className="mt-1 text-xs text-slate-400">
                        Duration: {event.details.duration_seconds}s
                      </p>
                    )}

                    <p className="mt-3 text-xs text-slate-500">
                      {new Date(event.created_at).toLocaleString()}
                    </p>

                  </div>
                ))
              )}

            </div>
          )}
          </div>

          <div className="rounded-2xl border border-slate-700 bg-[#111B2E] p-5">
            <h2 className="font-semibold text-white">Agent execution model</h2>
            <p className="mt-2 text-sm text-slate-400">
              The planned Supervisor Agent distributes work across specialized agents.
            </p>

            <div className="mt-5 rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-4 text-center">
              <Bot className="mx-auto text-cyan-300" size={25} />
              <p className="mt-2 font-medium text-white">Supervisor Agent</p>
              <p className="mt-1 text-xs text-slate-400">
                Receives pull request context
              </p>
            </div>

            <div className="mx-auto h-7 w-px bg-slate-600" />

            <div className="grid grid-cols-2 gap-2">
              {agents.map((agent) => (
                <div
                  key={agent.id}
                  className="rounded-lg bg-[#17243A] p-3 text-center"
                >
                  <p className="text-xs font-medium text-slate-200">
                    {agent.name.replace(" Agent", "")}
                  </p>
                  <p
                    className={`mt-1 text-[11px] ${agent.status === "Disabled"
                      ? "text-slate-500"
                      : "text-emerald-400"
                      }`}
                  >
                    {connected ? agent.status : "Unknown"}
                  </p>
                </div>
              ))}
            </div>

            <p className="mt-5 text-xs leading-5 text-slate-500">
              This diagram shows the configured multi-agent workflow. Actual execution results are available in each agent's Activity tab.
            </p>
          </div>
      </section>
    </div>
  );
}

export default AgentManagement;