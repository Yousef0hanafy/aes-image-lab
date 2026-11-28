# AES Image Lab

Course project for **SCE 422e — AES Encryption and Decryption**.
A web application that encrypts and decrypts images with **AES-256** in three modes — **ECB, CBC and CTR** — entirely in the browser. Nothing is uploaded to a server.

## What it does

- **Compare** — the same picture under ECB, CBC and CTR side by side, with entropy, repeated-block count and a histogram for each. ECB visibly leaks the outline.
- **Encrypt** — pick a mode, see and edit the IV (CBC) or initial counter (CTR), set a passphrase, and download the **encrypted image**: a PNG whose pixels are the ciphertext. The same data is also available as a `.aes` text file.
- **Decrypt** — select the encrypted image (or the `.aes` file) and enter the passphrase. The file is verified (HMAC-SHA256) before it is decrypted and the result is checked against the original SHA-256.
- **Tamper test** — flips one ciphertext bit to show that the HMAC rejects it, with a magnified view of the pixels each mode would have returned wrong.
- **Decrypt without this app** — an independent Python script, or a generated `openssl` command.
- **How it works** — a step-by-step view of each mode using the real first blocks of the chosen picture.

The raw AES key is never stored: it is encrypted with the passphrase (PBKDF2 + AES-256-GCM).

## Run it

Requires Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # crypto unit tests + app → Python interoperability tests
npm run test:e2e # browser tests: layout at phone widths and the main flows
                 # (first run: npx playwright install chromium)
npm run build    # production build in dist/
npm run listing  # regenerate docs/PROGRAM_LISTING.md from the source
```

The interoperability tests need Python with `pip install cryptography pillow`; they are skipped when Python is not available.

## Project structure

```text
src/
  main.tsx, App.tsx          Entry point and page layout (header, tabs)
  screens/                   One file per tab
    CompareScreen.tsx
    EncryptScreen.tsx
    DecryptScreen.tsx        Also holds the tamper test and the Python / OpenSSL section
    LearnScreen.tsx
  components/                Reusable pieces (image picker, pixel canvas, histogram, ...)
  state/LabContext.tsx       Shared state: current image, last package, current tab
  lib/                       Image ↔ RGB bytes, downloads, per-mode names and colours
  crypto/                    The crypto engine: plain TypeScript, no React
    image-package.ts         encryptImage() / decryptImage(): the full flow
    aes-modes.ts             AES-256 in ECB / CBC / CTR (CryptoJS)
    ctr-mode.ts              Standard 128-bit counter for CTR
    key-envelope.ts          Passphrase → PBKDF2 → AES-GCM wrapping of the key
    package-format.ts        The .aes file: fields, validation, HMAC input
    package-auth.ts          HKDF + HMAC-SHA256 (encrypt-then-MAC)
    png.ts                   Small PNG reader/writer (exact bytes, no canvas)
    cipher-image.ts          The encrypted image as a PNG: pixels = ciphertext
    demos.ts                 Mode previews, tamper experiment, OpenSSL export
    stats.ts                 Entropy, histogram, repeated blocks
    trace.ts                 Step-by-step values for "How it works"
    bytes.ts                 Base64, hex, random bytes, SHA-256
    worker-api.ts            The functions that run in the Web Worker
    crypto.worker.ts         The worker itself
    client.ts                `cryptoWorker.x()` — how the page calls the worker
    *.spec.ts                Tests
public/
  samples/                   The two images from the assignment
  interop/decrypt_aes_image.py   Independent Python receiver
docs/                        Report, demo script, file format, test results, program listing
```

**Where to start reading:** `src/crypto/image-package.ts` shows the whole encryption and decryption flow in about 100 lines; each step lives in its own small file.

## How one image is encrypted

1. The image is drawn to a canvas and read as RGB bytes (3 per pixel).
2. A random 32-byte AES key is generated with `crypto.getRandomValues`.
3. The pixels are encrypted with AES-256 in the selected mode.
4. The key is wrapped with the passphrase: PBKDF2-HMAC-SHA256 (600,000 iterations) → AES-256-GCM.
5. An HMAC-SHA256 tag is computed over the header and ciphertext.
6. Everything except the passphrase is written to the output file. In the PNG form the ciphertext becomes the pixels and the other fields go in a PNG text chunk; the `.aes` form is one JSON file.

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
python public/interop/decrypt_aes_image.py image-cbc.encrypted.png --output recovered.png
```

The exact file format is documented in [`docs/INTEROPERABILITY.md`](docs/INTEROPERABILITY.md).

## Limits

- The app re-encodes the recovered picture as PNG from its pixels; it does not keep the original file's compression or EXIF data.
- Images up to 12 megapixels.
- The encrypted PNG must be sent as a file. Apps that recompress pictures (chat-app photos, screenshots) change the pixels, and the integrity check then rejects it.
- ECB, CBC and CTR do not authenticate data by themselves; the HMAC is what detects tampering.

## References

- NIST FIPS 197 — Advanced Encryption Standard: https://csrc.nist.gov/pubs/fips/197/final
- NIST SP 800-38A — Block Cipher Modes of Operation: https://csrc.nist.gov/pubs/sp/800/38/a/final
- CryptoJS documentation: https://cryptojs.gitbook.io/docs/
- MDN Web Crypto API: https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API
