# AES Image Encryption and Decryption

**SCE 422e Course Project (2025/2026)**

Group members: _(add the five names and student numbers here)_

## 1. Introduction

This project is a web application that encrypts and decrypts images with the AES standard in three modes of operation: ECB, CBC and CTR. It runs entirely in the browser; no image, key or passphrase is sent to a server.

The application lets the user:

- select a plaintext image for encryption,
- select the encryption mode,
- select an encrypted (ciphertext) image for decryption,
- see the ciphertext as a picture, and compare what each mode does to the same image.

The encrypted image is saved as a PNG file whose pixels are the ciphertext bytes. It can therefore be opened in any image viewer to see its contents, and the same file can be decrypted to recover the original.

## 2. Libraries

| Library | Used for |
|---|---|
| **CryptoJS 4.2.0** | The AES-256 block cipher and the ECB, CBC and CTR modes |
| **Web Crypto API** (built into browsers) | Random key and IV generation, SHA-256, PBKDF2, AES-GCM key wrapping, HKDF, HMAC |
| React 19, Vite, TypeScript, Tailwind CSS | The user interface |
| Python `cryptography` and Pillow | An independent program that decrypts our files |

### 2.1 Generating the encryption key

A new 256-bit key is generated for every image from the browser's cryptographically secure random number generator (`src/crypto/bytes.ts`, used in `src/crypto/image-package.ts`):

```ts
export function randomBytes(length: number): Uint8Array {
  const output = new Uint8Array(length);
  crypto.getRandomValues(output);
  return output;
}

const dataKey = randomBytes(AES_KEY_BYTES); // 32 bytes = 256 bits
```

The IV (CBC) and the initial counter (CTR) are 16 random bytes generated the same way. They are shown in the interface before encryption and can be replaced by the user.

### 2.2 Encryption and decryption

`src/crypto/aes-modes.ts` selects the CryptoJS mode and padding:

```ts
function cipherOptions(mode: AesMode, iv: Uint8Array | null) {
  switch (mode) {
    case 'ECB':
      return { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.Pkcs7 };
    case 'CBC':
      return { mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7, iv: toWordArray(iv!) };
    case 'CTR':
      return { mode: standardCtrMode, padding: CryptoJS.pad.NoPadding, iv: toWordArray(iv!) };
  }
}

export function aesEncrypt(mode, key, iv, plaintext) {
  const encrypted = CryptoJS.AES.encrypt(toWordArray(plaintext), toWordArray(key), cipherOptions(mode, iv));
  return fromWordArray(encrypted.ciphertext);
}

export function aesDecrypt(mode, key, iv, ciphertext) {
  const params = CryptoJS.lib.CipherParams.create({ ciphertext: toWordArray(ciphertext) });
  return fromWordArray(CryptoJS.AES.decrypt(params, toWordArray(key), cipherOptions(mode, iv)));
}
```

| Mode | IV / counter | Padding | How a block is produced |
|---|---|---|---|
| ECB | none | PKCS#7 | Cᵢ = AES(Pᵢ) |
| CBC | random 16-byte IV | PKCS#7 | Cᵢ = AES(Pᵢ ⊕ Cᵢ₋₁), with C₀ = IV |
| CTR | random 16-byte initial counter | none | Cᵢ = Pᵢ ⊕ AES(counter + i) |

**A correction we had to make.** The CTR mode that ships with CryptoJS increments only the last 32 bits of the counter. Standard implementations (NIST SP 800-38A, OpenSSL, Python) increment the whole 128-bit block. With a random starting counter the two disagree whenever the low 32 bits overflow, and another tool then cannot decrypt the file. We wrote a standard 128-bit counter mode for CryptoJS (`src/crypto/ctr-mode.ts`) and test it against OpenSSL at the overflow boundaries.

### 2.3 What is encrypted

The image is decoded to raw RGB pixels (3 bytes per pixel) and those bytes are encrypted. Encrypting pixels rather than the compressed file is what makes the ciphertext viewable as a picture of the same size.

### 2.4 Protecting the key

The AES key is never stored in clear. It is encrypted with a passphrase chosen by the user:

1. PBKDF2-HMAC-SHA256, 600,000 iterations, random 16-byte salt → a 256-bit wrapping key.
2. AES-256-GCM with a random 12-byte nonce encrypts the image key.

Only the encrypted key, the salt and the nonce are written to the file. The receiver needs the passphrase to recover the key.

### 2.5 Detecting changes

ECB, CBC and CTR provide confidentiality only. The file is therefore authenticated with HMAC-SHA256 (key derived from the image key with HKDF) over every field and the ciphertext. Decryption verifies the tag first and refuses a modified file. After decryption, the SHA-256 of the recovered pixels is compared with the value stored at encryption time.

## 3. The application

**Compare.** The same picture under the three modes. The divider is dragged across the image to wipe between the ciphertext and the original.

![Compare screen](screenshots/compare-tux.png)

**Encrypt.** Image, mode, IV or counter, passphrase; then the encrypted image and every value stored in it.

![Encrypt screen](screenshots/encrypt.png)

**Decrypt.** The encrypted image is selected and the passphrase entered. The page lists the checks that passed, and offers a tamper test and decryption with Python or OpenSSL.

