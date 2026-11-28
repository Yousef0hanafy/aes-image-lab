# SCE 422e — Live Demonstration Script

## Before the presentation

- Install dependencies and run `npm start`.
- Prepare both exact images supplied by the instructor.
- Keep a clean copy of each image for the live tests.
- Prepare a folder for the `.aes` packages and key text files.
- Open the application in a modern browser on `http://localhost:4200`.
- Take actual screenshots for each of the two images and three modes.

## Suggested 5–7 minute demonstration

1. **Introduce the system.** Explain that the Angular frontend reads the original image bytes in the browser and uses CryptoJS for AES-256.
2. **Generate the key.** Point out that 32 random bytes produce a 256-bit key. Save the key file separately.
3. **Encrypt image 1 with ECB.** Explain that ECB has no IV and can reveal repeated-block patterns. Download the `.aes` package.
4. **Encrypt the same image with CBC.** Point out the random 16-byte IV and PKCS#7 padding.
5. **Encrypt the same image with CTR.** Explain the counter-generated keystream and the absence of block padding.
6. **Show the ciphertext preview.** Clarify that it is a visualization derived from ciphertext bytes, while the `.aes` file stores the actual encrypted payload.
7. **Decrypt the package.** Use the correct key and show the recovered image and SHA-256 verification status.
8. **Demonstrate key failure.** Optionally enter a deliberately incorrect key and show that digest verification rejects the result. Do not lose the correct key.
9. **Repeat with image 2.** Show that the process works for both required test images.
10. **Conclude.** Summarize the difference between ECB, CBC, and CTR, and explain why ECB is not recommended for real data.

## Suggested questions and answers

**Q: Why is AES called symmetric encryption?**  
A: The same secret key is used for encryption and decryption.

**Q: What is the AES block size?**  
A: 128 bits (16 bytes), regardless of whether the key is 128, 192, or 256 bits.

**Q: Why is the key 32 bytes?**  
A: AES-256 uses a 256-bit key, and 256 / 8 = 32 bytes.

**Q: What is an IV? Is it a key?**  
A: No. An initialization vector is a value used by a mode such as CBC or CTR. It is not secret, but it must meet the mode's uniqueness/unpredictability requirements.

**Q: Why does ECB not need an IV?**  
A: Every block is encrypted independently, so ECB does not chain blocks or use an IV. That independent processing leaks repeated-block patterns.

**Q: Why do CBC and ECB need padding here?**  
A: AES processes 16-byte blocks. PKCS#7 completes the final block when the input length is not a multiple of 16 bytes. CTR behaves like a stream mode and does not require padding.

**Q: Why can the encrypted image not be opened normally?**  
A: Ciphertext bytes are not encoded according to an image format such as PNG or JPEG. The app maps ciphertext bytes to RGB pixels only to create a separate visual representation.

**Q: How do you know decryption recovered the original image?**  
A: The app compares the SHA-256 digest and byte length of the recovered byte sequence with the values recorded before encryption.

**Q: Does SHA-256 make CBC or CTR authenticated encryption?**  
A: No. The digest in this project is an educational integrity check. It is not a MAC and does not authenticate untrusted ciphertext metadata. Production applications should use authenticated encryption such as AES-GCM.

## Team presentation split

Each student should explain their actual contribution, show the relevant code, and be ready to answer one or two questions. Update the report's group table so that responsibilities match the work actually completed by the team.
