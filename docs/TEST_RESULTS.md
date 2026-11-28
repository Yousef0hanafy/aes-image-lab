# Test results

Run with `npm test`. Last run: 29 November 2026 — **53 of 53 passed**.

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

## 4. Demonstration tools (`demos.spec.ts`)

| Check | Result |
|---|---|
| Tamper test: HMAC rejects one flipped bit (ECB, CBC, CTR) | PASS |
| Damage without HMAC: ECB ≤ 16 bytes, CBC ≤ 17 bytes, CTR exactly 1 byte | PASS |
| Flat picture: low entropy, many repeated blocks | PASS |
| ECB keeps repeated blocks; CBC and CTR have none and entropy > 7.9 | PASS |
| Step-by-step trace equals the real engine output (ECB, CBC, CTR) | PASS |
| Generated `openssl` command recovers the exact pixels (ECB, CBC, CTR) | PASS |

## 5. Encrypted PNG (`cipher-image.spec.ts`, `interop.spec.ts`)

| Check | Result |
|---|---|
| PNG writer/reader round-trips random pixels and text exactly | PASS |
| Encrypted PNG decrypts to the exact pixels (ECB, CBC, CTR) | PASS |
| The PNG's pixels equal the ciphertext bytes | PASS |
| One changed pixel is rejected by the HMAC | PASS |
| An ordinary PNG is refused with a clear message | PASS |
| Python decrypts the encrypted PNG (ECB, CBC, CTR) | PASS |

## 6. Browser check

The production build was driven in headless Chrome. For each of ECB, CBC and CTR with the Tux sample: encrypt, download the encrypted PNG and the `.aes` file, decrypt both with the Python script, upload the PNG and decrypt it in the page, run the tamper test (16, 17 and 1 damaged bytes) and build the OpenSSL command. A wrong passphrase and an ordinary PNG were rejected. The Compare screen reported 57.4% repeated blocks for the original and for ECB, and 0% for CBC and CTR. The encrypted Tux PNG is about 239 KB in ECB (its repeated blocks compress) and 514 KB in CBC and CTR.

## 7. Browser tests (`e2e/`, `npm run test:e2e`)

15 Playwright tests, all passing: no horizontal overflow on any screen at 320, 360, 412, 768 and 1280 px; the phone tab bar; encrypt → download encrypted PNG → upload → decrypt for ECB, CBC and CTR; passphrase carried over by "Decrypt it now"; work kept when switching tabs; wrong passphrase refused; tamper test result; an ordinary picture refused; Compare statistics.
