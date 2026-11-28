# Demonstration script (about 6 minutes)

## Before

- Open the deployed site, or run `npm install` then `npm run dev`.
- Have Python ready with `pip install cryptography pillow` and the script from the Decrypt screen.
- Agree who presents which part.

## Steps

1. **Compare (1 min).** Tux is loaded. Drag the divider: in ECB the penguin is still there. Click CBC, then CTR: noise. Read the numbers: 57.4% of blocks repeat in the original and still repeat in ECB; 0% in CBC and CTR. Switch to Alice to show it is not special to one picture.
2. **How it works (1.5 min).** ECB: press Play. Plaintext 1 and 2 are both white, and ciphertext 1 and 2 come out identical. CBC: step through and point at the wire from ciphertext 1 to block 2. CTR: the counters differ only in the last byte; AES never touches the picture.
3. **Encrypt (1 min).** Choose CBC. Point at the IV and press "New random value". Press Generate for the passphrase. Encrypt. Open "What is inside the file": the IV, the encrypted key, the HMAC tag. Download the encrypted image and open it in the system image viewer.
4. **Decrypt (1 min).** Drop the encrypted image on the Decrypt screen, paste the passphrase, decrypt. Read the three checks. Then type a wrong passphrase to show the rejection.
5. **Tamper test (45 s).** Press "Flip one bit and decrypt". The file is rejected, and the magnified view shows the pixels that would have been wrong.
6. **Another tool (45 s).** Run the Python command shown on the page on the same file. It prints HMAC VERIFIED and SHA-256 MATCHED and writes the image.

## Questions to expect

**Why does only the passphrase have to be entered to decrypt? CBC and CTR need more.**
They do: CBC needs the IV and CTR the initial counter. Neither is secret, so they are stored in the file and read automatically. The only secret is the key, and the key is unlocked by the passphrase.

**Where is the key?**
Inside the file, encrypted with AES-256-GCM under a key derived from the passphrase by PBKDF2 (600,000 iterations). The raw key is never written anywhere.

**Why is the penguin visible in ECB? Is the encryption broken?**
No. Each block is correctly encrypted, but equal plaintext blocks give equal ciphertext blocks, so the layout of equal areas survives. That is a property of the mode, not of AES.

**Is the picture shown the real ciphertext?**
Yes. The pixels of the encrypted PNG are the ciphertext bytes, three per pixel. That same file is what gets decrypted.

**Why is the ECB file smaller?**
PNG compresses repeated data. ECB ciphertext repeats; CBC and CTR ciphertext does not.

**What is the IV for, if it is not secret?**
It makes the first block different every time, so encrypting the same image twice with the same key gives different ciphertext. It must be new for each encryption.

**Why no padding in CTR?**
CTR XORs the data with a keystream, so it can stop at any byte. ECB and CBC work on whole 16-byte blocks and must pad the last one.

**Which key size, and how many rounds?**
256-bit key, 14 rounds. The block size is 128 bits for every AES key size.

**Why HMAC as well?**
These three modes do not detect modification. Without HMAC a changed file decrypts silently to a wrong picture; the tamper test shows exactly that.

**Why CryptoJS and Web Crypto together?**
Web Crypto has no ECB mode, and the assignment needs ECB. CryptoJS provides the three modes; Web Crypto provides the secure random numbers, hashing and key protection.

**Can someone decrypt it without your website?**
Yes: the Python script, or the `openssl` command the page generates. The format is documented in `docs/INTEROPERABILITY.md`.
