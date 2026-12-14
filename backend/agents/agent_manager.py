
import json
import sqlite3

from pathlib import Path
from datetime import datetime, timezone
from contextlib import contextmanager


DB_PATH = (
    Path(__file__).resolve().parent.parent
    / "agent_management.db"
)


DEFAULT_AGENTS = {
    "security": {
        "name": "Security Agent",
        "enabled": True,
        "sensitivity": "High",
        "maxFindings": 20,
    },
    "quality": {
        "name": "Code Quality Agent",
        "enabled": True,
        "sensitivity": "Medium",
        "maxFindings": 15,
    },
    "testing": {
        "name": "Test Gap Agent",
        "enabled": True,
        "sensitivity": "Medium",
        "maxFindings": 12,
    },
    "documentation": {
        "name": "Documentation Agent",
        "enabled": True,
        "sensitivity": "Low",
        "maxFindings": 10,
    },
}


@contextmanager
def get_connection():

    connection = sqlite3.connect(DB_PATH, timeout=10)
    connection.row_factory = sqlite3.Row

    try:
        yield connection
        connection.commit()

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


# Initialize database

def initialize_agent_database():

    with get_connection() as connection:

        connection.execute("""
            CREATE TABLE IF NOT EXISTS agents (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                enabled INTEGER NOT NULL,
                sensitivity TEXT NOT NULL,
                max_findings INTEGER NOT NULL
            )
        """)

        connection.execute("""
            CREATE TABLE IF NOT EXISTS agent_activity (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                agent_id TEXT NOT NULL,
                event TEXT NOT NULL,
                status TEXT NOT NULL,
                details TEXT,
                created_at TEXT NOT NULL
            )
        """)

        for agent_id, agent in DEFAULT_AGENTS.items():

            connection.execute("""
                INSERT OR IGNORE INTO agents (
                    id,
                    name,
                    enabled,
                    sensitivity,
                    max_findings
                )
                VALUES (?, ?, ?, ?, ?)
            """, (
                agent_id,
                agent["name"],
                int(agent["enabled"]),
                agent["sensitivity"],
                agent["maxFindings"],
            ))


# Convert database row to API response

def format_agent(row):

    return {
        "id": row["id"],
        "name": row["name"],
        "enabled": bool(row["enabled"]),
        "status": (
            "Enabled" if row["enabled"] else "Disabled"
        ),
        "config": {
            "sensitivity": row["sensitivity"],
            "maxFindings": row["max_findings"],
        },
    }


# Get all agents

def get_all_agents():

    with get_connection() as connection:

        rows = connection.execute(
            "SELECT * FROM agents ORDER BY rowid"
        ).fetchall()

    return [format_agent(row) for row in rows]


# Get individual agent

def get_agent(agent_id: str):

    with get_connection() as connection:

        row = connection.execute(
            "SELECT * FROM agents WHERE id = ?",
            (agent_id,),
        ).fetchone()

    return format_agent(row) if row else None


# Record agent activity

def log_agent_activity(
    agent_id: str,
    event: str,
    status: str,
    details=None,
):

    with get_connection() as connection:

        connection.execute("""
            INSERT INTO agent_activity (
                agent_id,
                event,
                status,
                details,
                created_at
            )
            VALUES (?, ?, ?, ?, ?)
        """, (
            agent_id,
            event,
            status,
            json.dumps(details or {}),
            datetime.now(timezone.utc).isoformat(),
        ))


# Enable or disable agent

def set_agent_enabled(agent_id: str, enabled: bool):

    if get_agent(agent_id) is None:
        return None

    with get_connection() as connection:

        connection.execute("""
            UPDATE agents
            SET enabled = ?
            WHERE id = ?
        """, (
            int(enabled),
            agent_id,
        ))

    log_agent_activity(
        agent_id,
        "Agent enabled" if enabled else "Agent disabled",
        "success",
    )

    return get_agent(agent_id)


# Update configuration

def update_agent_config(
    agent_id: str,
    sensitivity: str,
    max_findings: int,
):

    if get_agent(agent_id) is None:
        return None

    if sensitivity not in ("Low", "Medium", "High"):
        raise ValueError("Invalid sensitivity.")

    if not 1 <= max_findings <= 100:
        raise ValueError(
            "Maximum findings must be between 1 and 100."
        )

    with get_connection() as connection:

        connection.execute("""
            UPDATE agents
            SET sensitivity = ?, max_findings = ?
            WHERE id = ?
        """, (
            sensitivity,
            max_findings,
            agent_id,
        ))

    log_agent_activity(
        agent_id,
        "Configuration updated",
        "success",
        {
            "sensitivity": sensitivity,
            "maxFindings": max_findings,
        },
    )

    return get_agent(agent_id)


# Restore default configuration

def reset_agent_config(agent_id: str):

    defaults = DEFAULT_AGENTS.get(agent_id)

    if defaults is None:
        return None

    return update_agent_config(
        agent_id,
        defaults["sensitivity"],
        defaults["maxFindings"],
    )


# Retrieve agent activity

def get_agent_activity(agent_id: str, limit: int = 20):

    limit = max(1, min(limit, 100))

    with get_connection() as connection:

        rows = connection.execute("""
            SELECT *
            FROM agent_activity
            WHERE agent_id = ?
            ORDER BY id DESC
            LIMIT ?
        """, (
            agent_id,
            limit,
        )).fetchall()

    return [
        {
            **dict(row),
            "details": json.loads(row["details"] or "{}"),
        }
        for row in rows
    ]


initialize_agent_database()
