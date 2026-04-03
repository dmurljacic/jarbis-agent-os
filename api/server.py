from __future__ import annotations

from fastapi import Body, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Literal, Optional

from api.auto_plan_routes import router as auto_plan_router
from api.simulation_routes import router as simulation_router
from simulations.monte_carlo import run_simulation
from simulations.schema import SIMULATION_INPUT_EXAMPLE, SimulationInputs, SimulationResponse


app = FastAPI(title="Jarbis API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(simulation_router)
app.include_router(auto_plan_router)


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    message: str
    history: Optional[List[ChatMessage]] = None


class ChatResponse(BaseModel):
    reply: str


@app.get("/health")
def health() -> dict:
    return {"ok": True}


@app.post("/chat", response_model=ChatResponse)
def chat(req: ChatRequest) -> ChatResponse:
    from core.orchestrator import orchestrate

    history = [m.model_dump() for m in (req.history or [])]
    reply = orchestrate(req.message, history)
    return ChatResponse(reply=reply)


@app.post(
    "/api/simulate",
    response_model=SimulationResponse,
    responses={
        400: {
            "description": "Invalid simulation request.",
            "content": {
                "application/json": {
                    "example": {"detail": "Unknown simulation preset 'wildcard'. Available presets: aggressive, baseline, conservative."}
                }
            },
        }
    },
)
def simulate(
    req: SimulationInputs = Body(
        ...,
        examples={
            "baseline": {
                "summary": "Baseline savings goal simulation",
                "value": SIMULATION_INPUT_EXAMPLE,
            }
        },
    ),
) -> SimulationResponse:
    try:
        return run_simulation(req)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
