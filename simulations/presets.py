from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class PresetConfig:
    annual_return_mean: float
    annual_return_volatility: float
    annual_inflation_mean: float
    annual_inflation_volatility: float


DEFAULT_PRESET_NAME = "balanced"

PRESETS: dict[str, PresetConfig] = {
    "conservative": PresetConfig(
        annual_return_mean=0.04,
        annual_return_volatility=0.07,
        annual_inflation_mean=0.025,
        annual_inflation_volatility=0.01,
    ),
    "balanced": PresetConfig(
        annual_return_mean=0.065,
        annual_return_volatility=0.12,
        annual_inflation_mean=0.025,
        annual_inflation_volatility=0.01,
    ),
    "growth": PresetConfig(
        annual_return_mean=0.08,
        annual_return_volatility=0.17,
        annual_inflation_mean=0.025,
        annual_inflation_volatility=0.012,
    ),
    "aggressive": PresetConfig(
        annual_return_mean=0.095,
        annual_return_volatility=0.23,
        annual_inflation_mean=0.025,
        annual_inflation_volatility=0.015,
    ),
}

PRESET_ALIASES: dict[str, str] = {
    "baseline": "balanced",
}


def get_preset_config(name: str) -> PresetConfig:
    key = (name or DEFAULT_PRESET_NAME).strip().lower()
    key = PRESET_ALIASES.get(key, key)
    if key not in PRESETS:
        available = ", ".join(sorted({*PRESETS.keys(), *PRESET_ALIASES.keys()}))
        raise ValueError(f"Unknown simulation preset '{name}'. Available presets: {available}.")
    return PRESETS[key]


def list_presets() -> list[str]:
    return sorted(PRESETS)
