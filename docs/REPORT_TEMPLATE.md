# SCE 422e Course Project (2025/2026)
## AES Encryption and Decryption of Images — AES Image Lab 2.0

**Deadline:** 28 November 2026  
**Group number:** [Enter]  
**Instructor:** [Enter]

### Group members and roles

| No. | Student name | Student ID | Contribution |
|---:|---|---|---|
| 1 | [Name] | [ID] | AES theory, ECB mode, and image-pattern leakage explanation |
| 2 | [Name] | [ID] | CBC mode, IV handling, and PKCS#7 padding |
| 3 | [Name] | [ID] | CTR mode, counter behavior, and independent Python receiver |
| 4 | [Name] | [ID] | Angular GUI, animated AES circuit, and image pixel conversion |
| 5 | [Name] | [ID] | Test execution, HMAC/SHA-256 verification, screenshots, and report integration |

---

## Abstract

This project implements image encryption and decryption using AES-256 in ECB, CBC, and CTR modes. The application is developed with Angular and TypeScript. To demonstrate the well-known ECB image-pattern leakage, input images are decoded to raw RGB pixel data before encryption rather than encrypting compressed PNG/JPEG file bytes. The secret AES data key is generated randomly for each image and encrypted with a passphrase-derived AES-256-GCM key. The exported `.aes` JSON package contains the encrypted RGB payload, mode parameters, image metadata, encrypted-key envelope, and HMAC-SHA256 authentication tag. Decryption is supported both by the Angular application and by an independent Python command-line receiver. HMAC authentication is checked before AES decryption, while SHA-256 confirms that the recovered RGB pixels match the sender's original pixel stream.

## 1. Introduction and objectives

The project aims to implement symmetric AES image encryption with three modes: ECB, CBC, and CTR. The required images in the instructor's assignment are the Tux penguin and Alice illustrations. The application lets the user choose either image, select a mode, generate mode parameters, protect the AES key, export a ciphertext package, and recover the pixels.

Objectives:
1. Explain AES and the ECB, CBC, and CTR modes.
2. Generate a random AES-256 data key for each image encryption.
3. Protect the AES key with a passphrase-based key envelope.
4. Display the IV/initial counter and explain how mode blocks flow through the AES core.
5. Decrypt the exported package with an independent tool, not only the Angular app.
6. Demonstrate and analyse ECB's repeated-block leakage using the instructor's penguin image.

## 2. Libraries and tools

| Technology | Purpose |
|---|---|
| Angular 21 + TypeScript | User interface, image selection, animated circuit and file handling |
| CryptoJS 4.2.0 | AES-256 operations in ECB, CBC, and CTR |
| Browser Web Crypto API | Secure random bytes, PBKDF2, AES-GCM key wrapping, HKDF, HMAC, SHA-256 |
| Canvas / File API | Decode image pixels to RGB and render cipher-byte visualizations |
| Python `cryptography` | Independent receiver for PBKDF2, AES-GCM, AES modes, HKDF and HMAC |
| Pillow | Rebuild recovered RGB pixels as PNG in the independent Python receiver |

## 3. Image data representation

The application decodes an image through the browser image decoder and canvas, composites transparent pixels onto white, and reads row-major RGB8 bytes. If the decoded image has width `W` and height `H`, the plaintext pixel payload length is `W × H × 3` bytes. The encrypted package records those dimensions and the SHA-256 digest of the RGB payload. Decryption recreates a visually identical RGB PNG. The original compressed image container and metadata (such as EXIF) are not preserved byte-for-byte.

This raw-pixel approach is important for the ECB demonstration. Encrypting compressed PNG/JPEG file bytes generally does not reproduce the classic visible ECB penguin example because compression has already transformed the repeated pixel regions.

## 4. AES algorithm and modes

AES has a 128-bit block size. AES-256 uses a 256-bit (32-byte) key and 14 rounds. Each normal AES round applies SubBytes, ShiftRows, MixColumns and AddRoundKey; the final round omits MixColumns.

### 4.1 ECB — Electronic Codebook

`Cᵢ = AESₖ(Pᵢ)`

Each 128-bit block is encrypted independently with the same key. This mode uses no IV. The application applies PKCS#7 padding. Identical plaintext blocks produce identical ciphertext blocks. In the Tux pixel image, large solid regions contain repeated pixel-byte blocks; consequently, the ECB ciphertext visualization can preserve the outline/pattern of the penguin. This is the defect pointed out during project feedback: it is a security weakness of ECB, not a bug that should be hidden or fixed in the ECB result. ECB is included because it is required by the assignment, but it is not suitable for protecting sensitive images.

### 4.2 CBC — Cipher Block Chaining

`C₁ = AESₖ(P₁ XOR IV)`  
`Cᵢ = AESₖ(Pᵢ XOR Cᵢ₋₁)`

CBC uses a fresh random 16-byte IV per encryption and PKCS#7 padding. The first block depends on the IV; every subsequent block depends on the previous ciphertext block. This prevents identical plaintext blocks from mapping to the same ciphertext blocks.

### 4.3 CTR — Counter Mode

`Cᵢ = Pᵢ XOR AESₖ(counterᵢ)`

