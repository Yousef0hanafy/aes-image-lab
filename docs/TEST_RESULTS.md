# Recorded verification results

Test date: 28 November 2026.

## Independent producer/receiver verification

A reference package writer using Node.js built-in `node:crypto` was used as the producer. The included Python receiver (`cryptography` + Pillow) was used as an independent consumer. This intentionally crosses implementation boundaries; neither the Angular application nor CryptoJS is imported by the reference writer/receiver test.

| Sample | Mode | HMAC authentication | SHA-256 | Recovered RGB bytes |
|---|---|---|---|---|
| Tux penguin, 385 × 455 | ECB | PASS | MATCH | Exact |
| Tux penguin, 385 × 455 | CBC | PASS | MATCH | Exact |
| Tux penguin, 385 × 455 | CTR | PASS | MATCH | Exact |
| Alice, 343 × 592 | ECB | PASS | MATCH | Exact |
| Alice, 343 × 592 | CBC | PASS | MATCH | Exact |
| Alice, 343 × 592 | CTR | PASS | MATCH | Exact |

Additional negative checks:

- A package encrypted under a different passphrase was rejected while unlocking the AES-GCM key envelope.
- A ciphertext byte altered after package creation was rejected by the HMAC verification step before AES decryption.

The test-only passphrase for the included reference `.aes` samples is `SCE422e-Interop-Test-2026`. Do not reuse it for actual confidential material.

## Angular build status

The project source and TypeScript application/service logic were statically checked. A full `npm install` / `ng build` could not be completed in this environment because the npm registry hostname could not be resolved (`EAI_AGAIN registry.npmjs.org`). Run `npm install` and `npm run build` in a network-enabled development environment before submission, and add screenshots from the actual running Angular app to the final course report.
