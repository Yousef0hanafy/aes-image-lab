# Cross-tool reference test vectors

These test vectors use the exact images from the course assignment and the SCE422E-AES-IMAGE v2 file format.

- `create_node_reference_package.js` creates reference `.aes` packages using Node.js built-in `node:crypto` (not Angular or CryptoJS).
- `decrypt_aes_image.py` is the independent Python receiver in the parent `interop/` folder.
- Tux is 385×455 RGB; Alice is 343×592 RGB.
- For every image/mode combination, the Python receiver verified the HMAC, matched the SHA-256 digest, and recovered exactly the original RGB bytes.

Run the test receiver:

```bash
python -m pip install cryptography pillow
python interop/decrypt_aes_image.py interop/tests/tux-cbc.aes --output tux-cbc-recovered.png
```

The included test packages use this **test-only** passphrase:

`SCE422e-Interop-Test-2026`

Never use this test passphrase for real data. Real transfers must use a fresh, private passphrase and send it separately from the `.aes` package.

Run all six reference interoperability tests with `bash interop/tests/run_interop_tests.sh` from the project root (requires Node.js, Python, cryptography and Pillow).
