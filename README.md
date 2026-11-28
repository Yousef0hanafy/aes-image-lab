# SCE 422e — AES Image Lab

A browser-based Angular application for the SCE 422e AES Encryption and Decryption course project. It encrypts the **original bytes** of an image using AES-256 in ECB, CBC, or CTR mode, exports a portable `.aes` package, and verifies decryption with SHA-256.

## 1. Requirements

- Node.js 20.19+, 22.12+, or 24.x (Node 24 is suitable for the project).
- npm.
- A current browser with the Web Crypto API (`crypto.getRandomValues` and `crypto.subtle`).

## 2. Run locally

```bash
npm install
npm start
```

Open `http://localhost:4200` if it does not open automatically. Build a production bundle with:

```bash
npm run build
```

## 3. Quick demonstration

1. Open **Image Lab** and choose a JPG, PNG, WEBP, or other browser-supported image (up to 25 MB).
2. Select ECB, CBC, or CTR.
3. A 256-bit key is generated when the app starts. Use **Generate new** to create another key.
4. Save the key with **Save key file**. Keep it separate from the encrypted package.
5. Click **Encrypt image**. The page shows the original and a visualization derived from the ciphertext bytes.
6. Download the `.aes` package. It contains the selected mode, IV (when applicable), ciphertext, original filename/type/size, and original SHA-256 digest. It does **not** contain the key.
7. Click **Decrypt & verify** to test the package using the generated key, or use the Decrypt section later with the `.aes` file and saved key.
8. A successful result means that the SHA-256 digest and byte length of the recovered file match the original. Download the recovered image.
9. Repeat the procedure for all three modes and for both images supplied by the instructor. Capture screenshots for the report.

## 4. Implementation details

- **Angular 21 / TypeScript:** application shell, user interface, file selection, previews, downloads, and activity log.
- **CryptoJS 4.2.0:** AES block-cipher implementation. Its documented modes include ECB, CBC, and CTR.
- **Browser Web Crypto API:** secure random key/IV generation and SHA-256 integrity comparison.
- **File API / Blob / Canvas:** read image bytes, package ciphertext, download files, and render a separate ciphertext visualization.

### Key and IV

The application creates a 32-byte (256-bit) AES key with `crypto.getRandomValues`. It is displayed as Base64 to make it copyable. The key is never inserted into the `.aes` package. ECB uses no IV. CBC and CTR use a fresh random 16-byte IV for each encryption and store the IV in the package; the IV is not a secret.

### Padding used

| Mode | IV | Padding in this application |
|---|---|---|
| ECB | None | PKCS#7 |
| CBC | Random 128-bit IV | PKCS#7 |
| CTR | Random 128-bit initial counter block | None |

CTR is a stream-like mode and does not need block padding. Never reuse a CTR counter/nonce with the same key. ECB is included only because the course requires it; it exposes repeated-block patterns and must not be used to protect real images.

### What is the ciphertext image preview?

Ciphertext is a byte sequence, not an ordinary PNG/JPEG. The colorful **Ciphertext view** is a generated visualization: groups of ciphertext bytes are mapped to RGB pixels on a canvas. Use **Save PNG** to include this separate visualization in the report. It is shown only to make encrypted data visible in a report or demonstration. It is not the encrypted file and must not be used as input for decryption. The actual ciphertext is inside the `.aes` package.

### Verification limitation

The package stores the original SHA-256 digest to demonstrate exact recovery. This is a course-project verification mechanism, not authenticated encryption: an attacker who can replace both payload and metadata could replace the digest too. ECB, CBC, and CTR do not authenticate ciphertext. For real applications, use an authenticated mode such as AES-GCM (or a carefully designed encrypt-then-MAC construction).

## 5. Project structure

```text
src/
  app/
    app.component.ts              # UI state, events, previews, downloads
    app.component.html            # Main application screens
    app.component.scss            # Component styling
    core/
      aes-crypto.service.ts       # AES modes, key generation, package, SHA-256
  index.html
  main.ts
  styles.scss
```

## 6. Files for submission

- `docs/REPORT_TEMPLATE.md` — English report draft with methodology, tables, screenshot checklist, and group roles.
- `docs/DEMO_SCRIPT.md` — suggested presentation sequence and viva preparation.

Replace all placeholders with your real group details and screenshots. Do not claim that tests were run until your group has run them with the instructor's two images.

## 7. References

- NIST, FIPS 197 — Advanced Encryption Standard (AES): https://csrc.nist.gov/pubs/fips/197/final
- NIST, SP 800-38A — Recommendation for Block Cipher Modes of Operation: https://csrc.nist.gov/pubs/sp/800/38/a/final
- CryptoJS documentation — Block modes and padding: https://cryptojs.gitbook.io/docs/
- Angular documentation: https://angular.dev/
- MDN, `Crypto.getRandomValues`: https://developer.mozilla.org/en-US/docs/Web/API/Crypto/getRandomValues
- MDN, `SubtleCrypto.digest`: https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/digest
