import os
import json
import httpx
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from prompt import SYSTEM_PROMPT
from demo import demo

app = FastAPI(title="Diagram Agent")
KEY = os.getenv("OPENAI_API_KEY", "").strip()
ALLOWED = {"create", "connect", "color", "move", "delete", "update_label"}


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=5000)
    elements: list[dict] = Field(default_factory=list)
    history: list[dict] = Field(default_factory=list)


@app.get("/health")
def health():
    return {"status": "ok", "mode": "live" if KEY else "demo"}


@app.post("/chat")
def chat(request: ChatRequest):
    if not KEY:
        return demo(request.message, request.elements)

    payload = {"message": request.message, "current_diagram": request.elements,
               "recent_chat": request.history[-6:]}
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": json.dumps(payload, ensure_ascii=False)},
    ]
    try:
        response = httpx.post(
            "https://api.openai.com/v1/chat/completions",
            headers={"Authorization": f"Bearer {KEY}"},
            json={"model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
                  "messages": messages, "response_format": {"type": "json_object"}},
            timeout=60,
        )
        response.raise_for_status()
        data = json.loads(response.json()["choices"][0]["message"]["content"])
        actions = data["actions"]
        if not isinstance(actions, list) or not all(a["type"] in ALLOWED for a in actions):
            raise ValueError()
        return {"reply": str(data["reply"]), "actions": actions}
    except httpx.HTTPStatusError as err:
        raise HTTPException(
            502,
            f"Model API error ({err.response.status_code}). "
            "Check your API key and model configuration."
        )

    except (httpx.HTTPError, KeyError, TypeError, ValueError, IndexError):
        raise HTTPException(
            502,
            "Failed to receive a valid response from the model."
        )
