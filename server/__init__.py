"""Web backend for the local Paw Society stadium.

The race rules, physics, and network live in the modules next to this package.
Nothing in here reimplements them.
"""

from __future__ import annotations

import sys
from pathlib import Path

_ROOT = Path(__file__).resolve().parents[1]
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))
