# Test results

Run with `npm test`. Last run: 28 November 2026 — **31 of 31 passed**.

## 1. AES modes against OpenSSL (`aes-modes.spec.ts`, `ctr-mode.spec.ts`)

The application's ECB, CBC and CTR output is compared byte-for-byte with Node.js `node:crypto` (OpenSSL) for inputs of 1, 15, 16, 17, 64 and 1000 bytes, plus the NIST SP 800-38A CTR-AES256 known-answer vector.

CTR is additionally checked where the counter overflows its low 32 bits, its low 64 bits and all 128 bits.

## 2. Package round trip and tamper detection (`image-package.spec.ts`)

| Check | Result |
|---|---|
| Encrypt → decrypt recovers exact pixels (ECB, CBC, CTR) | PASS |
| Caller-supplied IV is used | PASS |
| New key and IV for every encryption | PASS |
| Only the wrapped key is stored | PASS |
| Wrong passphrase rejected | PASS |
| One flipped ciphertext bit rejected (HMAC) | PASS |
| Changed IV rejected (HMAC) | PASS |
| Changed image dimensions rejected (HMAC) | PASS |
| Non-package file rejected | PASS |

## 3. Application → Python (`interop.spec.ts`)

Packages produced by the application's own code are decrypted by `interop/decrypt_aes_image.py` (Python `cryptography`), which shares no code with the application.

| Mode | Python recovers exact pixels |
|---|---|
| ECB | PASS |
| CBC | PASS |
| CTR | PASS |
| CTR with counter overflow | PASS |
| Wrong passphrase | Rejected by Python |

## 4. Browser check

The production build was run in headless Chrome: the Tux sample was encrypted, downloaded, decrypted in the page, and the downloaded `.aes` file was decrypted by the Python script, for all three modes.
