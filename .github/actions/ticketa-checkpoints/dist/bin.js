#!/usr/bin/env node
import { main } from './cli.js';
main(process.argv.slice(2), {
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
}).then((code) => {
    process.exitCode = code;
}, (error) => {
    process.stderr.write(`ticketa-checkpoints crashed: ${error instanceof Error ? error.stack : String(error)}\n`);
    process.exitCode = 2;
});
