import math
import time

import httpx


RETRYABLE_STATUS_CODES = frozenset({429, 500, 502, 503, 504})
MAX_RETRY_DELAY_SECONDS = 5.0


def _retry_delay(response: httpx.Response | None, attempt: int) -> float:
    backoff = min(0.25 * (attempt + 1), MAX_RETRY_DELAY_SECONDS)
    if response is None:
        return backoff
    raw = response.headers.get("Retry-After")
    if raw is None:
        return backoff
    try:
        seconds = float(raw)
    except (TypeError, ValueError):
        return backoff
    if not math.isfinite(seconds) or seconds < 0:
        return backoff
    return min(seconds, MAX_RETRY_DELAY_SECONDS)


def post_json(
    endpoint: str,
    *,
    headers: dict[str, str],
    payload: dict,
    timeout: float,
    max_retries: int,
) -> httpx.Response:
    for attempt in range(max_retries + 1):
        try:
            response = httpx.post(
                endpoint,
                headers=headers,
                timeout=timeout,
                json=payload,
            )
        except httpx.RequestError:
            if attempt >= max_retries:
                raise
            time.sleep(_retry_delay(None, attempt))
            continue
        if response.status_code in RETRYABLE_STATUS_CODES and attempt < max_retries:
            time.sleep(_retry_delay(response, attempt))
            continue
        response.raise_for_status()
        return response
    raise RuntimeError("Retry loop exited unexpectedly")
