// Independent Node.js reference writer for testing the v2 package contract.
// This file intentionally uses node:crypto, not Angular or CryptoJS.
const fs = require('node:fs');
const crypto = require('node:crypto');
const [rawPath, widthArg, heightArg, mode, passphrase, outputPath, imageName = 'reference.png'] = process.argv.slice(2);
if (!rawPath || !widthArg || !heightArg || !['ECB', 'CBC', 'CTR'].includes(mode) || !passphrase || !outputPath) {
  console.error('Usage: node create_node_reference_package.js image.rgb WIDTH HEIGHT ECB "passphrase-long-enough" image.aes image.png');
  process.exit(2);
}
const pixels = fs.readFileSync(rawPath);
const width = Number(widthArg), height = Number(heightArg);
if (pixels.length !== width * height * 3) throw new Error('RGB byte count does not match the supplied width and height.');
const dataKey = crypto.randomBytes(32);
const iv = mode === 'ECB' ? null : crypto.randomBytes(16);
const cipherMode = mode === 'ECB' ? 'aes-256-ecb' : mode === 'CBC' ? 'aes-256-cbc' : 'aes-256-ctr';
const cipher = crypto.createCipheriv(cipherMode, dataKey, iv);
const ciphertext = Buffer.concat([cipher.update(pixels), cipher.final()]);
const salt = crypto.randomBytes(16);
const nonce = crypto.randomBytes(12);
const aad = Buffer.from('SCE422E-KEY-WRAP-v1', 'utf8');
const kek = crypto.pbkdf2Sync(Buffer.from(passphrase, 'utf8'), salt, 600000, 32, 'sha256');
const wrapCipher = crypto.createCipheriv('aes-256-gcm', kek, nonce);
wrapCipher.setAAD(aad);
const wrappedKey = Buffer.concat([wrapCipher.update(dataKey), wrapCipher.final(), wrapCipher.getAuthTag()]);
const image = {
  name: imageName, mimeType: 'image/png', width, height,
  channels: 3, pixelFormat: 'RGB8', originalSize: pixels.length,
  sha256: crypto.createHash('sha256').update(pixels).digest('hex')
};
const pkg = {
  format: 'SCE422E-AES-IMAGE', version: 2, algorithm: 'AES-256', mode,
  padding: mode === 'CTR' ? 'NONE' : 'PKCS7', counterFormat: '128-bit big-endian', image,
  ivB64: iv ? iv.toString('base64') : null,
  ciphertextB64: ciphertext.toString('base64'),
  keyEnvelope: {
    scheme: 'PBKDF2-HMAC-SHA256+A256GCM', iterations: 600000,
    saltB64: salt.toString('base64'), nonceB64: nonce.toString('base64'),
    aad: 'SCE422E-KEY-WRAP-v1', wrappedKeyB64: wrappedKey.toString('base64')
  }
};
const nameB64 = Buffer.from(image.name, 'utf8').toString('base64');
const mimeB64 = Buffer.from(image.mimeType, 'utf8').toString('base64');
const fields = [
  'SCE422E-AES-IMAGE', '2', 'AES-256', mode, pkg.padding, pkg.counterFormat,
  pkg.ivB64 ?? '-', String(width), String(height), nameB64, mimeB64,
  String(image.originalSize), image.sha256, '600000',
  pkg.keyEnvelope.saltB64, pkg.keyEnvelope.nonceB64, pkg.keyEnvelope.wrappedKeyB64
];
const header = Buffer.from(fields.join('|') + '\n', 'ascii');
const macKey = Buffer.from(crypto.hkdfSync('sha256', dataKey, Buffer.from('SCE422E-AES-IMAGE-V2'), Buffer.from('HMAC-SHA256'), 32));
pkg.authentication = {
  scheme: 'HKDF-SHA256 + HMAC-SHA256',
  tagB64: crypto.createHmac('sha256', macKey).update(Buffer.concat([header, ciphertext])).digest('base64')
};
fs.writeFileSync(outputPath, JSON.stringify(pkg, null, 2));
console.log(`Created ${outputPath} (AES-256-${mode}; ${ciphertext.length} ciphertext bytes)`);
