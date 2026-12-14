
import json
import subprocess
import sys


def quality_agent(source_files: list) -> dict:
    """
    Analyze Python source files for code quality issues using Ruff.
    """

    findings = []

    try:
        for source_file in source_files:
            filename = source_file.get("filename", "")
            content = source_file.get("content", "")

            if not filename.endswith(".py"):
                continue

            result = subprocess.run(
                [
                    sys.executable,
                    "-m",
                    "ruff",
                    "check",
                    "--output-format",
                    "json",
                    "--stdin-filename",
                    filename,
                    "-",
                ],
                input=content,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
            )

            if result.returncode not in (0, 1):
                raise RuntimeError(result.stderr or "Ruff execution failed")

            issues = json.loads(result.stdout or "[]")

            for issue in issues:
                findings.append({
                    "agent": "Quality Agent",
                    "tool": "Ruff",
                    "file": filename,
                    "line": issue.get("location", {}).get("row"),
                    "severity": "LOW",
                    "category": "code_quality",
                    "title": issue.get("code", "Code Quality Issue"),
                    "message": issue.get("message", ""),
                    "rule": issue.get("code"),
                })

        return {
            "agent": "Quality Agent",
            "status": "success",
            "total_findings": len(findings),
            "findings": findings,
        }

    except Exception as error:
        return {
            "agent": "Quality Agent",
            "status": "failed",
            "total_findings": len(findings),
            "findings": findings,
            "error": str(error),
        }
