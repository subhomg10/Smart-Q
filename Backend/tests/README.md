# SMART-Q backend tests

Run from the `Backend` directory:

```bash
python -m pytest -q
```

The test module points the application at a temporary SQLite file and sets
throwaway test operator credentials before importing the FastAPI app. It does
not modify the presenter's local database or `.env` file.