![Decrypt screen](screenshots/decrypt.png)

**How it works.** A step-by-step circuit for each mode, driven by the real first three blocks of the selected picture.

| ECB | CBC | CTR |
|---|---|---|
| ![ECB circuit](screenshots/circuit-ecb.png) | ![CBC circuit](screenshots/circuit-cbc.png) | ![CTR circuit](screenshots/circuit-ctr.png) |

## 4. Results

Both images supplied with the assignment were encrypted in the three modes and decrypted again. The encrypted files below are the real output of the application and can be decrypted with the passphrase `SCE422e-Report-2026`.

### 4.1 Image 1 (Tux, 385 × 455)

| Plaintext | ECB ciphertext | CBC ciphertext | CTR ciphertext |
|---|---|---|---|
| ![Tux](../public/samples/tux-penguin.png) | ![Tux ECB](results/tux-ecb.encrypted.png) | ![Tux CBC](results/tux-cbc.encrypted.png) | ![Tux CTR](results/tux-ctr.encrypted.png) |
| Decrypted: | ![Tux ECB recovered](results/tux-ecb-recovered.png) | ![Tux CBC recovered](results/tux-cbc-recovered.png) | ![Tux CTR recovered](results/tux-ctr-recovered.png) |

### 4.2 Image 2 (Alice, 343 × 592)

| Plaintext | ECB ciphertext | CBC ciphertext | CTR ciphertext |
|---|---|---|---|
| ![Alice](../public/samples/alice.png) | ![Alice ECB](results/alice-ecb.encrypted.png) | ![Alice CBC](results/alice-cbc.encrypted.png) | ![Alice CTR](results/alice-ctr.encrypted.png) |
| Decrypted: | ![Alice ECB recovered](results/alice-ecb-recovered.png) | ![Alice CBC recovered](results/alice-cbc-recovered.png) | ![Alice CTR recovered](results/alice-ctr-recovered.png) |

### 4.3 Measurements

"Repeated blocks" is the share of 16-byte blocks that are a copy of an earlier block. Entropy is in bits per byte; 8 is the value for random data.

| | Tux entropy | Tux repeated blocks | Alice entropy | Alice repeated blocks |
|---|---|---|---|---|
| ECB | 6.82 | 57.4% | 6.92 | 49.9% |
| CBC | 8.00 | 0% | 8.00 | 0% |
| CTR | 8.00 | 0% | 8.00 | 0% |

| Encrypted PNG size | ECB | CBC | CTR |
|---|---|---|---|
| Tux | 239 KB | 514 KB | 514 KB |
| Alice | 317 KB | 596 KB | 596 KB |

### 4.4 Discussion

In ECB the outline of both pictures is still visible. More than half of Tux's blocks are identical to another block (the white background), ECB maps equal blocks to equal ciphertext, and exactly the same share of blocks repeats after encryption. The ECB files are also about half the size of the others: PNG compression finds the repetition, which is direct evidence that the ciphertext is not random.

CBC and CTR produce no repeated blocks and an entropy of 8.00 bits per byte, and the pictures are indistinguishable from noise.

In every case the decrypted image is identical to the original pixels, confirmed by HMAC and SHA-256.

## 5. Verification

Run with `npm test` (53 tests, all passing). Full table in `docs/TEST_RESULTS.md`.

- ECB, CBC and CTR output equals OpenSSL byte for byte, including the NIST SP 800-38A CTR test vector.
- Files produced by the application are decrypted by an independent Python program and by the `openssl` command.
- A wrong passphrase, a flipped ciphertext bit, a changed IV and changed image dimensions are all rejected.
- Tamper experiment: one flipped ciphertext bit would damage 16 bytes in ECB, 17 in CBC and 1 in CTR if the HMAC check did not exist.

## 6. Limitations

- ECB is included because the assignment requires it; it should not be used for real images.
- The encrypted PNG must be transferred as a file. Applications that recompress pictures change the pixels and the file is then rejected.
- The image name, its dimensions and the SHA-256 of its pixels are stored unencrypted. Someone who already has a candidate image could confirm that it is the one inside the file.
- The recovered picture has the same pixels as the original but is saved as a new PNG; the original file's compression and metadata are not kept.
- Images up to 12 megapixels.

## 7. Roles

| Member | Role |
|---|---|
| _(name)_ | _(role)_ |
| _(name)_ | _(role)_ |
| _(name)_ | _(role)_ |
| _(name)_ | _(role)_ |
| _(name)_ | _(role)_ |

## 8. Program listing

See `docs/PROGRAM_LISTING.md` (generated from the source with `npm run listing`).

## References

- NIST FIPS 197, Advanced Encryption Standard (AES). https://csrc.nist.gov/pubs/fips/197/final
- NIST SP 800-38A, Recommendation for Block Cipher Modes of Operation. https://csrc.nist.gov/pubs/sp/800/38/a/final
- NIST SP 800-132, Recommendation for Password-Based Key Derivation. https://csrc.nist.gov/pubs/sp/800/132/final
- CryptoJS documentation. https://cryptojs.gitbook.io/docs/
- MDN, Web Crypto API. https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API
