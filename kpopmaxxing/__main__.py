"""Run the server: python3 -m kpopmaxxing. HOST and PORT come from the environment."""
import os

import uvicorn

from .app import app

uvicorn.run(app, host=os.environ.get('HOST', '127.0.0.1'), port=int(os.environ.get('PORT', 8766)),
            timeout_keep_alive=60, proxy_headers=True, forwarded_allow_ips='*')
