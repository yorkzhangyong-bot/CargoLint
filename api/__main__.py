"""`python -m api`: the API on 127.0.0.1:8000, with no setting (feature 035, FR-036). The knowledge base loads at
start-up through the same function the Streamlit app loads it with; OPENROUTER_API_KEY must be set."""
from __future__ import annotations


def main() -> None:
    import uvicorn

    uvicorn.run("api.app:create_app", factory=True, host="127.0.0.1", port=8000)


if __name__ == "__main__":
    main()
