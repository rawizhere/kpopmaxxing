FROM python:3.13-slim
COPY --from=ghcr.io/astral-sh/uv:0.11.6 /uv /bin/uv
WORKDIR /app
ENV UV_PROJECT_ENVIRONMENT=/usr/local UV_COMPILE_BYTECODE=1 UV_NO_CACHE=1
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev
COPY kpopmaxxing/ ./kpopmaxxing/
COPY web/ ./web/
# The build turns the JSON in assets/ into assets/kpop.db, so no binary lives in git.
COPY scripts/build_db.py ./scripts/
COPY assets/ ./assets/
RUN python3 scripts/build_db.py && rm -rf scripts
# A named volume takes this dir's owner on first mount, so the non-root user can write the cache.
RUN mkdir /data && chown nobody /data
USER nobody
ENV HOST=0.0.0.0 PORT=8080 DATA_DIR=/data PYTHONUNBUFFERED=1
EXPOSE 8080
CMD ["python3", "-m", "kpopmaxxing"]
