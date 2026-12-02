"""Generate VAPID keys and save the public settings to Backend/.env.

Run from the Backend directory with:
    python scripts/generate_vapid_keys.py

The private key is written only to Backend/vapid_private.pem and is ignored by Git.
"""

from __future__ import annotations

import base64
import shutil
from pathlib import Path

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec

backend_root = Path(__file__).resolve().parents[1]
private_path = backend_root / "vapid_private.pem"
env_path = backend_root / ".env"
env_example_path = backend_root / ".env.example"

if private_path.exists():
    raise SystemExit(
        "vapid_private.pem already exists. Keep the current VAPID pair; "
        "back it up before generating a replacement."
    )

if not env_path.exists():
    if env_example_path.exists():
        shutil.copyfile(env_example_path, env_path)
    else:
        env_path.write_text("", encoding="utf-8")

private_key = ec.generate_private_key(ec.SECP256R1())
pem = private_key.private_bytes(
    encoding=serialization.Encoding.PEM,
    format=serialization.PrivateFormat.PKCS8,
    encryption_algorithm=serialization.NoEncryption(),
)
private_path.write_bytes(pem)
try:
    private_path.chmod(0o600)
except OSError:
    # Windows ACLs are managed separately; the file is also excluded by .gitignore.
    pass

public_numbers = private_key.public_key().public_numbers()
public_bytes = b"\x04" + public_numbers.x.to_bytes(32, "big") + public_numbers.y.to_bytes(32, "big")
public_key = base64.urlsafe_b64encode(public_bytes).rstrip(b"=").decode("ascii")

settings = {
    "VAPID_PUBLIC_KEY": public_key,
    "VAPID_PRIVATE_KEY_PATH": "vapid_private.pem",
    "VAPID_SUBJECT": "mailto:admin@smartq.local",
}
lines = env_path.read_text(encoding="utf-8").splitlines()
for setting_name, setting_value in settings.items():
    replacement = f"{setting_name}={setting_value}"
    matching_index = next(
        (index for index, line in enumerate(lines) if line.split("=", 1)[0].strip() == setting_name),
        None,
    )
    if matching_index is None:
        lines.append(replacement)
    else:
        lines[matching_index] = replacement

env_path.write_text("\n".join(lines).rstrip() + "\n", encoding="utf-8")

print("\n[SMART-Q][PUSH] VAPID key pair generated successfully.")
print(f"[SMART-Q][PUSH] Private key saved: {private_path}")
print(f"[SMART-Q][PUSH] Public settings saved automatically: {env_path}")
print("[SMART-Q][PUSH] Restart the backend to enable citizen background notifications.")
print("[SMART-Q][SECURITY] Never share or commit vapid_private.pem or Backend/.env.\n")
