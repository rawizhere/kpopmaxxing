# Agents

- Layout and run commands are in `README.md`. The HTTP API is in the docstring of `kpopmaxxing/__init__.py`.
- `PAGES` in `kpopmaxxing/app.py` maps every page url to its file in `web/`.
- A page opened from the address bar gets `web/shell.html`. The shell keeps the music player and loads the real page in an iframe.
- Pages reference scripts as `src="/x.js"`. The server adds `?v=<content hash>` to each one, so never write a version by hand.
- `web/categories.js` does not exist. The server builds it from `assets/categories.json`.
- Check with `uv run ruff check .` and `uv run python -m unittest discover tests`. The tests need `assets/kpop.db`, built by `uv run python scripts/build_db.py`.
- Code reads `settings.closed()` and `settings.published()` through the module, so tests can patch them.
