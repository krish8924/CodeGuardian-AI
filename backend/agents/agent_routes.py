
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from agents.agent_manager import (
    get_all_agents,
    get_agent,
    set_agent_enabled,
    update_agent_config,
    reset_agent_config,
    get_agent_activity,
)


router = APIRouter(
    prefix="/agents",
    tags=["Agent Management"],
)


class AgentToggleRequest(BaseModel):
    enabled: bool


class AgentConfigRequest(BaseModel):
    sensitivity: Literal["Low", "Medium", "High"]
    maxFindings: int = Field(ge=1, le=100)


@router.get("")
def list_agents():

    agents = get_all_agents()

    return {
        "total_agents": len(agents),
        "active_agents": sum(
            agent["enabled"] for agent in agents
        ),
        "agents": agents,
    }


@router.get("/{agent_id}")
def agent_details(agent_id: str):

    agent = get_agent(agent_id)

    if agent is None:
        raise HTTPException(
            status_code=404,
            detail="Agent not found",
        )

    return agent


@router.patch("/{agent_id}/toggle")
def toggle_agent(
    agent_id: str,
    request: AgentToggleRequest,
):

    agent = set_agent_enabled(
        agent_id,
        request.enabled,
    )

    if agent is None:
        raise HTTPException(
            status_code=404,
            detail="Agent not found",
        )

    return agent


@router.put("/{agent_id}/config")
def save_configuration(
    agent_id: str,
    request: AgentConfigRequest,
):

    agent = update_agent_config(
        agent_id,
        request.sensitivity,
        request.maxFindings,
    )

    if agent is None:
        raise HTTPException(
            status_code=404,
            detail="Agent not found",
        )

    return agent


@router.post("/{agent_id}/reset")
def restore_defaults(agent_id: str):

    agent = reset_agent_config(agent_id)

    if agent is None:
        raise HTTPException(
            status_code=404,
            detail="Agent not found",
        )

    return agent


@router.get("/{agent_id}/activity")
def agent_activity(agent_id: str):

    if get_agent(agent_id) is None:
        raise HTTPException(
            status_code=404,
            detail="Agent not found",
        )

    return {
        "agent_id": agent_id,
        "activity": get_agent_activity(agent_id),
    }
