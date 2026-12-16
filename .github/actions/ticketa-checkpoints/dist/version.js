import { readFileSync } from 'node:fs';
export const SUITE_NAME = 'ticketa-checkpoints';
let cached;
/** The package version, read from package.json (one level up from src/ and dist/). */
export function suiteVersion() {
    cached ??= JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
        .version;
    return cached;
}
