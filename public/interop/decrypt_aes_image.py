#!/usr/bin/env python3
"""Decrypt SCE422E-AES-IMAGE v2 packages created by AES Image Lab.

Install:  python -m pip install cryptography pillow
Run:      python decrypt_aes_image.py photo-ecb.png --output recovered.png
          (works with the encrypted .png and with the .aes package)
The passphrase is requested interactively unless --password is supplied.
"""

from __future__ import annotations

import argparse
import base64
import getpass
import hashlib
import hmac
import json
import sys
from pathlib import Path

from cryptography.hazmat.primitives import hashes, padding
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.exceptions import InvalidTag
from PIL import Image

FORMAT = "SCE422E-AES-IMAGE"
VERSION = 2
KEY_WRAP_AAD = b"SCE422E-KEY-WRAP-v1"
PBKDF2_ITERATIONS = 600_000
HKDF_SALT = b"SCE422E-AES-IMAGE-V2"
HKDF_INFO = b"HMAC-SHA256"


def b64d(value: str) -> bytes:
    return base64.b64decode(value, validate=True)


def b64e(value: bytes) -> str:
    return base64.b64encode(value).decode("ascii")


def make_mac_header(package: dict) -> bytes:
    image = package["image"]
    envelope = package["keyEnvelope"]
    name_b64 = b64e(image["name"].encode("utf-8"))
    mime_b64 = b64e(image["mimeType"].encode("utf-8"))
    fields = [
        FORMAT,
        str(VERSION),
        "AES-256",
        package["mode"],
        package["padding"],
        package["counterFormat"],
        package["ivB64"] if package["ivB64"] is not None else "-",
        str(image["width"]),
        str(image["height"]),
        name_b64,
        mime_b64,
        str(image["originalSize"]),
        image["sha256"],
        str(envelope["iterations"]),
        envelope["saltB64"],
        envelope["nonceB64"],
        envelope["wrappedKeyB64"],
    ]
    # This exact ASCII header + LF + raw ciphertext bytes is the HMAC input.
    return ("|".join(fields) + "\n").encode("ascii")


def unlock_data_key(envelope: dict, passphrase: str) -> bytes:
    if envelope.get("scheme") != "PBKDF2-HMAC-SHA256+A256GCM":
        raise ValueError("Unsupported key envelope scheme")
    if envelope.get("iterations") != PBKDF2_ITERATIONS or envelope.get("aad") != KEY_WRAP_AAD.decode("ascii"):
        raise ValueError("Unsupported key envelope parameters")
    salt = b64d(envelope["saltB64"])
    nonce = b64d(envelope["nonceB64"])
    wrapped_key = b64d(envelope["wrappedKeyB64"])
    if len(salt) != 16 or len(nonce) != 12:
        raise ValueError("Invalid key-wrapping salt or nonce length")
    wrapping_key = PBKDF2HMAC(
        algorithm=hashes.SHA256(), length=32, salt=salt, iterations=PBKDF2_ITERATIONS
    ).derive(passphrase.encode("utf-8"))
    try:
        data_key = AESGCM(wrapping_key).decrypt(nonce, wrapped_key, KEY_WRAP_AAD)
    except InvalidTag as exc:
        raise ValueError("Wrong passphrase or damaged encrypted key envelope") from exc
    if len(data_key) != 32:
        raise ValueError("Unwrapped AES key is not 256 bits")
    return data_key


def authenticate_package(package: dict, data_key: bytes, ciphertext: bytes) -> None:
    derived_mac_key = HKDF(
        algorithm=hashes.SHA256(), length=32, salt=HKDF_SALT, info=HKDF_INFO
    ).derive(data_key)
    actual = hmac.new(derived_mac_key, make_mac_header(package) + ciphertext, hashlib.sha256).digest()
    supplied = b64d(package["authentication"]["tagB64"])
    if not hmac.compare_digest(actual, supplied):
        raise ValueError("HMAC verification failed: package or metadata was changed")


def decrypt_payload(package: dict, data_key: bytes, ciphertext: bytes) -> bytes:
    mode_name = package["mode"]
    if mode_name == "ECB":
        decryptor = Cipher(algorithms.AES(data_key), modes.ECB()).decryptor()
        padded = decryptor.update(ciphertext) + decryptor.finalize()
        unpadder = padding.PKCS7(128).unpadder()
        return unpadder.update(padded) + unpadder.finalize()
    if mode_name == "CBC":
        iv = b64d(package["ivB64"])
        if len(iv) != 16:
            raise ValueError("CBC IV must be 16 bytes")
        decryptor = Cipher(algorithms.AES(data_key), modes.CBC(iv)).decryptor()
        padded = decryptor.update(ciphertext) + decryptor.finalize()
        unpadder = padding.PKCS7(128).unpadder()
        return unpadder.update(padded) + unpadder.finalize()
    if mode_name == "CTR":
        iv = b64d(package["ivB64"])
        if len(iv) != 16:
            raise ValueError("CTR initial counter must be 16 bytes")
        decryptor = Cipher(algorithms.AES(data_key), modes.CTR(iv)).decryptor()
        # CryptoJS increments the low 32 bits of the counter. This full 128-bit
        # big-endian counter implementation is equivalent until that word wraps.
        return decryptor.update(ciphertext) + decryptor.finalize()
    raise ValueError(f"Unsupported mode: {mode_name}")


PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
PNG_TEXT_KEY = "SCE422E-AES-IMAGE"


def load_package(path: Path) -> dict:
    """Read either a .aes JSON package or an encrypted PNG made by the lab.

    In the PNG form the ciphertext is stored as the picture's RGB pixels and
    the rest of the package travels in a PNG text chunk (Base64 of the JSON).
    """
    raw = path.read_bytes()
    if not raw.startswith(PNG_SIGNATURE):
        return json.loads(raw.decode("utf-8"))

    with Image.open(path) as picture:
        header_b64 = getattr(picture, "text", {}).get(PNG_TEXT_KEY)
        if header_b64 is None:
            raise ValueError("This PNG is not an encrypted image from AES Image Lab")
        pixel_bytes = picture.convert("RGB").tobytes()

    package = json.loads(b64d(header_b64).decode("utf-8"))
    ciphertext = pixel_bytes[: int(package.pop("ciphertextLength"))]
    package["ciphertextB64"] = base64.b64encode(ciphertext).decode("ascii")
    return package


def main() -> int:
    parser = argparse.ArgumentParser(description="Decrypt an SCE422E AES image package using Python.")
    parser.add_argument("package", type=Path, help=".aes package or encrypted .png")
    parser.add_argument("--output", type=Path, help="Output PNG path (default: <name>-recovered.png)")
    parser.add_argument("--password", help="Passphrase (less safe than the interactive prompt)")
    args = parser.parse_args()

    try:
        package = load_package(args.package)
        if package.get("format") != FORMAT or package.get("version") != VERSION:
            raise ValueError("Expected SCE422E-AES-IMAGE package version 2")
        if package.get("algorithm") != "AES-256" or package.get("counterFormat") != "128-bit big-endian":
            raise ValueError("Unsupported algorithm or counter format")
        if package.get("mode") not in ("ECB", "CBC", "CTR"):
            raise ValueError("Unsupported AES mode")
        expected_padding = "NONE" if package["mode"] == "CTR" else "PKCS7"
        if package.get("padding") != expected_padding:
            raise ValueError("Padding declaration does not match the selected mode")
        if package.get("image", {}).get("pixelFormat") != "RGB8" or package["image"].get("channels") != 3:
            raise ValueError("Only RGB8 pixel packages are supported")
        passphrase = args.password if args.password is not None else getpass.getpass("Package passphrase: ")
        if len(passphrase) < 12:
            raise ValueError("Passphrase must contain at least 12 characters")

        ciphertext = b64d(package["ciphertextB64"])
        data_key = unlock_data_key(package["keyEnvelope"], passphrase)
        authenticate_package(package, data_key, ciphertext)
        pixels = decrypt_payload(package, data_key, ciphertext)

        image_meta = package["image"]
        expected_size = int(image_meta["width"]) * int(image_meta["height"]) * 3
        if len(pixels) != expected_size or len(pixels) != int(image_meta["originalSize"]):
            raise ValueError("Recovered RGB byte length does not match image dimensions")
        digest = hashlib.sha256(pixels).hexdigest()
        if not hmac.compare_digest(digest, image_meta["sha256"]):
            raise ValueError("SHA-256 mismatch: recovered pixels do not match sender's pixels")

        output_path = args.output or args.package.with_name(Path(image_meta["name"]).stem + "-recovered.png")
        output_path.parent.mkdir(parents=True, exist_ok=True)
        image = Image.frombytes("RGB", (int(image_meta["width"]), int(image_meta["height"])), pixels)
        image.save(output_path, format="PNG")
        print("\nDECRYPTION SUCCESS")
        print(f"Mode:       AES-256-{package['mode']}")
        print("HMAC:       VERIFIED")
        print("SHA-256:    MATCHED")
        print(f"Dimensions: {image_meta['width']} x {image_meta['height']}")
        print(f"Output:     {output_path.resolve()}")
        return 0
    except Exception as exc:  # noqa: BLE001 - command-line tool reports actionable errors
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
