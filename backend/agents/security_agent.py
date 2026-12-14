
from ai_analyzer import analyze_security_findings


def security_agent(owner: str, repo: str, pr_number: int) -> dict:

    from main import (
        scan_github_pr_with_semgrep,
        scan_github_pr_with_bandit,
        scan_github_pr_with_gitleaks,
        normalize_semgrep_results,
        normalize_bandit_results,
        normalize_gitleaks_results,
    )

    findings = []
    errors = []
    scanner_status = []

    scanners = [
        (
            "Semgrep",
            scan_github_pr_with_semgrep,
            normalize_semgrep_results,
        ),
        (
            "Bandit",
            scan_github_pr_with_bandit,
            normalize_bandit_results,
        ),
        (
            "Gitleaks",
            scan_github_pr_with_gitleaks,
            normalize_gitleaks_results,
        ),
    ]

    # Run each scanner independently
    for name, scan_function, normalize_function in scanners:

        try:
            raw_results = scan_function(
                owner, repo, pr_number
            )

            scanner_findings = normalize_function(raw_results)

            # Protect sensitive Gitleaks values
            if name == "Gitleaks":
                scanner_findings = [
                    {
                        "tool": "Gitleaks",
                        "file": finding.get("file", ""),
                        "line": finding.get("line"),
                        "severity": "HIGH",
                        "category": "secret_detection",
                        "title": "Potential exposed secret",
                        "message": (
                            "Gitleaks detected a potential secret. "
                            "Sensitive values have been withheld."
                        ),
                    }
                    for finding in scanner_findings
                ]

            findings.extend(scanner_findings)

            scanner_status.append({
                "scanner": name,
                "status": "success",
                "total_findings": len(scanner_findings),
            })

        except Exception as error:

            errors.append({
                "scanner": name,
                "error": type(error).__name__,
            })

            scanner_status.append({
                "scanner": name,
                "status": "failed",
                "total_findings": 0,
            })

            print(f"{name} failed: {type(error).__name__}: {error}")

    # Determine overall security status
    successful_scanners = sum(
        scanner["status"] == "success"
        for scanner in scanner_status
    )

    if successful_scanners == len(scanners):
        status = "success"
    elif successful_scanners == 0:
        status = "failed"
    else:
        status = "partial"

    # AI analysis must not discard scanner results
    try:
        ai_analysis = analyze_security_findings(findings)

    except Exception:
        ai_analysis = {
            "status": "unavailable",
            "findings": [],
        }

    return {
        "agent": "Security Agent",
        "status": status,
        "total_findings": len(findings),
        "findings": findings,
        "scanner_status": scanner_status,
        "errors": errors,
        "ai_analysis": ai_analysis,
    }
