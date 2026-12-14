from datetime import datetime, timezone
from time import perf_counter

from agents.agent_manager import (
    get_all_agents,
    log_agent_activity,
)
import operator

from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END

from agents.security_agent import security_agent
from agents.quality_agent import quality_agent
from agents.test_agent import test_agent
from agents.documentation_agent import documentation_agent
from agents.report_agent import report_agent

# 1. Shared state between agents

class AgentState(TypedDict):
    owner: str
    repo: str
    pr_number: int
    source_files: list
    agent_settings: dict
    agent_results: Annotated[list, operator.add]
    final_report: dict


# 2. Safe agent execution


def execute_agent(
    agent_id,
    agent_name,
    agent_function,
    state,
    *args,
):

    settings = state["agent_settings"][agent_id]
    started_at = perf_counter()

    if not settings["enabled"]:

        result = {
            "agent": agent_name,
            "status": "skipped",
            "total_findings": 0,
            "findings": [],
            "message": "Agent disabled by configuration.",
        }

    else:

        try:
            result = agent_function(*args)

            config = settings["config"]
            findings = result.get("findings", [])

            original_count = len(findings)

            severity_rank = {
                "CRITICAL": 5,
                "HIGH": 4,
                "MEDIUM": 3,
                "LOW": 2,
                "INFORMATIONAL": 1,
                "INFO": 1,
            }

            sensitivity_threshold = {
                "High": 1,
                "Medium": 2,
                "Low": 3,
            }

            threshold = sensitivity_threshold.get(
                config["sensitivity"], 1
            )

            filtered_findings = [
                finding
                for finding in findings
                if severity_rank.get(
                    str(
                        finding.get("severity", "")
                    ).upper(),
                    5,
                ) >= threshold
            ]

            filtered_findings.sort(
                key=lambda finding: severity_rank.get(
                    str(
                        finding.get("severity", "")
                    ).upper(),
                    5,
                ),
                reverse=True,
            )

            result["findings"] = filtered_findings[
                :config["maxFindings"]
            ]

            result["total_findings"] = len(
                result["findings"]
            )

            result["original_findings"] = original_count

            result["hidden_findings"] = (
                original_count - result["total_findings"]
            )

            result["config"] = config

        except Exception as error:

            result = {
                "agent": agent_name,
                "status": "failed",
                "total_findings": 0,
                "findings": [],
                "error": type(error).__name__,
            }

    result["agent_id"] = agent_id

    result["duration_seconds"] = round(
        perf_counter() - started_at,
        2,
    )

    result["executed_at"] = datetime.now(
        timezone.utc
    ).isoformat()

    # Store actual execution history
    try:
        log_agent_activity(
            agent_id=agent_id,
            event=(
                "PR review skipped"
                if result["status"] == "skipped"
                else "PR review executed"
            ),
            status=result["status"],
            details={
                "repository": (
                    f"{state['owner']}/{state['repo']}"
                ),
                "pr_number": state["pr_number"],
                "total_findings": result["total_findings"],
                "duration_seconds": result["duration_seconds"],
            },
        )

    except Exception as error:
        print(
            f"Activity logging failed: "
            f"{type(error).__name__}"
        )

    return result


def run_security(state: AgentState):

    result = execute_agent(
        "security",
        "Security Agent",
        security_agent,
        state,
        state["owner"],
        state["repo"],
        state["pr_number"],
    )

    return {"agent_results": [result]}


def run_quality(state: AgentState):

    result = execute_agent(
        "quality",
        "Quality Agent",
        quality_agent,
        state,
        state["source_files"],
    )

    return {"agent_results": [result]}


def run_test(state: AgentState):

    result = execute_agent(
        "testing",
        "Test-Gap Agent",
        test_agent,
        state,
        state["source_files"],
    )

    return {"agent_results": [result]}


def run_documentation(state: AgentState):

    result = execute_agent(
        "documentation",
        "Documentation Agent",
        documentation_agent,
        state,
        state["source_files"],
    )

    return {"agent_results": [result]}


# 7. Aggregate all agent results

def aggregate_results(state: AgentState):

    all_findings = []
    agent_status = []

    severity_order = {
        "CRITICAL": 0,
        "HIGH": 1,
        "MEDIUM": 2,
        "LOW": 3,
        "INFORMATIONAL": 4,
        "INFO": 4,
    }

    for result in state["agent_results"]:

        agent_status.append({
            "agent": result["agent"],
            "status": result["status"],
            "total_findings": result.get("total_findings", 0),
        })

        for finding in result.get("findings", []):
            all_findings.append({
                **finding,
                "agent": result["agent"],
            })

    all_findings.sort(
        key=lambda finding: severity_order.get(
            str(finding.get("severity", "")).upper(),
            5,
        )
    )

    successful_agents = sum(
        result["status"] == "success"
        for result in state["agent_results"]
    )

    if successful_agents == len(state["agent_results"]):
        status = "success"
    elif all(
        result["status"] == "failed"
        for result in state["agent_results"]
    ):
        status = "failed"
    else:
        status = "partial"

    return {
        "final_report": {
            "status": status,
            "repository": f"{state['owner']}/{state['repo']}",
            "pr_number": state["pr_number"],
            "total_agents": len(state["agent_results"]),
            "successful_agents": successful_agents,
            "total_findings": len(all_findings),
            "agent_status": agent_status,
            "findings": all_findings,
            "agent_results": state["agent_results"],
        }
    }


# 8. Build LangGraph workflow

workflow = StateGraph(AgentState)

workflow.add_node("security", run_security)
workflow.add_node("quality", run_quality)
workflow.add_node("test", run_test)
workflow.add_node("documentation", run_documentation)
workflow.add_node("aggregate", aggregate_results)


# Execute specialist agents in parallel

workflow.add_edge(START, "security")
workflow.add_edge(START, "quality")
workflow.add_edge(START, "test")
workflow.add_edge(START, "documentation")


# Wait for all four agents before aggregation

workflow.add_edge(
    ["security", "quality", "test", "documentation"],
    "aggregate",
)

workflow.add_edge("aggregate", END)


# Compile the workflow

supervisor_graph = workflow.compile()


# 9. Main supervisor function


def run_supervisor(
    owner: str,
    repo: str,
    pr_number: int,
    source_files: list,
) -> dict:

    agent_settings = {
        agent["id"]: agent
        for agent in get_all_agents()
    }

    result = supervisor_graph.invoke({
        "owner": owner,
        "repo": repo,
        "pr_number": pr_number,
        "source_files": source_files,
        "agent_settings": agent_settings,
        "agent_results": [],
        "final_report": {},
    })

    final_report = result["final_report"]

    final_report["enabled_agents"] = sum(
        agent["enabled"]
        for agent in agent_settings.values()
    )

    final_report["skipped_agents"] = sum(
        agent["status"] == "skipped"
        for agent in final_report["agent_results"]
    )

    final_report["hidden_findings"] = sum(
        agent.get("hidden_findings", 0)
        for agent in final_report["agent_results"]
    )

    final_report["consolidated_report"] = report_agent(
        final_report
    )

    return final_report
