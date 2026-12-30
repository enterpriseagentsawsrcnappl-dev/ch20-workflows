"""Run summary adapter. The workflow itself is rule-driven; the model only writes a summary of a run.

OfflineSummarizer is deterministic and is the default (tests and the local demo).
BedrockSummarizer calls Amazon Bedrock through the Converse API when WORKFLOW_MODEL_PROVIDER=bedrock.
Neither summarizer may change a run's status: status comes only from the graph.
"""

from __future__ import annotations

from typing import Any, Protocol

from app.config import Settings


class Summarizer(Protocol):
    name: str

    def summarize(self, run: dict[str, Any]) -> str: ...


def _names(items: list[dict[str, Any]], key: str) -> str:
    return ", ".join(item[key] for item in items) or "none"


class OfflineSummarizer:
    name = "offline-template-v1"

    def summarize(self, run: dict[str, Any]) -> str:
        comp = [c["step"] for c in run.get("compensations", []) if c.get("status") == "done"]
        reason = run.get("failure") or "none"
        return (
            f"Run {run['id']} of {run['template_name']} is {run['status']}. "
            f"Completed steps: {_names(run.get('completed', []), 'step')}. "
            f"Compensated steps: {', '.join(comp) or 'none'}. Reason: {reason}."
        )


class BedrockSummarizer:  # pragma: no cover - needs AWS credentials; not used in tests
    name = "bedrock"

    def __init__(self, settings: Settings) -> None:
        import boto3

        self._client = boto3.client("bedrock-runtime", region_name=settings.aws_region)
        self._model_id = settings.bedrock_model_id

    def summarize(self, run: dict[str, Any]) -> str:
        prompt = (
            "Summarize this workflow run in two sentences. Do not add facts.\n"
            f"Status: {run['status']}. Completed: {_names(run.get('completed', []), 'step')}. "
            f"Reason: {run.get('failure') or 'none'}."
        )
        resp = self._client.converse(
            modelId=self._model_id,
            messages=[{"role": "user", "content": [{"text": prompt}]}],
            inferenceConfig={"maxTokens": 120, "temperature": 0},
        )
        return resp["output"]["message"]["content"][0]["text"].strip()


def build_summarizer(settings: Settings) -> Summarizer:
    if settings.model_provider == "bedrock":  # pragma: no cover
        return BedrockSummarizer(settings)
    return OfflineSummarizer()
