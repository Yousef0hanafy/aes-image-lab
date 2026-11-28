# SCE422E-AES-IMAGE v2 — Interoperability Specification

This document is the format contract for independent applications. A receiver does **not** need Angular, CryptoJS, or this web application. They need any implementation of AES-256 ECB/CBC/CTR, PBKDF2-HMAC-SHA256, AES-256-GCM, HKDF-SHA256, HMAC-SHA256, and Base64.

## 1. What the sender encrypts

The image is decoded into a canvas and flattened onto a white background (so transparent pixels have a consistent appearance). The payload is row-major **RGB8** bytes: `R, G, B, R, G, B, ...`. Alpha is not included. The package stores the width and height; the plaintext byte length must equal `width * height * 3`. The recovered result is visually identical RGB pixel content saved as PNG. It is not a byte-for-byte reconstruction of the original compressed JPG/PNG file container or its EXIF metadata.

## 2. Package JSON fields

| Field | Meaning |
|---|---|
| `format` | `SCE422E-AES-IMAGE` |
| `version` | `2` |
| `algorithm` | `AES-256` (32-byte random data key) |
| `mode` | `ECB`, `CBC`, or `CTR` |
| `padding` | `PKCS7` for ECB/CBC; `NONE` for CTR |
| `counterFormat` | `128-bit big-endian` |
| `image.name`, `image.mimeType` | Original filename and media type, UTF-8 strings |
| `image.width`, `image.height` | Pixel dimensions |
| `image.channels`, `image.pixelFormat` | `3`, `RGB8` |
| `image.originalSize` | `width * height * 3` |
| `image.sha256` | Lowercase hex SHA-256 of raw RGB plaintext bytes |
| `ivB64` | `null` for ECB; Base64 16-byte IV/initial counter for CBC/CTR |
| `ciphertextB64` | Base64 AES ciphertext bytes |
| `keyEnvelope` | Passphrase-protected data key (see below) |
| `authentication` | HMAC-SHA256 authentication tag (see below) |

## 3. AES modes

- **Key:** A cryptographically random 32-byte AES-256 key is created per image encryption.
- **ECB:** AES-256-ECB with PKCS#7 padding. No IV. This mode leaks repeated 128-bit blocks and is included for the assignment demonstration only.
- **CBC:** AES-256-CBC with PKCS#7 padding and a fresh random 16-byte IV for each encryption.
- **CTR:** AES-256-CTR with no padding and a fresh random 16-byte initial counter block. The whole block is one 128-bit big-endian counter, incremented by one per block with carry across all 16 bytes (NIST SP 800-38A; the behaviour of OpenSSL, Python `cryptography`, Java and Web Crypto with `length: 128`). The stock CryptoJS CTR mode only increments the low 32 bits, so the application uses its own counter mode (`src/crypto/ctr-mode.ts`) to stay standard. **Never reuse a CTR IV/counter with the same AES key.**

## 4. Protecting the AES key

The 32-byte random image key is never written in plaintext to the package. The sender chooses a passphrase of at least 12 characters. The wrapping key is derived as:

1. `salt`: 16 cryptographically random bytes.
2. `KEK = PBKDF2-HMAC-SHA256(passphrase_utf8, salt, 600000 iterations, 32 bytes)`.
3. `nonce`: 12 cryptographically random bytes.
4. `wrappedKeyB64 = Base64(AES-256-GCM-Encrypt(KEK, nonce, data_key, AAD))` where `AAD` is the UTF-8 byte string `SCE422E-KEY-WRAP-v1`. The AES-GCM result is the 32-byte encrypted data key followed by the 16-byte GCM tag.

`keyEnvelope` contains `scheme = PBKDF2-HMAC-SHA256+A256GCM`, `iterations = 600000`, `saltB64`, `nonceB64`, `aad = SCE422E-KEY-WRAP-v1`, and `wrappedKeyB64`. The passphrase itself is not included in the file.

## 5. Encrypt-then-MAC authentication

The package authenticates the ciphertext **and critical metadata** before decryption.

Derive a 32-byte HMAC key from the 32-byte AES data key:

`Kmac = HKDF-SHA256(IKM=data_key, salt=UTF8("SCE422E-AES-IMAGE-V2"), info=UTF8("HMAC-SHA256"), length=32)`.

Construct the ASCII header below. `nameB64` and `mimeB64` are standard Base64 encodings of the UTF-8 filename and MIME type. All other fields are ASCII decimal or literal values. The separator is a literal pipe (`|`) and the header ends with one LF (`0x0A`):

```text
SCE422E-AES-IMAGE|2|AES-256|<mode>|<padding>|<counterFormat>|<ivB64-or-dash>|<width>|<height>|<nameB64>|<mimeB64>|<originalSize>|<sha256>|<iterations>|<saltB64>|<nonceB64>|<wrappedKeyB64>\n
```

The exact HMAC input is `header_bytes || raw_ciphertext_bytes` (not Base64 ciphertext text). The tag is `HMAC-SHA256(Kmac, input)` and is saved as Base64 in `authentication.tagB64`. A receiver must verify this tag before processing the AES ciphertext. It should also verify the SHA-256 digest and expected RGB byte length after decryption.

## 6. Independent Python receiver

```bash
python -m pip install cryptography pillow
python public/interop/decrypt_aes_image.py sender-file.aes --output recovered.png
# The program prompts for the passphrase.
```

A Python reference receiver is included at `public/interop/decrypt_aes_image.py`. It performs PBKDF2/AES-GCM key unwrapping, HMAC verification, AES mode decryption, SHA-256 verification, and PNG reconstruction. It does not import Angular or CryptoJS.

## 7. Safe sharing

Send the `.aes` package and passphrase through different channels. A stronger passphrase gives the password-based key wrapping greater resistance to offline guessing. Losing the passphrase means the image key cannot be recovered. The package cannot be decrypted by merely opening it as an image because it is an authenticated ciphertext container, not a PNG/JPEG file.

## Encrypted image (PNG container)

The same package can be carried by a PNG, so that the encrypted image is itself the file to decrypt.

- 8-bit RGB, non-interlaced. Width equals the original image width; height is `ceil(ciphertextLength / (width × 3))`.
- The pixel bytes, read row by row, are the ciphertext. Bytes after `ciphertextLength` in the last row are zero and are ignored.
- A `tEXt` chunk with keyword `SCE422E-AES-IMAGE` holds Base64 of the UTF-8 JSON package **without** `ciphertextB64` and **with** an integer `ciphertextLength`.
- A receiver rebuilds the package (`ciphertextB64` = Base64 of the first `ciphertextLength` pixel bytes) and then proceeds exactly as for a `.aes` file. The HMAC covers the ciphertext, so any changed pixel is rejected.

ECB and CBC add 1–16 padding bytes, so their PNG is one row taller than the original; CTR has exactly the original size. The file must be transferred losslessly.
