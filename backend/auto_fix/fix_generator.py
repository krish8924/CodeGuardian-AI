
import os
import json
from groq import Groq


def generate_fix_suggestion(
    finding: dict,
    source_code: str
) -> dict:

    api_key = os.getenv("GROQ_API_KEY")

    if not api_key:
        raise ValueError("GROQ_API_KEY is not configured")

    client = Groq(api_key=api_key)

    prompt = f"""
You are a senior software security engineer.

Analyze the security finding and suggest a safe code fix.

Finding:
{json.dumps(finding, indent=2)}

Original source code:
{source_code}

Return ONLY valid JSON in this format:
{{
    "explanation": "Explain the vulnerability",
    "impact": "Explain its possible impact",
    "suggested_code": "Provide the complete corrected source code",
    "fix_summary": "Summarize the changes"
}}

Important:
- Preserve existing functionality.
- Do not invent missing code.
- Fix only the reported vulnerability.
- If the finding is unclear, explain that instead of guessing.
"""

    response = client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        messages=[
            {
                "role": "user",
                "content": prompt
            }
        ],
        temperature=0.2
    )

    result = response.choices[0].message.content

    return json.loads(result)
