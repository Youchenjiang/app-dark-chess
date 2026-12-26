/**
 * Writes src/bots/sandbox/parts.web.ts: the texts that a pasted program and its game run from.
 * They cannot come out of the app's own bundle, because they run in workers inside a frame that
 * may not load anything. Run it again after a change to the rules, the computers or src/bots:
 *
 *   node scripts/build-sandbox.js           write the file
 *   node scripts/build-sandbox.js --check   fail when the file is out of date
 */

const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const ROOT = path.join(__dirname, '..');
const FOLDER = path.join(ROOT, 'src/bots/sandbox');
const TARGET = path.join(FOLDER, 'parts.web.ts');

const OPTIONS = {
  module: ts.ModuleKind.CommonJS,
  target: ts.ScriptTarget.ES2020,
  removeComments: true,
};

function resolve(from, name) {
  if (!name.startsWith('.')) throw new Error(`${from} needs ${name}, which cannot go in here`);
  const base = path.resolve(path.dirname(from), name);
  const found = ['.ts', '/index.ts'].map(end => base + end).find(file => fs.existsSync(file));
  if (!found) throw new Error(`${from} needs ${name}, which is not there or is a screen`);
  return found;
}

/** One script out of a file and everything it imports; types leave no trace */
function bundle(entry) {
  const numbers = new Map();
  const modules = [];
  const add = file => {
    if (numbers.has(file)) return numbers.get(file);
    const number = numbers.size;
    numbers.set(file, number);
    const source = fs.readFileSync(file, 'utf8');
    const { outputText } = ts.transpileModule(source, { compilerOptions: OPTIONS });
    modules[number] = outputText.replace(
      /\brequire\("([^"]+)"\)/g,
      (_, name) => `require(${add(resolve(file, name))})`
    );
    return number;
  };
  add(path.join(FOLDER, entry));
  const list = modules.map(text => `(exports,require)=>{${text}}`).join(',\n');
  return (
    `(()=>{"use strict";const modules=[${list}],known=[];` +
    'const require=n=>{if(!known[n]){known[n]={};modules[n](known[n],require)}return known[n]};' +
    'require(0)})();'
  );
}

function build() {
  const parts = {
    program: bundle('program.ts'),
    referee: bundle('referee.ts'),
    frame: bundle('frame.ts'),
  };
  const lines = Object.entries(parts).map(([key, text]) => `  ${key}: ${JSON.stringify(text)},`);
  return [
    '/* eslint-disable */',
    '// Made by scripts/build-sandbox.js. Do not edit.',
    "import type { SandboxParts } from './host';",
    '',
    'export const PARTS: SandboxParts = {',
    ...lines,
    '};',
    '',
  ].join('\n');
}

module.exports = { build, TARGET };

if (require.main === module) {
  const text = build();
  if (!process.argv.includes('--check')) {
    fs.writeFileSync(TARGET, text);
  } else if (!fs.existsSync(TARGET) || fs.readFileSync(TARGET, 'utf8') !== text) {
    console.error('Out of date: run node scripts/build-sandbox.js');
    process.exitCode = 1;
  }
}
