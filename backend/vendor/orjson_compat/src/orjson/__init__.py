"""Local compatibility package backed by meteorjson instead of vulnerable orjson."""

from meteorjson import *  # noqa: F403
from meteorjson import __version__ as _meteorjson_version

__version__ = _meteorjson_version
