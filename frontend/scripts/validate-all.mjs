import fs from 'node:fs';
import path from 'node:path';
import { validateComponent } from './validate.mjs';

function collectTsxFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsxFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.tsx')) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

const componentsDir = path.resolve(process.cwd(), 'src/components');
const files = collectTsxFiles(componentsDir);

if (files.length === 0) {
  console.error('❌ No component files found in src/components');
  process.exit(1);
}

let allValid = true;
for (const file of files) {
  const ok = await validateComponent(file);
  if (!ok) allValid = false;
}

if (!allValid) {
  console.error('🚫 One or more React components failed AST validation.');
  process.exit(1);
}

console.log(`✨ ALL ${files.length} COMPONENTS VALID.`);
