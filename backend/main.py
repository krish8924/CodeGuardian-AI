import os
import hmac
import hashlib
import subprocess
import json
import tempfile
import platform

from fastapi import FastAPI, HTTPException, Request, BackgroundTasks
from dotenv import load_dotenv
from github import Github
from ai_analyzer import analyze_security_findings
from fastapi.middleware.cors import CORSMiddleware
from auto_fix.fix_routes import router as auto_fix_router
from agents.supervisor_agent import run_supervisor
from agents.agent_routes import router as agent_router

load_dotenv()

app = FastAPI(
    title="CodeGuardian AI",
    description="AI-powered automated code review system",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(agent_router)
app.include_router(auto_fix_router)
GITHUB_TOKEN = os.getenv("GITHUB_TOKEN")
GITHUB_WEBHOOK_SECRET = os.getenv("GITHUB_WEBHOOK_SECRET")


if not GITHUB_TOKEN:
    raise RuntimeError("GITHUB_TOKEN is not configured")

if not GITHUB_WEBHOOK_SECRET:
    raise RuntimeError("GITHUB_WEBHOOK_SECRET is not configured")

github = Github(GITHUB_TOKEN)

@app.get("/")
def root():
    return {
        "message": "CodeGuardian AI Backend is running"
    }


@app.get("/health")
def health():
    return {
        "status": "healthy"
    }


@app.get("/github/test")
def github_test():

    try:
        user = github.get_user()

        return {
            "status": "success",
            "github_username": user.login
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

@app.get("/github/repositories")
def get_github_repositories():

    try:
        user = github.get_user()

        repositories = user.get_repos(
            visibility="all",
            sort="updated",
            direction="desc"
        )

        result = []

        for repo in repositories:

            result.append({
                "id": repo.id,
                "name": repo.name,
                "full_name": repo.full_name,
                "owner": repo.owner.login,
                "description": repo.description,
                "language": repo.language or "Unknown",
                "default_branch": repo.default_branch,
                "stars": repo.stargazers_count,
                "visibility": (
                    "Private" if repo.private else "Public"
                ),
                "updated_at": (
                    repo.updated_at.isoformat()
                    if repo.updated_at else None
                ),
                "html_url": repo.html_url
            })

        return {
            "status": "success",
            "github_username": user.login,
            "total_repositories": len(result),
            "repositories": result
        }

    except Exception as e:
        raise HTTPException(
            status_code=502,
            detail=f"GitHub API error: {str(e)}"
        )


@app.get("/github/repositories/{owner}/{repo}/pulls")
def get_repository_pull_requests(owner: str, repo: str):

    try:
        repository = github.get_repo(f"{owner}/{repo}")

        pull_requests = repository.get_pulls(
            state="all",
            sort="updated",
            direction="desc"
        )

        result = []

        for pr in pull_requests:
            result.append({
                "id": pr.id,
                "number": pr.number,
                "title": pr.title,
                "description": pr.body or "",
                "author": pr.user.login,
                "repository": repository.name,
                "owner": owner,
                "branch": pr.head.ref,
                "target": pr.base.ref,
                "status": pr.state,
                "merged_at": (
                    pr.merged_at.isoformat()
                    if pr.merged_at else None
                ),
                "draft": pr.draft,
                "additions": pr.additions,
                "deletions": pr.deletions,
                "changed_files": pr.changed_files,
                "created_at": pr.created_at.isoformat(),
                "updated_at": pr.updated_at.isoformat(),
                "html_url": pr.html_url
            })

        return {
            "status": "success",
            "repository": f"{owner}/{repo}",
            "total_pull_requests": len(result),
            "pull_requests": result
        }

    except Exception as e:
        raise HTTPException(
            status_code=502,
            detail=f"GitHub API error: {str(e)}"
        )


@app.get("/github/pr/{owner}/{repo}/{pr_number}")
def get_pull_request(owner: str, repo: str, pr_number: int):

    try:
        repository = github.get_repo(f"{owner}/{repo}")
        pull_request = repository.get_pull(pr_number)

        return {
            "number": pull_request.number,
            "title": pull_request.title,
            "state": pull_request.state,
            "author": pull_request.user.login,
            "source_branch": pull_request.head.ref,
            "target_branch": pull_request.base.ref
        }
    except Exception as e:
            raise HTTPException(
                status_code=500,
                detail=str(e)
            )

@app.get("/github/pr/{owner}/{repo}/{pr_number}/files")
def get_changed_files(owner: str, repo: str, pr_number: int):

    try:
        repository = github.get_repo(f"{owner}/{repo}")
        pull_request = repository.get_pull(pr_number)

        files = []

        for file in pull_request.get_files():
            files.append({
                "filename": file.filename,
                "status": file.status,
                "additions": file.additions,
                "deletions": file.deletions,
                "changes": file.changes
            })

        return {
            "pr_number": pr_number,
            "total_files": len(files),
            "files": files
        }

    

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

@app.get("/github/pr/{owner}/{repo}/{pr_number}/diff")
def get_pull_request_diff(owner: str, repo: str, pr_number: int):

    try:
        repository = github.get_repo(f"{owner}/{repo}")
        pull_request = repository.get_pull(pr_number)

        files = []

        for file in pull_request.get_files():
            files.append({
                "filename": file.filename,
                "status": file.status,
                "patch": file.patch
            })

        return {
            "pr_number": pr_number,
            "total_files": len(files),
            "files": files
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )


def post_pr_security_comment(
    owner: str,
    repo: str,
    pr_number: int,
    findings: list,
    ai_analysis: dict | None = None,
):
    try:
        repository = github.get_repo(f"{owner}/{repo}")
        pull_request = repository.get_pull(pr_number)

        lines = [
            "## 🛡️ CodeGuardian AI Security Review",
            "",
            f"**Total Scanner Findings:** {len(findings)}",
            "",
            "Scanned with Semgrep, Bandit, and Gitleaks.",
            "",
        ]

        if not findings:
            lines.append("✅ No security findings were reported by the scanners.")
        else:
            for finding in findings:
                severity = finding.get("severity", "UNKNOWN")
                tool = finding.get("tool", "Unknown")
                title = finding.get("title", "Security Issue")
                file = finding.get("file", "Unknown")
                line = finding.get("line", "Unknown")
                message = finding.get("message", "No description available")

                lines.extend([
                    f"### {severity} — {title}",
                    f"**Tool:** {tool}",
                    f"**File:** `{file}`",
                    f"**Line:** {line}",
                    "",
                    f"**Scanner evidence:** {message}",
                    "",
                ])

        lines.extend([
            "---",
            "",
            "## 🤖 Groq AI Analysis",
            "",
        ])

        if ai_analysis and ai_analysis.get("status") == "success":
            lines.extend([
                "**AI Summary:**",
                str(ai_analysis.get("summary", "No summary provided.")),
                "",
            ])

            ai_findings = ai_analysis.get("findings", [])

            if ai_findings:
                lines.append("### AI Explanations and Recommendations")

                for item in ai_findings:
                    if not isinstance(item, dict):
                        continue

                    lines.extend([
                        "",
                        f"#### {item.get('severity', 'Unknown')} — "
                        f"{item.get('title', 'Security Finding')}",
                        "",
                        f"**Explanation:** {item.get('explanation', 'Not provided.')}",
                        "",
                        f"**Potential Impact:** {item.get('impact', 'Not provided.')}",
                        "",
                        f"**Recommended Fix:** {item.get('recommended_fix', 'Not provided.')}",
                        "",
                        f"**AI Confidence:** {item.get('confidence', 'Unknown')}",
                    ])
        else:
            lines.extend([
                "AI analysis was unavailable for this scan.",
                "The scanner findings above are preserved.",
            ])

        lines.extend([
            "",
            "---",
            "_AI recommendations are advisory. Verify findings and fixes before merging._",
        ])

        pull_request.create_issue_comment("\n".join(lines))

        print(f"Security report posted to PR #{pr_number}")

    except Exception as e:
        print(f"Failed to post PR comment: {str(e)}")

def process_webhook_security(owner: str, repo: str, pr_number: int):
    try:
        print(
            f"Starting security scan for "
            f"{owner}/{repo} PR #{pr_number}"
        )

        # Step 1: Semgrep scan
        semgrep_results = scan_github_pr_with_semgrep(
            owner, repo, pr_number
        )
        semgrep_findings = normalize_semgrep_results(
            semgrep_results
        )

        # Step 2: Bandit scan
        bandit_results = scan_github_pr_with_bandit(
            owner, repo, pr_number
        )
        bandit_findings = normalize_bandit_results(
            bandit_results
        )

        # Step 3: Gitleaks scan
        gitleaks_results = scan_github_pr_with_gitleaks(
            owner, repo, pr_number
        )
        gitleaks_findings = normalize_gitleaks_results(
            gitleaks_results
        )

        # Preserve all original scanner findings
        findings = (
            semgrep_findings
            + bandit_findings
            + gitleaks_findings
        )

        print(f"Security scans completed for PR #{pr_number}")
        print(f"Total scanner findings: {len(findings)}")
        print(json.dumps(findings, indent=2))

        # Step 4: Analyze scanner findings with Groq
        print("Starting Groq AI analysis...")

        ai_analysis = analyze_security_findings(findings)

        print(
            "Groq AI analysis status: "
            f"{ai_analysis.get('status', 'unknown')}"
        )

        # Step 5: Post scanner findings and AI analysis
        post_pr_security_comment(
            owner,
            repo,
            pr_number,
            findings,
            ai_analysis,
        )

    except Exception as e:
        print(
            f"Webhook security scan failed: "
            f"{type(e).__name__}: {e}"
        )

@app.post("/webhook/github")
async def github_webhook(
    request: Request,
    background_tasks: BackgroundTasks):

    payload = await request.body()

    signature = request.headers.get(
        "X-Hub-Signature-256"
    )

    if not signature:
        raise HTTPException(
            status_code=401,
            detail="Missing GitHub signature"
        )

    expected_signature = "sha256=" + hmac.new(
        GITHUB_WEBHOOK_SECRET.encode(),
        payload,
        hashlib.sha256
    ).hexdigest()

    if not hmac.compare_digest(
        signature,
        expected_signature
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid GitHub signature"
        )

    data = json.loads(payload)

    event = request.headers.get(
        "X-GitHub-Event"
    )

    # Only process Pull Request events
    if event != "pull_request":
        return {
            "status": "success",
            "message": f"Webhook received: {event}"
        }

    action = data.get("action")

    # Scan when PR is opened, updated, or reopened
    if action not in [
        "opened",
        "synchronize",
        "reopened"
    ]:
        return {
            "status": "success",
            "message": f"Pull request action ignored: {action}"
        }

    owner = data["repository"]["owner"]["login"]
    repo = data["repository"]["name"]
    pr_number = data["pull_request"]["number"]

    background_tasks.add_task(
        process_webhook_security,
        owner,
        repo,
        pr_number
    )

    return {
        "status": "success",
        "message": "Pull request received. Security scan started.",
        "pr_number": pr_number
    }

@app.get("/github/pr/{owner}/{repo}/{pr_number}/content")
def get_pr_file_content(owner: str, repo: str, pr_number: int):

    try:
        repository = github.get_repo(f"{owner}/{repo}")
        pull_request = repository.get_pull(pr_number)

        files = []

        for file in pull_request.get_files():

            file_content = repository.get_contents(
                file.filename,
                ref=pull_request.head.sha
            )

            content = file_content.decoded_content.decode("utf-8")

            files.append({
                "filename": file.filename,
                "status": file.status,
                "language": detect_language(file.filename),
                "content": content
                })

        return {
            "pr_number": pr_number,
            "total_files": len(files),
            "files": files
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

def detect_language(filename: str):

    extension = filename.lower().split(".")[-1]

    languages = {
        "py": "Python",
        "js": "JavaScript",
        "ts": "TypeScript",
        "java": "Java",
        "cpp": "C++",
        "c": "C",
        "go": "Go",
        "rs": "Rust",
        "php": "PHP",
        "rb": "Ruby",
        "cs": "C#",
        "html": "HTML",
        "css": "CSS",
        "json": "JSON",
        "yaml": "YAML",
        "yml": "YAML",
        "md": "Markdown"
    }

    return languages.get(extension, "Unknown")



def run_semgrep(folder_path: str):

    try:
        print(f"Starting Semgrep scan: {folder_path}")

        result = subprocess.run(
            [
                "semgrep",
                "scan",
                "--config=p/security-audit",
                "--json",
                "--quiet",
                "--no-git-ignore",
                "--metrics=off",
                "--jobs=1",
                ".",
            ],
            cwd=folder_path,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=120,
        )

        if result.returncode not in (0, 1):
            print(f"Semgrep exit code: {result.returncode}")
            print(f"Semgrep stderr: {result.stderr[:2000]}")

            raise RuntimeError(
                f"Semgrep exited with code {result.returncode}"
            )

        if not result.stdout.strip():
            raise RuntimeError(
                "Semgrep returned empty JSON output."
            )

        scan_results = json.loads(result.stdout)

        if not isinstance(scan_results, dict):
            raise RuntimeError("Invalid Semgrep response.")

        if not isinstance(scan_results.get("results"), list):
            raise RuntimeError("Missing Semgrep results.")

        print(
            f"Semgrep completed: "
            f"{len(scan_results['results'])} findings"
        )

        return scan_results

    except subprocess.TimeoutExpired:
        raise RuntimeError(
            "Semgrep scan timed out after 120 seconds."
        )

    except Exception as e:
        raise RuntimeError(
            f"Semgrep scan failed: {str(e)}"
        ) from e


@app.get("/security/semgrep-test")
def semgrep_test():

    try:
        results = run_semgrep("semgrep-test")

        return {
            "status": "success",
            "results": results
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

def scan_github_pr_with_semgrep(owner: str, repo: str, pr_number: int):

    repository = github.get_repo(f"{owner}/{repo}")
    pull_request = repository.get_pull(pr_number)

    with tempfile.TemporaryDirectory() as temp_dir:

        for file in pull_request.get_files():

            if not file.patch:
                continue

            try:
                file_content = repository.get_contents(
                    file.filename,
                    ref=pull_request.head.sha
                )

                content = file_content.decoded_content.decode("utf-8")

                file_path = os.path.join(
                    temp_dir,
                    file.filename
                )

                os.makedirs(
                    os.path.dirname(file_path),
                    exist_ok=True
                )

                with open(
                    file_path,
                    "w",
                    encoding="utf-8"
                ) as output_file:

                    output_file.write(content)

            except Exception as e:
                print(
                    f"Could not download {file.filename}: {e}"
                )

        return run_semgrep(temp_dir)

def scan_github_pr_with_bandit(owner: str, repo: str, pr_number: int):

    repository = github.get_repo(f"{owner}/{repo}")
    pull_request = repository.get_pull(pr_number)

    with tempfile.TemporaryDirectory() as temp_dir:

        for file in pull_request.get_files():

            if not file.patch:
                continue

            # Bandit only works with Python files
            if not file.filename.lower().endswith(".py"):
                continue

            try:
                file_content = repository.get_contents(
                    file.filename,
                    ref=pull_request.head.sha
                )

                content = file_content.decoded_content.decode("utf-8")

                file_path = os.path.join(
                    temp_dir,
                    file.filename
                )

                os.makedirs(
                    os.path.dirname(file_path),
                    exist_ok=True
                )

                with open(
                    file_path,
                    "w",
                    encoding="utf-8"
                ) as output_file:

                    output_file.write(content)

            except Exception as e:
                print(
                    f"Could not download {file.filename}: {e}"
                )

        return run_bandit(temp_dir)

    
def normalize_semgrep_results(semgrep_data):

    findings = []

    for result in semgrep_data.get("results", []):

        metadata = result.get("extra", {}).get("metadata", {})
        message = result.get("extra", {}).get("message", "")

        cwe = metadata.get("cwe", [])

        if isinstance(cwe, list) and cwe:
            cwe = cwe[0]
        else:
            cwe = None

        vulnerability_class = metadata.get(
            "vulnerability_class",
            []
        )

        if isinstance(vulnerability_class, list) and vulnerability_class:
            title = vulnerability_class[0]
        else:
            title = result.get("check_id", "Unknown Issue")

        severity = result.get(
            "extra", {}
        ).get("severity", "INFO")

        # Convert Semgrep severity to our standard severity
        severity_map = {
            "ERROR": "HIGH",
            "WARNING": "MEDIUM",
            "INFO": "LOW"
        }

        findings.append({
            "tool": "Semgrep",
            "file": os.path.basename(result.get("path", "")),
            "line": result.get("start", {}).get("line"),
            "severity": severity_map.get(
                severity,
                "LOW"
            ),
            "category": metadata.get(
                "category",
                "security"
            ),
            "title": title,
            "message": message,
            "cwe": cwe
        })

    return findings

def normalize_bandit_results(bandit_data):

    findings = []

    for result in bandit_data.get("results", []):

        severity = result.get(
            "issue_severity",
            "LOW"
        ).upper()

        severity_map = {
            "HIGH": "HIGH",
            "MEDIUM": "MEDIUM",
            "LOW": "LOW"
        }

        cwe_data = result.get("issue_cwe", {})
        cwe_id = cwe_data.get("id")

        findings.append({
            "tool": "Bandit",
            "file": os.path.basename(result.get("filename", "")),
            "line": result.get("line_number"),
            "severity": severity_map.get(
                severity,
                "LOW"
            ),
            "category": "security",
            "title": result.get(
                "test_name",
                "Security Issue"
            ),
            "message": result.get(
                "issue_text",
                ""
            ),
            "cwe": f"CWE-{cwe_id}" if cwe_id else None,
            "rule_id": result.get("test_id"),
            "confidence": result.get(
                "issue_confidence"
            )
        })

    return findings

def normalize_gitleaks_results(gitleaks_data):
    findings = []

    for result in gitleaks_data:
        findings.append({
            "tool": "Gitleaks",
            "file": os.path.basename(
                result.get("File", "")
            ),
            "line": result.get("StartLine"),
            "severity": "HIGH",
            "category": "secret",
            "title": result.get(
                "RuleID",
                "Secret Detected"
            ),
            "message": result.get(
                "Description",
                "Potential secret detected"
            ),
            "cwe": None,
            "rule_id": result.get("RuleID"),
            "secret": result.get("Secret", "")
        })

    return findings

def run_bandit(folder_path: str):

    try:
        result = subprocess.run(
            [
                "bandit",
                "-r",
                folder_path,
                "-f",
                "json"
            ],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace"
        )

        return json.loads(result.stdout)

    except Exception as e:
        raise RuntimeError(
            f"Bandit scan failed: {str(e)}"
        )

def run_gitleaks(folder_path: str):
    try:

        result = subprocess.run(
            [
                "gitleaks",  #write only gitleaks for deployment
                "dir",
                folder_path,
                "--report-format",
                "json",
                "--report-path",
                os.path.join(folder_path, "gitleaks-report.json"),
                "--no-banner"
            ],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace"
        )

        report_path = os.path.join(
            folder_path,
            "gitleaks-report.json"
        )

        if os.path.exists(report_path):
            with open(report_path, "r", encoding="utf-8") as f:
                return json.load(f)

        return []

    except Exception as e:
        raise RuntimeError(
            f"Gitleaks scan failed: {str(e)}"
        )

@app.get("/security/bandit-test")
def bandit_test():

    try:

        results = run_bandit("semgrep-test")

        return {
            "status": "success",
            "scanner": "Bandit",
            "results": results
        }

    except Exception as e:

        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

@app.get("/github/pr/{owner}/{repo}/{pr_number}/bandit")
def scan_pr_bandit(owner: str, repo: str, pr_number: int):

    try:

        results = scan_github_pr_with_bandit(
            owner,
            repo,
            pr_number
        )

        findings = normalize_bandit_results(results)

        return {
            "status": "success",
            "pr_number": pr_number,
            "findings_count": len(findings),
            "findings": findings
        }

    except Exception as e:

        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

def scan_github_pr_with_gitleaks(owner: str, repo: str, pr_number: int):
    repository = github.get_repo(f"{owner}/{repo}")
    pull_request = repository.get_pull(pr_number)

    with tempfile.TemporaryDirectory() as temp_dir:

        for file in pull_request.get_files():
            if not file.patch:
                continue

            try:
                file_content = repository.get_contents(
                    file.filename,
                    ref=pull_request.head.sha
                )

                content = file_content.decoded_content.decode("utf-8")

                file_path = os.path.join(
                    temp_dir,
                    file.filename
                )

                os.makedirs(
                    os.path.dirname(file_path),
                    exist_ok=True
                )

                with open(
                    file_path,
                    "w",
                    encoding="utf-8"
                ) as output_file:
                    output_file.write(content)

            except Exception as e:
                print(
                    f"Could not download {file.filename}: {e}"
                )

        return run_gitleaks(temp_dir)
    
@app.get("/github/pr/{owner}/{repo}/{pr_number}/security")
def scan_pr_security(owner: str, repo: str, pr_number: int):
    try:
        semgrep_results = scan_github_pr_with_semgrep(
            owner, repo, pr_number
        )
        semgrep_findings = normalize_semgrep_results(
            semgrep_results
        )

        bandit_results = scan_github_pr_with_bandit(
            owner, repo, pr_number
        )
        bandit_findings = normalize_bandit_results(
            bandit_results
        )

        gitleaks_results = scan_github_pr_with_gitleaks(
            owner, repo, pr_number
        )
        gitleaks_findings = normalize_gitleaks_results(
            gitleaks_results
        )

        findings = (
            semgrep_findings
            + bandit_findings
            + gitleaks_findings
        )

        return {
            "status": "success",
            "pr_number": pr_number,
            "total_findings": len(findings),
            "findings": findings
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        ) 



@app.get("/github/pr/{owner}/{repo}/{pr_number}/multi-agent")
def analyze_pr_with_agents(
    owner: str,
    repo: str,
    pr_number: int,
):
    try:
        repository = github.get_repo(f"{owner}/{repo}")
        pull_request = repository.get_pull(pr_number)

        source_files = []
        skipped_files = []

        # Fetch changed Python files from the PR head
        for changed_file in pull_request.get_files():

            if changed_file.status == "removed":
                continue

            if not changed_file.filename.endswith(".py"):
                continue

            try:
                content_file = pull_request.head.repo.get_contents(
                    changed_file.filename,
                    ref=pull_request.head.sha,
                )

                content = content_file.decoded_content.decode(
                    "utf-8",
                    errors="replace",
                )

                source_files.append({
                    "filename": changed_file.filename,
                    "content": content,
                    "status": changed_file.status,
                    "patch": changed_file.patch or "",
                })

            except Exception:
                skipped_files.append(changed_file.filename)

        # Execute the multi-agent workflow
        report = run_supervisor(
            owner=owner,
            repo=repo,
            pr_number=pr_number,
            source_files=source_files,
        )

        report["analyzed_files"] = len(source_files)
        report["skipped_files"] = skipped_files

        if skipped_files and report["status"] == "success":
            report["status"] = "partial"

        return report

    except Exception as error:
        print(f"Multi-agent analysis failed: {type(error).__name__}")

        raise HTTPException(
            status_code=500,
            detail="Multi-agent analysis failed.",
        )
