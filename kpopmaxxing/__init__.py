"""The questionnaire server. It serves the pages, keeps the questionnaires and proxies Spotify search, so the client secret stays off the page.

Run python3 -m kpopmaxxing. It reads SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET from the environment or from .env.

Lookups
  GET /api/search?type=album|track|artist&q=...  returns [{name, artist, img}] and caches it in DATA_DIR/cache.db for a week.
  GET /api/img?u=https://i.scdn.co/image/<id>    returns a cover kept in DATA_DIR/covers. Serving it from our origin keeps the canvas exportable.
                 u=idol:<slug>, u=group:<slug>    returns one of our idol or group photos from assets/idol_photos/.
  GET /api/idols?q=...                           returns [{name, group, photo}] from kpop.db, which scripts/build_db.py builds.
  GET /api/agencies                              returns [{name, groups}], our agencies with their active groups.
  GET /api/mvs                                   returns [{yt, artist, name, alt}], gemfactory MVs with hand-checked Spotify titles.

Questionnaires have no accounts. The random form id in /a/<id> is the key, and anyone with the link can edit.
  GET  /api/config                             returns {deadline, timezone, closed, published}.
  POST /api/client-error                       takes {page, msg} from report.js and writes it to the server log.
  POST /api/forms                              creates a questionnaire and returns {id}.
  GET  /api/forms                              returns all non-excluded questionnaires with an author once results are published.
  GET  /api/forms/<id>                         returns {state, images: {slot: pub}}. A new picture gets a new pub.
  PUT  /api/forms/<id>                         takes {theme, texts, slots}, the answers and picture positions.
  DELETE /api/forms/<id>                       deletes the questionnaire with its pictures. They move to deleted_forms and deleted_images.
  PUT|GET|DELETE /api/forms/<id>/img/<slot>    stores, returns or deletes one picture. PUT takes the bytes, or {src} for a cover or photo.
                                               GET with ?v=<pub> is cached for good.
  GET  /api/wrapped, /api/wrapped/img/<pub>    return the community results once published: every answer with its voters.

The admin API exists only when ADMIN_TOKEN is set. The token in the url works as the password.
  GET  /api/admin/<token>/forms                returns every questionnaire with its answers. A deleted one comes with deleted: <time>.
  POST /api/admin/<token>/forms/<id>           takes {excluded: bool} and keeps a duplicate or junk form out of wrapped.
  POST /api/admin/<token>/forms/<id>/restore   brings back a deleted questionnaire with its pictures.
  GET  /api/admin/<token>/wrapped, .../img/<pub>   return the wrapped preview at any time.
  Form writes with the X-Admin: <token> header work after the deadline too, for the admin's editor at /admin/<token>/a/<id>.
  POST /api/admin/<token>/publish              takes {published: bool} and opens or hides the results. Only after the deadline.

The server refuses writes after the deadline. Static files come from web/.
The pages are / (home), /a/<id> (editor), /forms (public questionnaires after the deadline), /wrapped (stories) and /wrapped/details (full tables).
The admin pages are /admin/<token>, /admin/<token>/wrapped and /admin/<token>/wrapped/details.
Environment variables and their defaults are HOST (127.0.0.1), PORT (8766), DATA_DIR (./data),
TIMEZONE (Europe/Moscow), DEADLINE (ISO time, 2026-11-30T00:00) and ADMIN_TOKEN (unset, no admin).
"""
