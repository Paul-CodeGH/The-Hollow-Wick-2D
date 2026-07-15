import { readFile, writeFile } from 'node:fs/promises';

const path = new URL('../styles.css', import.meta.url);
const source = await readFile(path, 'utf8');
let output = '';
let buffer = '';
let indentation = 0;
let quote = null;
let escaped = false;

const indent = () => '  '.repeat(indentation);
const normalizedBuffer = () => buffer.replace(/\s+/g, ' ').trim();

for (const character of source) {
  if (quote) {
    buffer += character;
    if (escaped) escaped = false;
    else if (character === '\\') escaped = true;
    else if (character === quote) quote = null;
    continue;
  }
  if (character === '"' || character === "'") {
    quote = character;
    buffer += character;
    continue;
  }
  if (character === '{') {
    output += `${indent()}${normalizedBuffer()} {\n`;
    buffer = '';
    indentation += 1;
  } else if (character === ';') {
    const declaration = normalizedBuffer();
    if (declaration) output += `${indent()}${declaration};\n`;
    buffer = '';
  } else if (character === '}') {
    const declaration = normalizedBuffer();
    if (declaration) output += `${indent()}${declaration}\n`;
    buffer = '';
    indentation = Math.max(0, indentation - 1);
    output += `${indent()}}\n\n`;
  } else {
    buffer += character;
  }
}

await writeFile(path, `${output.trim()}\n`);
