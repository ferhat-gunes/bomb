#!/usr/bin/env python3
"""Strict Nano Banana 3 (gemini-nano-banana-3) API runner with sequential 4-key rotation.

Reads all GEMINI_API_KEY lines from C:\\Users\\Monster\\.bomb_keys.env (never prints keys).
Uses ONLY model `gemini-nano-banana-3`.
Rotates keys sequentially on quota/limit errors and exits with code 42 when all keys are exhausted.
"""
import argparse
import base64
import io
import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from PIL import Image

DEFAULT_ENV_FILE = Path(r"C:\Users\Monster\.bomb_keys.env")
ROOT = Path(__file__).resolve().parent.parent
KEY_STATE_FILE = ROOT / "pixel_chars" / ".nb3_key_state.json"
QUOTA_EXIT_CODE = 42
NB3_MODEL = "gemini-nano-banana-3"


def load_gemini_keys(env_file: Path) -> list[str]:
    keys: list[str] = []
    if env_file.exists():
        for raw_line in env_file.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#"):
                continue
            if "=" in line:
                k, v = line.split("=", 1)
                k_up = k.strip().upper()
                v_clean = v.strip().strip("\"'")
                if v_clean and ("GEMINI" in k_up or k_up.startswith("KEY")) and "MODEL" not in k_up:
                    for part in v_clean.replace(";", ",").split(","):
                        part = part.strip()
                        if part and part not in keys:
                            keys.append(part)
            elif line.startswith("AIza") and line not in keys:
                keys.append(line)
    env_k = os.environ.get("GEMINI_API_KEY", "").strip()
    if env_k and env_k not in keys:
        keys.append(env_k)
    return keys


def load_key_state(num_keys: int) -> dict:
    if KEY_STATE_FILE.exists():
        try:
            st = json.loads(KEY_STATE_FILE.read_text(encoding="utf-8"))
            if isinstance(st, dict) and st.get("num_keys") == num_keys:
                return st
        except Exception:
            pass
    return {"num_keys": num_keys, "active_index": 0, "exhausted_indices": [], "hard_402_indices": [], "succeeded_count": 0}


def save_key_state(st: dict) -> None:
    KEY_STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
    KEY_STATE_FILE.write_text(json.dumps(st, indent=2), encoding="utf-8")


def is_quota_error(code: int, body: str) -> bool:
    low = body.lower()
    if code in (429, 402):
        return True
    if code == 403 and any(w in low for w in ("quota", "billing", "limit", "exceeded", "insufficient")):
        return True
    if any(w in low for w in ("resource_exhausted", "quota", "insufficient", "rate limit", "billing")):
        return True
    return False


def is_valid_image(path: Path) -> bool:
    if not path.exists() or path.stat().st_size < 100:
        return False
    try:
        with Image.open(path) as im:
            im.verify()
        return True
    except Exception:
        return False


def encode_image_b64(path: Path) -> tuple[str, str]:
    ext = path.suffix.lower()
    mime = "image/jpeg" if ext in (".jpg", ".jpeg") else "image/png"
    return mime, base64.b64encode(path.read_bytes()).decode("ascii")


def _single_request(
    api_key: str,
    prompt: str,
    refs: list[Path],
    aspect: str,
    resolution: str | None,
    out_path: Path,
) -> tuple[str, str]:
    """Returns ('ok', msg) | ('quota', msg) | ('retry_no_size', msg) | ('error', msg)."""
    parts: list[dict] = []
    for ref in refs:
        mime, b64 = encode_image_b64(ref)
        parts.append({"inlineData": {"mimeType": mime, "data": b64}})
    parts.append({"text": prompt})

    img_cfg: dict[str, str] = {"aspectRatio": aspect}
    if resolution:
        img_cfg["imageSize"] = resolution

    payload = {
        "contents": [{"parts": parts}],
        "generationConfig": {
            "responseModalities": ["IMAGE"],
            "imageConfig": img_cfg,
        },
    }
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{NB3_MODEL}:generateContent"

    for attempt in range(3):
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            for cand in data.get("candidates") or []:
                for part in (cand.get("content") or {}).get("parts") or []:
                    inline = part.get("inlineData") or part.get("inline_data")
                    if inline and inline.get("data"):
                        raw = base64.b64decode(inline["data"])
                        im = Image.open(io.BytesIO(raw)).convert("RGBA")
                        out_path.parent.mkdir(parents=True, exist_ok=True)
                        im.save(out_path)
                        return "ok", f"saved {out_path} ({im.size})"
            return "error", f"no_image_in_response: {json.dumps(data)[:300]}"
        except urllib.error.HTTPError as e:
            err_body = e.read()[:600].decode("utf-8", errors="replace")
            if is_quota_error(e.code, err_body):
                return "quota", f"HTTP {e.code}: {err_body[:240]}"
            if e.code == 400 and resolution is not None and ("imageSize" in err_body or "image_size" in err_body):
                return "retry_no_size", err_body[:200]
            if e.code == 503 and attempt < 2:
                time.sleep(12)
                continue
            return "error", f"HTTP {e.code}: {err_body[:300]}"
        except Exception as exc:
            if attempt < 2:
                time.sleep(5)
                continue
            return "error", str(exc)
    return "error", "failed_after_503_retries"


