
import ast


def test_agent(source_files: list) -> dict:
    """
    Identify potential test gaps in Python source files.
    """

    findings = []
    tested_names = set()

    try:
        # Step 1: Identify existing test functions
        for source_file in source_files:
            filename = source_file.get("filename", "")
            content = source_file.get("content", "")

            if not filename.endswith(".py"):
                continue

            basename = filename.replace("\\", "/").split("/")[-1]

            if not (
                basename.startswith("test_")
                or basename.endswith("_test.py")
            ):
                continue

            try:
                tree = ast.parse(content)

                for node in ast.walk(tree):
                    if isinstance(node, ast.Call):
                        if isinstance(node.func, ast.Name):
                            tested_names.add(node.func.id)

                        elif isinstance(node.func, ast.Attribute):
                            tested_names.add(node.func.attr)

            except SyntaxError:
                continue

        # Step 2: Analyze source functions
        for source_file in source_files:
            filename = source_file.get("filename", "")
            content = source_file.get("content", "")

            if not filename.endswith(".py"):
                continue

            basename = filename.replace("\\", "/").split("/")[-1]

            if (
                basename.startswith("test_")
                or basename.endswith("_test.py")
            ):
                continue

            try:
                tree = ast.parse(content)
            except SyntaxError:
                continue

            for node in ast.walk(tree):
                if not isinstance(
                    node, (ast.FunctionDef, ast.AsyncFunctionDef)
                ):
                    continue

                if node.name.startswith("_"):
                    continue

                branches = sum(
                    isinstance(
                        child,
                        (ast.If, ast.For, ast.While, ast.Try, ast.Match)
                    )
                    for child in ast.walk(node)
                )

                if node.name not in tested_names:
                    findings.append({
                        "agent": "Test-Gap Agent",
                        "tool": "Python AST",
                        "file": filename,
                        "line": node.lineno,
                        "severity": "MEDIUM" if branches > 0 else "LOW",
                        "category": "test_gap",
                        "title": f"Potential missing tests for {node.name}",
                        "message": (
                            f"No matching test call was found for "
                            f"'{node.name}' in the supplied files. "
                            f"Detected {branches} control-flow structures."
                        ),
                        "function": node.name,
                        "branches": branches,
                        "rule_id": "TEST001",
                        "recommendation": (
                            f"Add or verify unit tests for {node.name}, "
                            "including normal inputs, edge cases "
                            "and error conditions."
                        ),
                    })

        return {
            "agent": "Test-Gap Agent",
            "status": "success",
            "total_findings": len(findings),
            "findings": findings,
        }

    except Exception as error:
        return {
            "agent": "Test-Gap Agent",
            "status": "failed",
            "total_findings": len(findings),
            "findings": findings,
            "error": str(error),
        }
