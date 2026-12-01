import swc from '@swc/core';
import fs from 'node:fs';
import path from 'node:path';

const HEX_COLOR_REGEX = /#[0-9A-Fa-f]{3,8}/;

export async function validateComponent(filePath) {
  const code = fs.readFileSync(filePath, 'utf-8');
  const filename = path.basename(filePath);
  const ast = await swc.parse(code, { syntax: 'typescript', tsx: true });
  let hasInterface = false;
  const tailwindIssues = [];

  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'TsInterfaceDeclaration' && node.id?.value?.endsWith('Props')) {
      hasInterface = true;
    }
    if (node.type === 'JSXAttribute' && node.name?.name === 'className') {
      const val = node.value?.value;
      if (typeof val === 'string' && HEX_COLOR_REGEX.test(val)) {
        tailwindIssues.push(val);
      }
    }
    for (const key of Object.keys(node)) {
      const child = node[key];
      if (Array.isArray(child)) {
        child.forEach(walk);
      } else if (child && typeof child === 'object') {
        walk(child);
      }
    }
  };

  walk(ast);

  console.log(`--- Validation for: ${filename} ---`);
  if (hasInterface) {
    console.log('✅ Props declaration found.');
  } else {
    console.error("❌ MISSING: Props interface (must end in 'Props').");
  }

  if (tailwindIssues.length === 0) {
    console.log('✅ No hardcoded hex values found.');
  } else {
    console.error(`❌ STYLE: Found ${tailwindIssues.length} hardcoded hex codes.`);
    tailwindIssues.forEach((hex) => console.error(`   - ${hex}`));
  }

  const ok = hasInterface && tailwindIssues.length === 0;
  if (ok) {
    console.log('✨ COMPONENT VALID.\n');
  } else {
    console.error('🚫 VALIDATION FAILED.\n');
  }
  return ok;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const target = process.argv[2];
  if (!target) {
    console.error('Usage: node scripts/validate.mjs <file_path>');
    process.exit(1);
  }
  validateComponent(target)
    .then((ok) => process.exit(ok ? 0 : 1))
    .catch((err) => {
      console.error('❌ PARSE ERROR:', err.message);
      process.exit(1);
    });
}
