
import ast


def documentation_agent(source_files: list) -> dict:
    """
    Analyze Python source files for missing documentation.
    """

    findings = []
    errors = []

    try:
        for source_file in source_files:
            filename = source_file.get("filename", "")
            content = source_file.get("content", "")

            if not filename.endswith(".py"):
                continue

            try:
                tree = ast.parse(content)

            except SyntaxError:
                errors.append(f"Unable to parse {filename}")
                continue

            # 1. Check module documentation
            if not ast.get_docstring(tree):
                findings.append({
                    "agent": "Documentation Agent",
                    "tool": "Python AST",
                    "file": filename,
                    "line": 1,
                    "severity": "LOW",
                    "category": "documentation",
                    "title": "Missing module docstring",
                    "message": "This Python module has no docstring.",
                    "rule_id": "DOC001",
                    "recommendation": (
                        "Add a module-level docstring explaining "
                        "the purpose of this file."
                    ),
                })

            # 2. Check classes, functions and methods
            for node in ast.walk(tree):

                if not isinstance(
                    node,
                    (
                        ast.ClassDef,
                        ast.FunctionDef,
                        ast.AsyncFunctionDef,
                    ),
                ):
                    continue

                if node.name.startswith("_"):
                    continue

                if ast.get_docstring(node):
                    continue

                if isinstance(node, ast.ClassDef):
                    object_type = "class"
                    rule_id = "DOC002"
                else:
                    object_type = "function or method"
                    rule_id = "DOC003"

                findings.append({
                    "agent": "Documentation Agent",
                    "tool": "Python AST",
                    "file": filename,
                    "line": node.lineno,
                    "severity": "LOW",
                    "category": "documentation",
                    "title": f"Missing docstring for {node.name}",
                    "message": (
                        f"The {object_type} '{node.name}' "
                        "does not have a docstring."
                    ),
                    "rule_id": rule_id,
                    "symbol": node.name,
                    "recommendation": (
                        f"Add a docstring describing {node.name}, "
                        "its purpose and relevant behavior."
                    ),
                })

        return {
            "agent": "Documentation Agent",
            "status": "partial" if errors else "success",
            "total_findings": len(findings),
            "findings": findings,
            "errors": errors,
        }

    except Exception as error:
        return {
            "agent": "Documentation Agent",
            "status": "failed",
            "total_findings": len(findings),
            "findings": findings,
            "error": str(error),
        }
