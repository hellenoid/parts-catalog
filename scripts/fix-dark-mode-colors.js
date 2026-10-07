const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const rootDir = path.join(__dirname, '..');

// Перелік замін
const replacements = [
  { pattern: /#f8f9fa/g, replacement: 'background.paper' },
  { pattern: /#eeeeee/g, replacement: 'action.disabledBackground' },
  { pattern: /#e0e0e0/g, replacement: 'divider' },
  { pattern: /#e9ecef/g, replacement: 'divider' },
  { pattern: /grey\.100/g, replacement: 'action.disabledBackground' },
  { pattern: /grey\.200/g, replacement: 'action.hover' },
  { pattern: /backgroundColor:\s*["']?white["']?/g, replacement: "backgroundColor: 'background.paper'" },
  { pattern: /bgcolor:\s*["']?white["']?/g, replacement: "bgcolor: 'background.paper'" },
  { pattern: /rgba\(255,\s*255,\s*255,\s*0\.9\)/g, replacement: "rgba(255, 255, 255, 0.9)" },
];

const findFiles = () => {
  try {
    const output = execSync('git ls-files "*.ts" "*.tsx"', { cwd: rootDir, encoding: 'utf-8' });
    return output.split('\n')
      .filter(f => f.trim())
      .map(f => path.join(rootDir, f));
  } catch (error) {
    console.error('Error finding files:', error);
    return [];
  }
};

const fixFile = (filePath) => {
  try {
    let content = fs.readFileSync(filePath, 'utf-8');
    let modified = false;

    replacements.forEach(({ pattern, replacement }) => {
      if (pattern.test(content)) {
        content = content.replace(pattern, replacement);
        modified = true;
      }
    });

    if (modified) {
      fs.writeFileSync(filePath, content, 'utf-8');
      console.log(`✅ Fixed: ${filePath}`);
      return true;
    }
    return false;
  } catch (error) {
    console.error(`❌ Error processing ${filePath}:`, error.message);
    return false;
  }
};

const main = () => {
  console.log('🔄 Fixing dark mode colors...\n');

  const files = findFiles();
  console.log(`Found ${files.length} TypeScript files\n`);

  let fixedCount = 0;
  files.forEach(file => {
    if (fixFile(file)) {
      fixedCount++;
    }
  });

  console.log(`\n✅ Fixed ${fixedCount} files.`);
};

main();
