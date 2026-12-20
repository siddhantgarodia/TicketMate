from config import DEFAULT_LLM_MODEL, resolve_model


def test_retired_or_empty_model_falls_back_to_default():
    assert resolve_model("llama-3.3-70b-versatile") == DEFAULT_LLM_MODEL
    assert resolve_model("  ") == DEFAULT_LLM_MODEL
    assert resolve_model(None) == DEFAULT_LLM_MODEL


def test_other_models_are_kept():
    assert resolve_model(" qwen/qwen3.8-27b ") == "qwen/qwen3.8-27b"
