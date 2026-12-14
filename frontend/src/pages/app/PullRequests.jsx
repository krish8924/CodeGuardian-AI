
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { apiRequest } from "../../services/api";

import {
  GitPullRequest,
  Search,
  GitBranch,
  Clock3,
  Eye,
  X,
  Filter,
  Play,
  FileCode2,
  RotateCcw,
  ArrowUpDown,
  ArrowUpRight,
  ExternalLink,
  RefreshCw,
} from "lucide-react";

const statusStyles = {
  Open: "border-blue-400/20 bg-blue-400/10 text-blue-300",
  Merged: "border-purple-400/20 bg-purple-400/10 text-purple-300",
  Closed: "border-slate-400/20 bg-slate-400/10 text-slate-400",
};

function formatDate(date) {
  if (!date) return "Unknown";

  return new Date(date).toLocaleString();
}

function getRelativeDate(date) {
  if (!date) return "Unknown";

  const difference = Date.now() - new Date(date).getTime();

  const minutes = Math.floor(difference / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} minutes ago`;
  if (hours < 24) return `${hours} hours ago`;
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;

  return new Date(date).toLocaleDateString();
}

function getPRStatus(pr) {
  if (pr.merged_at) return "Merged";

  return pr.status === "closed" ? "Closed" : "Open";
}

function PullRequests() {
  const location = useLocation();
  const navigate = useNavigate();

  const selectedRepository = location.state?.repository || "";

  const [pullRequests, setPullRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [sortBy, setSortBy] = useState("latest");

  const [selectedPR, setSelectedPR] = useState(null);
  const [changedFiles, setChangedFiles] = useState([]);
  const [filesLoading, setFilesLoading] = useState(false);
  const [filesError, setFilesError] = useState("");

  const repositoryParts = selectedRepository.split("/");

  const owner = repositoryParts.length === 2
    ? repositoryParts[0]
    : "";

  const repoName = repositoryParts.length === 2
    ? repositoryParts[1]
    : "";

  // Fetch real pull requests from GitHub
  const fetchPullRequests = async () => {
    if (!owner || !repoName) {
      setPullRequests([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");

      const data = await apiRequest(
        `/github/repositories/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/pulls`
      );

      const actualPRs = (data.pull_requests || []).map((pr) => ({
        ...pr,
        id: pr.id,
        number: pr.number,
        repository: repoName,
        owner: owner,
        author: pr.author || "Unknown",
        branch: pr.branch,
        target: pr.target,
        status: getPRStatus(pr),
        findings: null,
        severity: "Not scanned",
        updated: getRelativeDate(pr.updated_at),
        files: [],
      }));

      setPullRequests(actualPRs);
    } catch (err) {
      setError(err.message || "Unable to fetch GitHub pull requests.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPullRequests();
    // Fetch when the selected repository changes.
  }, [selectedRepository]);

  // Fetch changed files when opening PR details
  const openPRDetails = async (pr) => {
    setSelectedPR(pr);
    setChangedFiles([]);
    setFilesError("");

    try {
      setFilesLoading(true);

      const data = await apiRequest(
        `/github/pr/${encodeURIComponent(pr.owner)}/${encodeURIComponent(pr.repository)}/${pr.number}/files`
      );

      setChangedFiles(data.files || []);
    } catch (err) {
      setFilesError(err.message || "Unable to fetch changed files.");
    } finally {
      setFilesLoading(false);
    }
  };

  // Search, status filtering and sorting
  const filteredPRs = useMemo(() => {
    const query = search.trim().toLowerCase();

    const result = pullRequests.filter((pr) => {
      const matchesSearch =
        (pr.title || "").toLowerCase().includes(query) ||
        (pr.repository || "").toLowerCase().includes(query) ||
        (pr.owner || "").toLowerCase().includes(query) ||
        String(pr.number).includes(query) ||
        (pr.author || "").toLowerCase().includes(query) ||
        (pr.branch || "").toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "All" || pr.status === statusFilter;

      return matchesSearch && matchesStatus;
    });

    return [...result].sort((a, b) => {
      if (sortBy === "oldest") {
        return new Date(a.updated_at) - new Date(b.updated_at);
      }

      return new Date(b.updated_at) - new Date(a.updated_at);
    });
  }, [pullRequests, search, statusFilter, sortBy]);

  // Summary cards use actual GitHub PR states
  const counts = useMemo(
    () => ({
      total: pullRequests.length,
      open: pullRequests.filter((pr) => pr.status === "Open").length,
      merged: pullRequests.filter((pr) => pr.status === "Merged").length,
      closed: pullRequests.filter((pr) => pr.status === "Closed").length,
    }),
    [pullRequests]
  );

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("All");
    setSortBy("latest");
  };

  const startReview = (pr) => {
    navigate("/app/live-analysis", {
      state: {
        repository: `${pr.owner}/${pr.repository}`,
        pullRequest: pr,
        demo: false,
      },
    });
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-7">

      {/* Page Header */}
      <section className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-cyan-400">
            <GitPullRequest size={15} />
            CODE REVIEW WORKSPACE
          </div>

          <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Pull Requests
          </h1>

          <p className="mt-2 text-sm text-slate-400">
            Review code changes, monitor security findings and track review status.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchPullRequests}
          disabled={loading || !selectedRepository}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#111B2E] px-4 py-3 text-xs text-slate-300 hover:bg-white/5 disabled:opacity-50"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          Refresh PRs
        </button>
      </section>

      {/* Selected Repository */}
      {selectedRepository && (
        <section className="flex flex-col justify-between gap-3 rounded-xl border border-cyan-400/20 bg-cyan-400/[0.05] p-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <GitBranch size={18} className="text-cyan-400" />

            <div>
              <p className="text-xs text-slate-500">
                Selected repository
              </p>

              <p className="mt-1 text-sm font-semibold text-white">
                {selectedRepository}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate("/app/repositories")}
            className="text-xs font-semibold text-cyan-400 hover:text-cyan-300"
          >
            Change repository
          </button>
        </section>
      )}

      {/* Error Message */}
      {error && (
        <div
          role="alert"
          className="flex flex-col justify-between gap-3 rounded-xl border border-rose-400/20 bg-rose-400/[0.05] p-4 text-sm text-rose-300 sm:flex-row sm:items-center"
        >
          <span>{error}</span>

          <button
            type="button"
            onClick={fetchPullRequests}
            className="font-semibold hover:text-white"
          >
            Try again
          </button>
        </div>
      )}

      {/* Summary Cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          title="Total PRs"
          value={counts.total}
          icon={GitPullRequest}
          color="text-blue-400"
          description="Fetched from GitHub"
        />

        <SummaryCard
          title="Open"
          value={counts.open}
          icon={Clock3}
          color="text-cyan-400"
          description="Awaiting review"
        />

        <SummaryCard
          title="Merged"
          value={counts.merged}
          icon={GitPullRequest}
          color="text-purple-400"
          description="Merged pull requests"
        />

        <SummaryCard
          title="Closed"
          value={counts.closed}
          icon={Eye}
          color="text-slate-400"
          description="Closed without merging"
        />
      </section>

      {/* Search and Filters */}
      <section className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#111B2E] p-4 xl:flex-row">
        <div className="relative flex-1">
          <Search
            size={17}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
          />

          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by PR title, repository, number, author or branch..."
            aria-label="Search pull requests"
            className="w-full rounded-xl border border-white/10 bg-[#0B1423] py-3 pl-10 pr-4 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-400/40"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:flex">

          <div className="flex items-center gap-2">
            <Filter size={15} className="text-slate-500" />

            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              aria-label="Filter by status"
              className="w-full rounded-xl border border-white/10 bg-[#0B1423] px-3 py-3 text-sm text-slate-300 outline-none focus:border-cyan-400/40"
            >
              <option value="All">All statuses</option>
              <option value="Open">Open</option>
              <option value="Merged">Merged</option>
              <option value="Closed">Closed</option>
            </select>
          </div>

          <select
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value)}
            aria-label="Sort pull requests"
            className="w-full rounded-xl border border-white/10 bg-[#0B1423] px-3 py-3 text-sm text-slate-300 outline-none focus:border-cyan-400/40"
          >
            <option value="latest">Latest activity</option>
            <option value="oldest">Oldest activity</option>
          </select>

          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-3 text-sm font-medium text-cyan-400 transition hover:bg-white/5"
          >
            <RotateCcw size={14} />
            Reset
          </button>
        </div>
      </section>

      {/* Pull Request List */}
      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111B2E]">

        <div className="flex flex-col justify-between gap-2 border-b border-white/[0.08] p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-semibold text-white">
              Pull request list
            </h2>

            <p className="mt-1 text-xs text-slate-500">
              Showing {filteredPRs.length} of {pullRequests.length} GitHub pull requests
            </p>
          </div>

          <span className="flex items-center gap-1 text-xs text-slate-500">
            <ArrowUpDown size={14} />
            Sorted by {sortBy === "latest" ? "latest activity" : "oldest activity"}
          </span>
        </div>

        {loading ? (
          <div className="px-5 py-16 text-center">
            <RefreshCw size={28} className="mx-auto animate-spin text-cyan-400" />

            <p className="mt-4 text-sm text-slate-400">
              Loading GitHub pull requests...
            </p>
          </div>
        ) : !selectedRepository ? (
          <div className="px-5 py-16 text-center">
            <GitBranch size={30} className="mx-auto text-slate-500" />

            <h3 className="mt-4 font-semibold text-white">
              Select a repository
            </h3>

            <p className="mt-2 text-sm text-slate-500">
              Select a GitHub repository to view its pull requests.
            </p>

            <button
              type="button"
              onClick={() => navigate("/app/repositories")}
              className="mt-5 text-sm font-semibold text-cyan-400 hover:text-cyan-300"
            >
              Browse repositories
            </button>
          </div>
        ) : filteredPRs.length > 0 ? (
          <div className="divide-y divide-white/[0.06]">

            {filteredPRs.map((pr) => (
              <article
                key={`${pr.repository}-${pr.number}`}
                className="p-5 transition hover:bg-white/[0.02]"
              >
                <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <GitPullRequest size={17} className="text-emerald-400" />

                      <h3 className="font-semibold text-white">
                        {pr.title}
                      </h3>

                      <span className="text-xs text-slate-500">
                        #{pr.number}
                      </span>

                      {pr.draft && (
                        <span className="rounded-full bg-slate-400/10 px-2 py-1 text-[10px] text-slate-400">
                          Draft
                        </span>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-slate-500">
                      <span>{pr.owner}/{pr.repository}</span>

                      <span>·</span>

                      <span>{pr.author}</span>

                      <span>·</span>

                      <span className="flex items-center gap-1">
                        <GitBranch size={12} />
                        {pr.branch} → {pr.target}
                      </span>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2">

                      <span
                        className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${statusStyles[pr.status]}`}
                      >
                        {pr.status}
                      </span>

                      <span className="rounded-full bg-slate-400/10 px-2.5 py-1 text-[10px] font-semibold text-slate-400">
                        Not scanned
                      </span>

                      <span className="text-xs text-slate-400">
                        Security analysis pending
                      </span>

                      <span className="text-xs text-slate-500">
                        +{pr.additions} / -{pr.deletions}
                      </span>

                      <span className="text-xs text-slate-500">
                        {pr.changed_files} files changed
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 xl:justify-end">
                    <span className="text-[11px] text-slate-500">
                      {getRelativeDate(pr.updated_at)}
                    </span>

                    <button
                      type="button"
                      onClick={() => openPRDetails(pr)}
                      className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-white/10 px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-cyan-400/30 hover:bg-cyan-400/5 hover:text-cyan-300"
                    >
                      <Eye size={14} />
                      View details
                    </button>
                  </div>

                </div>
              </article>
            ))}

          </div>
        ) : (
          <div className="px-5 py-16 text-center">
            <Search size={30} className="mx-auto text-slate-500" />

            <h3 className="mt-4 font-semibold text-white">
              {pullRequests.length === 0
                ? "No pull requests found"
                : "No matching pull requests"}
            </h3>

            <p className="mt-2 text-sm text-slate-500">
              {pullRequests.length === 0
                ? "This repository does not currently have any pull requests."
                : "Change your search or filters and try again."}
            </p>

            <button
              type="button"
              onClick={resetFilters}
              className="mt-5 text-sm font-semibold text-cyan-400 hover:text-cyan-300"
            >
              Clear filters
            </button>
          </div>
        )}

      </section>

      {/* Repository Details Modal */}
      {selectedPR && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedPR(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pr-dialog-title"
            className="my-auto w-full max-w-2xl rounded-2xl border border-white/10 bg-[#111B2E] shadow-2xl"
          >

            <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] p-5">
              <div>
                <div className="flex items-center gap-2 text-xs text-emerald-400">
                  <GitPullRequest size={15} />
                  PULL REQUEST #{selectedPR.number}
                </div>

                <h2
                  id="pr-dialog-title"
                  className="mt-3 text-lg font-bold text-white"
                >
                  {selectedPR.title}
                </h2>

                <p className="mt-2 text-xs text-slate-500">
                  {selectedPR.owner}/{selectedPR.repository} · Created by{" "}
                  {selectedPR.author}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedPR(null)}
                aria-label="Close details"
                className="rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-white"
              >
                <X size={19} />
              </button>
            </div>

            <div className="space-y-5 p-5">

              <p className="whitespace-pre-wrap text-sm leading-6 text-slate-400">
                {selectedPR.description || "No description provided."}
              </p>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <DetailCard label="Status" value={selectedPR.status} />
                <DetailCard label="Security" value="Not scanned" />
                <DetailCard label="Additions" value={`+${selectedPR.additions}`} />
                <DetailCard label="Deletions" value={`-${selectedPR.deletions}`} />
              </div>

              {/* Changed Files */}
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">
                    Changed files
                  </h3>

                  <span className="text-xs text-slate-500">
                    {selectedPR.changed_files} files
                  </span>
                </div>

                {filesLoading ? (
                  <p className="py-5 text-center text-xs text-slate-400">
                    Loading changed files...
                  </p>
                ) : filesError ? (
                  <p className="rounded-lg bg-rose-400/5 p-3 text-xs text-rose-300">
                    {filesError}
                  </p>
                ) : changedFiles.length > 0 ? (
                  <div className="max-h-60 space-y-2 overflow-y-auto">
                    {changedFiles.map((file) => (
                      <div
                        key={file.filename}
                        className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.06] bg-[#0B1423] px-3 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <FileCode2 size={15} className="shrink-0 text-cyan-400" />

                          <span className="break-all font-mono text-xs text-slate-300">
                            {file.filename}
                          </span>
                        </div>

                        <span className="shrink-0 text-[10px] text-slate-500">
                          {file.status}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    No changed files available.
                  </p>
                )}
              </div>

              {/* Branch Information */}
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/[0.06] bg-[#0B1423] p-4">
                <div>
                  <p className="text-[10px] text-slate-500">
                    Base branch
                  </p>

                  <p className="mt-1 text-xs text-slate-200">
                    {selectedPR.target}
                  </p>
                </div>

                <div>
                  <p className="text-[10px] text-slate-500">
                    Source branch
                  </p>

                  <p className="mt-1 break-all text-xs text-slate-200">
                    {selectedPR.branch}
                  </p>
                </div>

                <div>
                  <p className="text-[10px] text-slate-500">
                    Created
                  </p>

                  <p className="mt-1 text-xs text-slate-200">
                    {formatDate(selectedPR.created_at)}
                  </p>
                </div>

                <div>
                  <p className="text-[10px] text-slate-500">
                    Last updated
                  </p>

                  <p className="mt-1 text-xs text-slate-200">
                    {formatDate(selectedPR.updated_at)}
                  </p>
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex flex-col-reverse gap-3 border-t border-white/[0.08] pt-5 sm:flex-row sm:justify-between">

                <button
                  type="button"
                  onClick={() => setSelectedPR(null)}
                  className="rounded-xl border border-white/10 px-4 py-3 text-sm font-medium text-slate-300 hover:bg-white/5"
                >
                  Close
                </button>

                <div className="flex flex-col gap-2 sm:flex-row">

                  <a
                    href={selectedPR.html_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-3 text-sm font-semibold text-slate-200 hover:bg-white/5"
                  >
                    View on GitHub
                    <ExternalLink size={14} />
                  </a>

                  <button
                    type="button"
                    onClick={() => startReview(selectedPR)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-500"
                  >
                    <Play size={15} />
                    Open analysis
                    <ArrowUpRight size={14} />
                  </button>

                </div>
              </div>

              <p className="text-[11px] leading-5 text-slate-500">
                Security analysis has not yet been run for this pull request.
              </p>

            </div>
          </div>
        </div>
      )}

      <p className="pb-3 text-center text-[10px] text-slate-600">
        CodeGuardian AI · Pull request workspace · Connected to GitHub
      </p>

    </div>
  );
}

function SummaryCard({ title, value, icon: Icon, color, description }) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#111B2E] p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-400">{title}</p>
        <Icon size={20} className={color} />
      </div>

      <h2 className="mt-3 text-3xl font-bold text-white">
        {value}
      </h2>

      <p className="mt-1 text-xs text-slate-500">
        {description}
      </p>
    </div>
  );
}

function DetailCard({ label, value }) {
  return (
    <div className="rounded-xl bg-[#0B1423] p-3">
      <p className="text-[10px] text-slate-500">
        {label}
      </p>

      <p className="mt-2 break-words text-sm font-semibold text-white">
        {value}
      </p>
    </div>
  );
}

export default PullRequests;
