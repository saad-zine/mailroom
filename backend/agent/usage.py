"""Token accounting for the Groq LLM calls.

Groq returns usage on every completion (`input_tokens`, `output_tokens`).
Mailroom needs real numbers per email — the daily cap and the funding
decision in docs/DECISIONS.md are based on measured tokens, not guesses.

The tracker is thread-local because runs are synchronous and each request
is served on its own worker thread. `graph_runner` snapshots it around one
email to record that email's usage; there is no global mutable counter.

`gpt-oss-20b` also reports reasoning tokens inside `output_tokens`. They
are billed as output, so they are included, and the split is kept for the
record (reasoning tokens are useful when tuning prompts).
"""
import threading

from langchain_core.callbacks import BaseCallbackHandler


class _Usage(threading.local):
    def __init__(self) -> None:
        self.reset()

    def reset(self) -> None:
        self.calls = 0
        self.input_tokens = 0
        self.output_tokens = 0
        self.reasoning_tokens = 0
        self.history = []

    def add(self, input_tokens: int, output_tokens: int,
            reasoning_tokens: int = 0) -> None:
        input_tokens = max(0, input_tokens)
        output_tokens = max(0, output_tokens)
        reasoning_tokens = max(0, reasoning_tokens)
        self.calls += 1
        self.input_tokens += input_tokens
        self.output_tokens += output_tokens
        self.reasoning_tokens += reasoning_tokens
        self.history.append({
            "input_tokens": input_tokens,
            "output_tokens": output_tokens,
            "reasoning_tokens": reasoning_tokens,
            "total_tokens": input_tokens + output_tokens,
        })

    def snapshot(self) -> dict:
        return {
            "calls": self.calls,
            "input_tokens": self.input_tokens,
            "output_tokens": self.output_tokens,
            "reasoning_tokens": self.reasoning_tokens,
            "total_tokens": self.input_tokens + self.output_tokens,
        }


usage = _Usage()


def delta(before: dict, after: dict) -> dict:
    """Usage between two snapshots (per email, not per process)."""
    return {
        "calls": after["calls"] - before["calls"],
        "input_tokens": after["input_tokens"] - before["input_tokens"],
        "output_tokens": after["output_tokens"] - before["output_tokens"],
        "reasoning_tokens": after["reasoning_tokens"] - before["reasoning_tokens"],
        "total_tokens": after["total_tokens"] - before["total_tokens"],
    }


def format_usage(stats: dict) -> str:
    return (f"{stats['calls']} LLM calls · {stats['total_tokens']} tokens "
            f"({stats['input_tokens']} in / {stats['output_tokens']} out)")


class UsageTracker(BaseCallbackHandler):
    """Accumulate token usage from every LLM response on this thread."""

    def on_llm_end(self, response, **kwargs) -> None:  # type: ignore[override]
        # Preferred source: AIMessage.usage_metadata (langchain-core).
        for generations in getattr(response, "generations", []) or []:
            for generation in generations:
                message = getattr(generation, "message", None)
                metadata = getattr(message, "usage_metadata", None)
                if not metadata:
                    continue
                output_details = metadata.get("output_token_details") or {}
                usage.add(
                    int(metadata.get("input_tokens") or 0),
                    int(metadata.get("output_tokens") or 0),
                    int(output_details.get("reasoning") or 0),
                )
                return
        # Fallback: llm_output.token_usage (older providers).
        llm_output = getattr(response, "llm_output", None) or {}
        token_usage = llm_output.get("token_usage") or {}
        if token_usage:
            prompt = int(token_usage.get("prompt_tokens") or 0)
            completion = int(token_usage.get("completion_tokens") or 0)
            usage.add(prompt, completion)
