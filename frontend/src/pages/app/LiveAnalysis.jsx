
import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../services/api";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Bot,
  Bug,
  Check,
  CheckCircle2,
  Clock3,
  Code2,
  FileCode2,
  FileText,
  GitBranch,
  GitPullRequest,
  Info,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TestTube2,
  X,
  XCircle,
} from "lucide-react";

import FixSuggestion from "../../components/FixSuggestion";


const tabs = ["Explanation", "Evidence", "Suggested fix"];

function LiveAnalysis() {
  const location = useLocation();
  const navigate = useNavigate();

  const incomingPR = location.state?.pullRequest;
  const incomingRepository = location.state?.repository || "";

  const [selectedPR, setSelectedPR] = useState(
    incomingPR?.number || null
  );
  const [selectedFindingId, setSelectedFindingId] = useState("");
  const [activeTab, setActiveTab] = useState("Explanation");
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [reviewStatus, setReviewStatus] = useState({});
  const [notice, setNotice] = useState("");
  const [securityData, setSecurityData] = useState(null);
  const [isLoadingSecurity, setIsLoadingSecurity] = useState(false);
  const [securityError, setSecurityError] = useState("");
  const [fileData, setFileData] = useState([]);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  useEffect(() => {
    if (!incomingRepository || !selectedPR) return;

    const [owner, repo] = incomingRepository.split("/");

    if (!owner || !repo) return;

    let ignore = false;

    const fetchSecurityFindings = async () => {
      setIsLoadingSecurity(true);
      setSecurityError("");
      setSecurityData(null);

      try {
        const data = await apiRequest(
          `/github/pr/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${selectedPR}/security`
        );

        if (!ignore) {
          setSecurityData(data);
        }
      } catch (error) {
        if (!ignore) {
          setSecurityError(error.message);
        }
      } finally {
        if (!ignore) {
          setIsLoadingSecurity(false);
        }
      }
    };

    fetchSecurityFindings();

    return () => {
      ignore = true;
    };
  }, [incomingRepository, selectedPR]);

  useEffect(() => {
    if (!incomingRepository || !selectedPR) return;

    const [owner, repo] = incomingRepository.split("/");

    if (!owner || !repo) return;

    let ignore = false;

    const fetchPRFiles = async () => {
      setIsLoadingFiles(true);
      setFileData([]);

      try {
        const data = await apiRequest(
          `/github/pr/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${selectedPR}/content`
        );

        if (!ignore) {
          setFileData(data.files || []);
        }
      } catch (error) {
        console.error("Failed to fetch PR files:", error);
      } finally {
        if (!ignore) {
          setIsLoadingFiles(false);
        }
      }
    };

    fetchPRFiles();

    return () => {
      ignore = true;
    };
  }, [incomingRepository, selectedPR]);


  const selectedPullRequest = incomingPR
    ? {
      ...incomingPR,
      owner: incomingPR.owner || incomingRepository.split("/")[0],
      repository:
        incomingPR.repository || incomingRepository.split("/").pop(),
    }
    : null;

  const currentFindings = useMemo(() => {
    const query = search.trim().toLowerCase();
    const findings = securityData?.findings || [];

    return findings
      .map((finding, index) => ({
        ...finding,
        id: `${finding.tool}-${finding.rule_id || finding.title}-${index}`,
        prId: selectedPR,
        severity: finding.severity
          ? finding.severity.charAt(0).toUpperCase() +
          finding.severity.slice(1).toLowerCase()
          : "Low",
        category: finding.category || "Security",
        agent: finding.tool || "Security Scanner",
        type: finding.title,
        explanation: finding.message || "No explanation available.",
        file: finding.file || "Unknown file",
        line: finding.line || 1,
        rule: finding.rule_id || "Not specified",
        cwe: finding.cwe || "Not specified",
        evidence: finding.message || "No evidence available.",
        context: `Detected by ${finding.tool || "security scanner"}.`,
        recommendation:
          "Review this finding and fix the vulnerable code. Use secure coding practices.",
        suggestedCode: "Review the finding and apply an appropriate fix.",
        status: "Open",
      }))
      .filter((finding) => {
        const matchesSeverity =
          filter === "All" || finding.severity === filter;

        const matchesSearch =
          finding.title.toLowerCase().includes(query) ||
          finding.file.toLowerCase().includes(query) ||
          finding.category.toLowerCase().includes(query) ||
          finding.id.toLowerCase().includes(query);

        return matchesSeverity && matchesSearch;
      });
  }, [securityData, selectedPR, filter, search]);

  const selectedFinding =
    currentFindings.find((item) => item.id === selectedFindingId) ||
    currentFindings[0] ||
    null;

  const selectedFile = selectedFinding
    ? fileData.find((file) => file.filename === selectedFinding.file)
    : null;

  const counts = useMemo(
    () => ({
      total: currentFindings.length,
      high: currentFindings.filter((item) => item.severity === "High").length,
      medium: currentFindings.filter((item) => item.severity === "Medium").length,
      low: currentFindings.filter((item) => item.severity === "Low").length,
    }),
    [currentFindings]
  );




  const markFinding = (findingId, status) => {
    setReviewStatus((previous) => ({
      ...previous,
      [findingId]: status,
    }));

    setNotice(
      `${findingId} marked as ${status.toLowerCase()}. This decision is stored only for the current session.`
    );
  };

  const currentReviewStatus = selectedFinding
    ? reviewStatus[selectedFinding.id] || selectedFinding.status
    : "";

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-cyan-400">
            <Activity size={14} />
            Analysis workspace
          </div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            Live Analysis
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Inspect code changes, security evidence and AI-assisted recommendations.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => navigate("/app/pull-requests")}
            className="flex items-center gap-2 rounded-lg border border-[#263750] bg-[#111B2E] px-4 py-2.5 text-sm text-slate-300 hover:bg-[#17243A]"
          >
            <ArrowLeft size={16} />
            Pull requests
          </button>


        </div>
      </div>



      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice("")}
            aria-label="Dismiss notification"
            className="rounded p-1 hover:bg-white/10"
          >
            <X size={16} />
          </button>
        </div>
      )}

      <section className="rounded-xl border border-[#263750] bg-[#111B2E] p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-400">
              <GitPullRequest size={21} />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Currently reviewing</p>
              <h2 className="mt-1 truncate font-semibold text-white">
                {selectedPullRequest
                  ? `PR #${selectedPullRequest.number} · ${selectedPullRequest.title}`
                  : "No pull request selected"}
              </h2>
              <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                <GitBranch size={12} />
                {selectedPullRequest
                  ? `${selectedPullRequest.owner}/${selectedPullRequest.repository} · ${selectedPullRequest.author}`
                  : "Open this page from the Pull Requests section."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">


            <div className="rounded-lg border border-[#334155] bg-[#17243A] px-4 py-2.5 text-sm text-slate-200">
              PR #{selectedPR}
            </div>
          </div>
        </div>

        {incomingRepository && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-cyan-400/10 bg-cyan-400/[0.04] px-3 py-2 text-xs text-cyan-300">
            <GitBranch size={14} />
            Opened from repository: {incomingRepository}
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[#263750] pt-5 sm:grid-cols-4">
          <SummaryItem
            label="Total findings"
            value={counts.total}
            icon={Bug}
            color="text-orange-400"
          />
          <SummaryItem
            label="High severity"
            value={counts.high}
            icon={ShieldAlert}
            color="text-rose-400"
          />
          <SummaryItem
            label="Medium severity"
            value={counts.medium}
            icon={AlertTriangle}
            color="text-amber-400"
          />
          <SummaryItem
            label="Low severity"
            value={counts.low}
            icon={Info}
            color="text-blue-400"
          />
        </div>
      </section>

      <section className="rounded-xl border border-[#263750] bg-[#111B2E] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-white">Review pipeline</h2>
            <p className="mt-1 text-xs text-slate-500">
              Security scanners that returned findings
            </p>
          </div>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Actual scan results
          </span>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[...new Set((securityData?.findings || []).map((finding) => finding.tool))].map(
            (tool) => (
              <div
                key={tool}
                className="rounded-xl border border-[#334155] bg-[#17243A] p-4"
              >
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-emerald-400" />
                  <span className="text-sm font-semibold text-slate-200">
                    {tool}
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-400">
                  Findings returned by this scanner
                </p>
              </div>
            )
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <section className="overflow-hidden rounded-xl border border-[#263750] bg-[#111B2E] xl:col-span-4">
          <div className="border-b border-[#263750] p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-white">Findings</h2>
              <span className="rounded-md bg-[#263750] px-2 py-1 text-xs text-slate-300">
                {currentFindings.length}
              </span>
            </div>

            <div className="relative mt-4">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search findings..."
                aria-label="Search findings"
                className="w-full rounded-lg border border-[#263750] bg-[#0D1728] py-2.5 pl-9 pr-3 text-xs text-white outline-none placeholder:text-slate-600 focus:border-blue-500"
              />
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {["All", "High", "Medium", "Low"].map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setFilter(item)}
                  className={`rounded-md px-3 py-1.5 text-[11px] font-semibold transition ${filter === item
                    ? "bg-blue-600 text-white"
                    : "border border-[#263750] text-slate-400 hover:bg-[#17243A]"
                    }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[650px] divide-y divide-[#263750] overflow-y-auto">
            {isLoadingSecurity && (
              <div className="p-6 text-center text-sm text-blue-400">
                Loading security findings...
              </div>
            )}

            {securityError && (
              <div className="p-4 text-sm text-rose-400">
                Failed to load security findings: {securityError}
              </div>
            )}

            {isLoadingFiles && (
              <div className="px-4 py-2 text-xs text-blue-400">
                Loading changed source files...
              </div>
            )}
            {currentFindings.length > 0 ? (
              currentFindings.map((finding) => (
                <button
                  key={finding.id}
                  type="button"
                  onClick={() => {
                    setSelectedFindingId(finding.id);
                    setActiveTab("Explanation");
                  }}
                  className={`w-full p-4 text-left transition ${selectedFinding?.id === finding.id
                    ? "border-l-2 border-blue-500 bg-blue-500/[0.07]"
                    : "border-l-2 border-transparent hover:bg-[#17243A]/60"
                    }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white">
                        {finding.title}
                      </p>
                      <p className="mt-2 text-[10px] text-slate-500">
                        {finding.id} · {finding.category}
                      </p>
                    </div>
                    <SeverityBadge severity={finding.severity} />
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="truncate text-[10px] text-slate-500">
                      {finding.file}
                    </span>
                    <span className="shrink-0 text-[10px] text-slate-500">
                      {reviewStatus[finding.id] || finding.status}
                    </span>
                  </div>
                </button>
              ))
            ) : (
              <div className="p-7 text-center">
                <Search size={22} className="mx-auto text-slate-600" />
                <p className="mt-3 text-sm text-slate-300">
                  No findings found
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Change the filter or search term.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setFilter("All");
                  }}
                  className="mt-3 text-xs font-semibold text-cyan-400"
                >
                  Clear finding filters
                </button>
              </div>
            )}
          </div>
        </section>

        <section className="min-w-0 space-y-5 xl:col-span-8">
          {selectedFinding ? (
            <>
              <div className="rounded-xl border border-[#263750] bg-[#111B2E] p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <SeverityBadge severity={selectedFinding.severity} />
                  <span className="text-xs text-slate-500">
                    {selectedFinding.id}
                  </span>
                  <span className="rounded-md border border-[#334155] px-2 py-1 text-[10px] text-slate-400">
                    {selectedFinding.category}
                  </span>
                </div>

                <h2 className="mt-3 text-xl font-bold text-white">
                  {selectedFinding.title}
                </h2>

                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <FileCode2 size={14} className="text-blue-400" />
                    {selectedFinding.file}:{selectedFinding.line}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Bot size={14} className="text-purple-400" />
                    {selectedFinding.agent}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Clock3 size={14} />
                    {currentReviewStatus}
                  </span>
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-[#263750] bg-[#111B2E]">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#263750] px-4 py-3">
                  <div className="flex items-center gap-2 text-xs text-slate-300">
                    <FileCode2 size={15} className="text-blue-400" />
                    {selectedFinding.file}
                  </div>
                  <span className="rounded-md bg-[#263750] px-2 py-1 text-[10px] text-slate-400">
                    {selectedFile?.language || "Source"}
                  </span>
                </div>

                <div className="overflow-x-auto bg-[#090F1C] py-3">
                  {(selectedFile?.content || "").split("\n").map((line, index) => {
                    const actualLine = index + 1;
                    const isFindingLine =
                      selectedFinding.line === actualLine;

                    return (
                      <div
                        key={`${selectedFinding.file}-${index}`}
                        className={`flex min-w-[520px] px-4 py-1 font-mono text-xs ${isFindingLine
                          ? "border-l-2 border-orange-400 bg-orange-500/10"
                          : "border-l-2 border-transparent"
                          }`}
                      >
                        <span className="w-10 shrink-0 select-none text-right text-slate-600">
                          {actualLine}
                        </span>
                        <span
                          className={`ml-5 whitespace-pre ${isFindingLine
                            ? "text-orange-200"
                            : "text-slate-300"
                            }`}
                        >
                          {line || " "}
                        </span>
                        {isFindingLine && (
                          <span className="ml-4 whitespace-nowrap text-[10px] text-orange-400">
                            ← Finding
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 border-t border-[#263750] px-4 py-3 text-[10px] text-slate-500">
                  <AlertTriangle size={13} className="text-orange-400" />
                  Highlighted line indicates the location reported by the security scanner.
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-[#263750] bg-[#111B2E]">
                <div className="flex flex-wrap border-b border-[#263750]">
                  {tabs.map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setActiveTab(tab)}
                      className={`border-b-2 px-4 py-4 text-xs font-semibold transition ${activeTab === tab
                        ? "border-blue-500 text-blue-400"
                        : "border-transparent text-slate-500 hover:text-slate-300"
                        }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>

                <div className="p-5">
                  {activeTab === "Explanation" && (
                    <div className="space-y-5">
                      <div>
                        <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                          <Sparkles size={16} className="text-blue-400" />
                          What was detected?
                        </h3>
                        <p className="mt-3 text-sm leading-7 text-slate-400">
                          {selectedFinding.explanation}
                        </p>
                      </div>

                      <div className="rounded-lg border border-[#263750] bg-[#0D1728] p-4">
                        <h4 className="text-xs font-semibold text-slate-300">
                          Additional context
                        </h4>
                        <p className="mt-2 text-sm leading-6 text-slate-400">
                          {selectedFinding.context}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <DetailField
                          label="Detection rule"
                          value={selectedFinding.rule}
                        />
                        <DetailField
                          label="CWE reference"
                          value={selectedFinding.cwe}
                        />
                        <DetailField
                          label="Finding type"
                          value={selectedFinding.type}
                        />
                        <DetailField
                          label="Review agent"
                          value={selectedFinding.agent}
                        />
                      </div>
                    </div>
                  )}

                  {activeTab === "Evidence" && (
                    <div className="space-y-4">
                      <div>
                        <h3 className="text-sm font-semibold text-white">
                          Supporting evidence
                        </h3>
                        <p className="mt-2 text-xs leading-6 text-slate-500">
                          This message contains the security scanner's
                          reported evidence for the selected finding.
                        </p>
                      </div>

                      <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg border border-orange-500/20 bg-[#090F1C] p-4 font-mono text-xs leading-7 text-orange-200">
                        {selectedFinding.evidence}
                      </pre>

                      <div className="rounded-lg border border-amber-500/20 bg-amber-500/[0.05] p-4">
                        <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                          <AlertTriangle size={15} />
                          Verification required
                        </div>
                        <p className="mt-2 text-xs leading-6 text-slate-400">
                          This finding was returned by the security scanner.
                          Review the affected source code and execution
                          context before confirming the vulnerability.
                        </p>
                      </div>
                    </div>
                  )}


                  {activeTab === "Suggested fix" && (
                    <div className="space-y-4">
                      <div>
                        <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                          <Sparkles size={16} className="text-emerald-400" />
                          AI-Powered Fix Suggestion
                        </h3>
                        <p className="mt-2 text-sm leading-7 text-slate-400">
                          Generate a suggested correction for this security finding.
                        </p>
                      </div>

                      {selectedFile?.content ? (
                        <FixSuggestion
                          finding={{
                            title: selectedFinding.title,
                            severity: selectedFinding.severity,
                            rule_id: selectedFinding.rule,
                            file: selectedFinding.file,
                            line: selectedFinding.line,
                            message: selectedFinding.explanation,
                            cwe: selectedFinding.cwe,
                          }}
                          sourceCode={selectedFile.content}
                        />
                      ) : (
                        <p className="text-sm text-amber-400">
                          Source code is not available for this finding.
                        </p>
                      )}
                    </div>
                  )}

                </div>
              </div>

              <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#263750] bg-[#111B2E] p-4 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-semibold text-white">
                    Human review decision
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Record your decision for this security finding.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      markFinding(selectedFinding.id, "Reviewed")
                    }
                    className="flex items-center gap-2 rounded-lg border border-emerald-500/30 px-3 py-2.5 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/10"
                  >
                    <Check size={15} />
                    Mark reviewed
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      markFinding(selectedFinding.id, "Accepted risk")
                    }
                    className="flex items-center gap-2 rounded-lg border border-amber-500/30 px-3 py-2.5 text-xs font-semibold text-amber-400 hover:bg-amber-500/10"
                  >
                    <AlertTriangle size={14} />
                    Accept risk
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex min-h-[400px] flex-col items-center justify-center rounded-xl border border-[#263750] bg-[#111B2E] p-8 text-center">
              <ShieldCheck size={35} className="text-emerald-400" />
              <h3 className="mt-4 font-semibold text-white">
                No matching findings
              </h3>
              <p className="mt-2 text-sm text-slate-500">
                There are no findings matching the selected filters.
              </p>
              <button
                type="button"
                onClick={() => {
                  setFilter("All");
                  setSearch("");
                }}
                className="mt-4 text-xs font-semibold text-cyan-400 hover:text-cyan-300"
              >
                Clear filters
              </button>
            </div>
          )}
        </section>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-[#263750] bg-[#0D1728] p-4">
        <ShieldCheck size={18} className="mt-0.5 shrink-0 text-emerald-400" />
        <p className="text-xs leading-6 text-slate-500">
          CodeGuardian AI follows a human-in-the-loop review process.
          Suggested fixes are guidance only. No source code is modified
          automatically and no pull request is published.
          Review decisions are stored only in the current page session
          and are not yet saved to the backend.
        </p>
      </div>
    </div>
  );
}

function SummaryItem({ label, value, icon: Icon, color }) {
  return (
    <div className="flex items-center gap-3">
      <div
        className={`flex h-9 w-9 items-center justify-center rounded-lg bg-[#17243A] ${color}`}
      >
        <Icon size={17} />
      </div>
      <div>
        <p className="text-xl font-bold text-white">{value}</p>
        <p className="text-[10px] text-slate-500">{label}</p>
      </div>
    </div>
  );
}


function SeverityBadge({ severity }) {
  const styles = {
    High: "border-orange-500/20 bg-orange-500/10 text-orange-400",
    Medium: "border-amber-500/20 bg-amber-500/10 text-amber-400",
    Low: "border-blue-500/20 bg-blue-500/10 text-blue-400",
  };

  return (
    <span
      className={`shrink-0 rounded-md border px-2 py-1 text-[10px] font-bold ${styles[severity] || "border-slate-500/20 bg-slate-500/10 text-slate-400"
        }`}
    >
      {severity}
    </span>
  );
}

function DetailField({ label, value }) {
  return (
    <div className="rounded-lg border border-[#263750] bg-[#0D1728] p-3">
      <p className="text-[10px] uppercase tracking-wider text-slate-500">
        {label}
      </p>
      <p className="mt-2 break-words text-xs font-medium text-slate-200">
        {value}
      </p>
    </div>
  );
}

export default LiveAnalysis;