CTR encrypts successive counter values to create a keystream and XORs the keystream with the plaintext. It uses a fresh random 16-byte initial counter and does not require padding. Never reuse an initial counter/nonce with the same AES key. This implementation uses a 128-bit big-endian counter; CryptoJS increments the low 32-bit word, which is equivalent to full-width big-endian counter libraries until that word wraps (well beyond this project's image-size limit).

## 5. Key generation and protection

A new AES-256 data key is generated from 32 cryptographically secure random bytes for every image encryption. The raw key is not displayed or exported as plaintext. The user supplies or generates a transfer passphrase of at least 12 characters. The application derives a 32-byte key-encryption key using PBKDF2-HMAC-SHA256 with a random 16-byte salt and 600,000 iterations. The AES data key is encrypted with AES-256-GCM using a random 12-byte nonce and AAD `SCE422E-KEY-WRAP-v1`. The `.aes` package stores the salt, nonce, iteration count and wrapped key, but never stores the passphrase.

The sender must transmit the `.aes` file and passphrase through separate channels.

## 6. Package portability and integrity

The `.aes` file is a versioned JSON container called `SCE422E-AES-IMAGE` version 2. It contains the AES mode, padding, counter format, image dimensions and pixel metadata, IV/counter, Base64 ciphertext and password-encrypted key envelope.

A separate 32-byte HMAC key is derived from the AES data key using HKDF-SHA256. HMAC-SHA256 authenticates a precisely defined canonical ASCII header (including mode, IV, image dimensions, filename, MIME type, digest, KDF parameters and wrapped key) followed by the raw ciphertext bytes. A receiver must check HMAC before decrypting. After decryption the receiver checks expected RGB byte length and SHA-256. Full serialization details are provided in `docs/INTEROPERABILITY.md`.

An independent Python receiver is included. It uses Python's `cryptography` library and Pillow, not Angular or CryptoJS:

```bash
python -m pip install cryptography pillow
python interop/decrypt_aes_image.py sender-file.aes --output recovered.png
```

The program asks for the passphrase interactively.

## 7. Experimental results

The instructor's two images are embedded in `assets/instructor-images/`. The project includes reference interoperability test packages in `interop/tests/`. These reference packages were generated independently with Node.js built-in cryptography and decoded with the independent Python program.

| Instructor image | Mode | HMAC | SHA-256 | Recovered RGB bytes |
|---|---|---|---|---|
| Tux (385 × 455) | ECB | PASS | MATCH | Exact |
| Tux (385 × 455) | CBC | PASS | MATCH | Exact |
| Tux (385 × 455) | CTR | PASS | MATCH | Exact |
| Alice (343 × 592) | ECB | PASS | MATCH | Exact |
| Alice (343 × 592) | CBC | PASS | MATCH | Exact |
| Alice (343 × 592) | CTR | PASS | MATCH | Exact |

**Important reporting distinction:** these included tests verify the portable v2 format and the independent Node.js-to-Python cryptographic workflow. The group must still run the Angular application on its own machine, create its own `.aes` packages, and capture screenshots from those live runs before claiming that the Angular build was tested.

### 7.1 ECB penguin observation

Insert `examples/tux-mode-comparison.png`. The ECB ciphertext byte-map retains a recognizable block pattern that follows the penguin silhouette, while CBC and CTR byte maps appear noise-like. This illustrates the repeated-block leakage of ECB.

### 7.2 Alice observation

Insert `examples/alice-mode-comparison.png`. The same qualitative effect is visible: ECB leaks a repeated-block outline; CBC and CTR obscure the drawing.

### 7.3 Screenshot checklist

- Main Angular interface with Tux selected.
- ECB mode selected; IV label says “Not used in ECB”.
- CBC selected; generated 16-byte IV visible in Base64.
- CTR selected; generated 16-byte initial counter visible in Base64.
- AES-key envelope details (PBKDF2 salt, GCM nonce and wrapped key).
- Original, ciphertext visualization and recovered images for each mode and both instructor images.
- Successful independent Python decryption terminal output.

## 8. Security discussion and limitations

- ECB leaks repeated-block patterns and must not be used for real image confidentiality.
- CBC and CTR are not authenticated modes on their own. HMAC encrypt-then-MAC is added here to authenticate the ciphertext and critical metadata.
- The AES data key is encrypted under AES-GCM with a PBKDF2-derived key; a strong passphrase is still essential because a weak passphrase can be guessed offline.
- A fresh key is used for every image encryption. A fresh IV/counter is generated for CBC/CTR.
- The output is a visually identical PNG made from decrypted RGB pixels, not a byte-identical copy of the input's compressed PNG/JPG container.
- For a new production system, prefer AES-GCM for image data itself rather than choosing CBC/CTR plus a separate HMAC layer.

## 9. Conclusion

The system demonstrates the required AES-256 modes and makes their internal data flow visible. Raw RGB encryption makes the ECB weakness observable using the instructor's penguin and Alice images. The protected-key envelope and documented JSON format allow another person to decrypt the package with an independent Python implementation, while HMAC and SHA-256 checks ensure the package is authenticated and the recovered RGB pixels match the sender's data.

## 10. References

1. NIST, FIPS 197 — Advanced Encryption Standard (AES): https://csrc.nist.gov/pubs/fips/197/final
2. NIST, SP 800-38A — ECB, CBC and CTR modes: https://csrc.nist.gov/pubs/sp/800/38/a/final
3. CryptoJS documentation: https://cryptojs.gitbook.io/docs/
4. Angular documentation: https://angular.dev/
5. Web Crypto API: https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API
6. Python cryptography documentation: https://cryptography.io/
