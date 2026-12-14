
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from auto_fix.fix_generator import generate_fix_suggestion

router = APIRouter(prefix="/auto-fix", tags=["Auto Fix"])


class FixRequest(BaseModel):
    finding: dict
    source_code: str


@router.post("/suggest")
def suggest_fix(request: FixRequest):

    try:
        result = generate_fix_suggestion(
            finding=request.finding,
            source_code=request.source_code
        )

        return {
            "status": "success",
            "suggestion": result
        }

    except ValueError as error:
        raise HTTPException(status_code=500, detail=str(error))

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to generate fix: {str(error)}"
        )
