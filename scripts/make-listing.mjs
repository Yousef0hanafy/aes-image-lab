// Builds docs/PROGRAM_LISTING.md from the current source files, so the listing
// in the report can never drift from the code. Run: npm run listing
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const LANGUAGE = { '.ts': 'ts', '.tsx': 'tsx', '.css': 'css', '.py': 'python' };

function filesUnder(folder) {
  return readdirSync(folder)
    .sort()
    .flatMap(name => {
      const path = join(folder, name);
      return statSync(path).isDirectory() ? filesUnder(path) : [path];
    });
}

const sources = [...filesUnder('src'), 'public/interop/decrypt_aes_image.py']
  .map(path => path.replaceAll('\\', '/'))
  .filter(path => extname(path) in LANGUAGE && !path.endsWith('.spec.ts') && !path.endsWith('testing.ts'));

const sections = sources.map(path => {
  const fence = '```';
  return `## ${path}\n\n${fence}${LANGUAGE[extname(path)]}\n${readFileSync(path, 'utf8').trimEnd()}\n${fence}\n`;
});

const intro = `# Program listing\n\nGenerated from the source by \`npm run listing\`. Tests are omitted; they are in \`src/crypto/*.spec.ts\`.\n\n`;
writeFileSync('docs/PROGRAM_LISTING.md', intro + sections.join('\n'));
console.log(`Wrote docs/PROGRAM_LISTING.md with ${sources.length} files.`);
