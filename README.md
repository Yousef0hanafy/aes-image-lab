# AES Image Lab

Course project for **SCE 422e — AES Encryption and Decryption**.
A web application that encrypts and decrypts images with **AES-256** in three modes — **ECB, CBC and CTR** — entirely in the browser. Nothing is uploaded to a server.

## What it does

- Encrypts the raw RGB pixels of an image with a fresh random 256-bit key.
- Shows the ciphertext as a picture, so the difference between modes is visible (ECB leaks the outline, CBC and CTR do not).
- Shows and lets you set the IV (CBC) or initial counter (CTR).
- Never stores the raw key: it is encrypted with your passphrase (PBKDF2 + AES-256-GCM).
- Produces one portable `.aes` file, authenticated with HMAC-SHA256.
- The `.aes` file can be decrypted **outside this app** with the included Python script.

## Run it

Requires Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # crypto unit tests + app → Python interoperability tests
npm run build    # production build in dist/
```

The interoperability tests need Python with `pip install cryptography pillow`; they are skipped when Python is not available.

## Project structure

```text
src/
  main.tsx                   React entry point
  App.tsx                    User interface
  crypto/                    The crypto engine: plain TypeScript, no React
    image-package.ts         encryptImage() / decryptImage(): the full flow
    aes-modes.ts             AES-256 in ECB / CBC / CTR (CryptoJS)
    ctr-mode.ts              Standard 128-bit counter for CTR
    key-envelope.ts          Passphrase → PBKDF2 → AES-GCM wrapping of the key
    package-format.ts        The .aes file: fields, validation, HMAC input
    package-auth.ts          HKDF + HMAC-SHA256 (encrypt-then-MAC)
    bytes.ts                 Base64, hex, random bytes, SHA-256
    client.ts                What the UI calls; forwards work to the worker
    crypto.worker.ts         Runs the engine off the main thread
    *.spec.ts                Tests
public/
  samples/                   The two images from the assignment
  interop/decrypt_aes_image.py   Independent Python receiver
docs/                        File format, test results, report material
```

**Where to start reading:** `src/crypto/image-package.ts` shows the whole encryption and decryption flow in about 100 lines; each step lives in its own small file.

## How one image is encrypted

1. The image is drawn to a canvas and read as RGB bytes (3 per pixel).
2. A random 32-byte AES key is generated with `crypto.getRandomValues`.
3. The pixels are encrypted with AES-256 in the selected mode.
4. The key is wrapped with the passphrase: PBKDF2-HMAC-SHA256 (600,000 iterations) → AES-256-GCM.
5. An HMAC-SHA256 tag is computed over the header and ciphertext.
6. Everything except the passphrase is written to the `.aes` file.

| Mode | IV / counter | Padding | Note |
|---|---|---|---|
| ECB | none | PKCS#7 | Identical blocks stay identical — reveals the image outline. Course requirement only. |
| CBC | random 16-byte IV | PKCS#7 | Each block is chained to the previous one. |
| CTR | random 16-byte initial counter | none | Stream mode. The counter is a 128-bit big-endian number. |

## Libraries

- **CryptoJS 4.2.0** — the AES block cipher and the ECB / CBC / CTR modes.
- **Web Crypto API** (built into the browser) — random numbers, SHA-256, PBKDF2, AES-GCM key wrapping, HKDF, HMAC.
- **React 19 + Vite + TypeScript + Tailwind CSS** — the user interface.
- **Python `cryptography` + Pillow** — the independent receiver.

## Decrypt with Python

```bash
python -m pip install cryptography pillow
python public/interop/decrypt_aes_image.py image-cbc.aes --output recovered.png
```

The exact file format is documented in [`docs/INTEROPERABILITY.md`](docs/INTEROPERABILITY.md).

## Limits

- The app re-encodes the recovered picture as PNG from its pixels; it does not keep the original file's compression or EXIF data.
- Images up to 12 megapixels.
- ECB, CBC and CTR do not authenticate data by themselves; the HMAC is what detects tampering.

## References

- NIST FIPS 197 — Advanced Encryption Standard: https://csrc.nist.gov/pubs/fips/197/final
- NIST SP 800-38A — Block Cipher Modes of Operation: https://csrc.nist.gov/pubs/sp/800/38/a/final
- CryptoJS documentation: https://cryptojs.gitbook.io/docs/
- MDN Web Crypto API: https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API