def generate_image_nb3(
    prompt: str,
    refs: list[Path],
    aspect: str,
    resolution: str,
    out_path: Path,
    env_file: Path = DEFAULT_ENV_FILE,
) -> tuple[bool, str]:
    if is_valid_image(out_path):
        return True, "skipped_exists"

    keys = load_gemini_keys(env_file)
    if not keys:
        raise SystemExit("NO_API_KEY: No GEMINI_API_KEY found in C:\\Users\\Monster\\.bomb_keys.env")

    for r in refs:
        if not r.exists():
            raise FileNotFoundError(f"Missing reference image: {r}")

    st = load_key_state(len(keys))
    exhausted = set(st.get("exhausted_indices", []))
    hard_402 = set(st.get("hard_402_indices", []))
    idx = st.get("active_index", 0)
    if idx >= len(keys):
        idx = 0

    rpm_retried = False
    while len(exhausted) < len(keys):
        if idx in exhausted:
            idx = (idx + 1) % len(keys)
            continue

        status, msg = _single_request(keys[idx], prompt, refs, aspect, resolution, out_path)
        if status == "retry_no_size":
            status, msg = _single_request(keys[idx], prompt, refs, aspect, None, out_path)

        if status == "ok":
            st["active_index"] = idx
            st["exhausted_indices"] = sorted(exhausted)
            st["hard_402_indices"] = sorted(hard_402)
            st["succeeded_count"] = st.get("succeeded_count", 0) + 1
            save_key_state(st)
            time.sleep(1.5)
            return True, f"{msg} (key #{idx + 1}/{len(keys)})"

        if status == "quota":
            print(f"[NB3] Key #{idx + 1}/{len(keys)} hit limit: {msg}", file=sys.stderr, flush=True)
            exhausted.add(idx)
            if "402" in msg or "depleted" in msg.lower():
                hard_402.add(idx)
            st["exhausted_indices"] = sorted(exhausted)
            st["hard_402_indices"] = sorted(hard_402)
            if len(exhausted) < len(keys):
                idx = (idx + 1) % len(keys)
                st["active_index"] = idx
                save_key_state(st)
                continue
            # All keys hit quota in this pass: only do one 30s RPM wait if at least 1 image succeeded & non-402 keys exist
            non_402 = [i for i in range(len(keys)) if i not in hard_402]
            if st.get("succeeded_count", 0) > 0 and non_402 and not rpm_retried:
                rpm_retried = True
                print("[NB3] All keys paused (possible RPM); waiting 30s and retrying non-402 keys once...", file=sys.stderr, flush=True)
                time.sleep(30)
                exhausted = set(hard_402)
                idx = non_402[0]
                continue
            save_key_state(st)
            print(f"ALL_API_KEYS_EXHAUSTED: All {len(keys)} AI Studio API keys hit quota/limit.", file=sys.stderr, flush=True)
            sys.exit(QUOTA_EXIT_CODE)

        # Non-quota error
        raise RuntimeError(f"NB3 error on key #{idx + 1}: {msg}")

    print(f"ALL_API_KEYS_EXHAUSTED: All {len(keys)} AI Studio API keys exhausted.", file=sys.stderr, flush=True)
    sys.exit(QUOTA_EXIT_CODE)


def main():
    ap = argparse.ArgumentParser(description="Strict gemini-nano-banana-3 4-key runner")
    ap.add_argument("--env-file", default=str(DEFAULT_ENV_FILE))
    ap.add_argument("--check-key", action="store_true")
    ap.add_argument("--out", help="Output PNG path")
    ap.add_argument("--prompt", help="Prompt text")
    ap.add_argument("--prompt-file", help="Prompt text file")
    ap.add_argument("--refs", nargs="*", default=[])
    ap.add_argument("--size", default="4:3")
    ap.add_argument("--resolution", default="2K")
    args = ap.parse_args()

    keys = load_gemini_keys(Path(args.env_file))
    if args.check_key:
        st = load_key_state(len(keys))
        print(json.dumps({
            "env_file": str(args.env_file),
            "model": NB3_MODEL,
            "key_count": len(keys),
            "active_index": st.get("active_index", 0),
            "exhausted_indices": st.get("exhausted_indices", []),
        }))
        return

    if not args.out or (not args.prompt and not args.prompt_file):
        ap.error("--out and (--prompt or --prompt-file) are required")

    prompt = args.prompt or Path(args.prompt_file).read_text(encoding="utf-8").strip()
    ok, msg = generate_image_nb3(
        prompt=prompt,
        refs=[Path(r) for r in args.refs],
        aspect=args.size,
        resolution=args.resolution,
        out_path=Path(args.out),
        env_file=Path(args.env_file),
    )
    print(json.dumps({"status": "ok" if ok else "fail", "detail": msg}))


if __name__ == "__main__":
    main()
