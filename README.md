# kpopmaxxing

A yearly K-pop questionnaire. Everyone fills in a poster of their picks of the year at `/a/<id>` until the deadline.
Then the admin publishes the community results as stories at `/wrapped`, with full tables at `/wrapped/details`.

The backend is a small Starlette app over SQLite. It serves the pages from `web/`, proxies Spotify search
and keeps the questionnaires. The full API is in the docstring of `kpopmaxxing/__init__.py`.

## Layout

```
kpopmaxxing/        the backend
  settings.py       paths, environment, the deadline and the admin token
  catalog.py        reference data from kpop.db: groups, idols, agencies, photos, logos
  media.py          Spotify search with its cache, covers and photos
  forms.py          questionnaires: schema, change log, input cleaning
  wrapped.py        the community results
  app.py            HTTP handlers and routes
web/                pages and their scripts
assets/             all content data: the JSON that builds kpop.db, categories.json, agency logos,
                    and on disk only, idol photos, MV covers and the player tracks
scripts/            kpop.db build and the scrapers that refresh its data and the photos
tests/              unittest suite
compose.yaml        local run
compose.prod.yaml   production on the published image, behind Traefik
```

## Run

Copy `.env.example` to `.env` and fill it in. Spotify keys are required for the search suggestions.

To run it in Docker, use `docker compose up --build` and open http://localhost:8080.

Without Docker, with [uv](https://docs.astral.sh/uv/):

```
uv sync
uv run python scripts/build_db.py
uv run python -m kpopmaxxing         # http://127.0.0.1:8766
```

## Check

```
uv run ruff check .
uv run python -m unittest discover tests
```

The tests need `kpop.db`. GitHub Actions (`.github/workflows/ci.yml`) runs both on every push and pull request.

## Data that is not in git

- `assets/kpop.db` is built from the JSON next to it by `scripts/build_db.py`. The Docker image builds it too.
- `assets/idol_photos/` holds the idol photos. `scripts/scrape_kprofiles.py` downloads them from kprofiles.com.
- `assets/mv_covers/` holds the MV thumbnails, and `assets/audio/` holds the player tracks.
- `data/` holds the runtime data: `forms.db`, the search cache and the covers.

The app runs without photos, covers and tracks, and shows fewer pictures. The image does not contain them either.
Compose mounts the three folders from `assets/` into the container.

## Production

Every push to `main` that passes CI publishes the image `ghcr.io/rawizhere/kpopmaxxing` with the tags `latest` and the commit sha.

On the server, keep `compose.prod.yaml` as `compose.yaml` next to `.env`, `data/` and `assets/`. Add `DOMAIN=<host name>` to `.env`.
Back up `data/forms.db` first, then update with:

```
docker compose pull && docker compose up -d
```
