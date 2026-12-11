"""The HTTP interface over the check flow (feature 035): a second entry point beside app.py, served by FastAPI, that
wraps the Streamlit-free functions the pages also call and holds no routing, gate, floor, lock or code check of its own.
`python -m api` serves it on 127.0.0.1:8000."""
