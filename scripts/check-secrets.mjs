// Проверяет именно содержимое индекса Git, которое попадёт в следующий коммит.
// Значения найденных секретов никогда не выводятся.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const git = args => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 5 * 1024 * 1024 });
const files = git(['ls-files','-z']).split('\0').filter(Boolean);
if (!files.length) throw new Error('Сначала добавьте исходники в индекс Git.');
let localValues = [];
try {
  localValues = readFileSync('.env','utf8').split(/\r?\n/).filter(line => /^[A-Z0-9_]*(?:KEY|TOKEN|PASSWORD|SECRET)[A-Z0-9_]*=/.test(line))
    .map(line => line.slice(line.indexOf('=')+1).trim().replace(/^['"]|['"]$/g,'')).filter(value => value.length >= 8);
} catch (error) { if (error.code !== 'ENOENT') throw error; }
const forbidden = /(^|\/)(?:\.env(?:\..+)?|dist|deployment|\.vercel|node_modules|credentials\.json|secrets\.json)(?:\/|$)|\.(?:pem|key|p12|pfx|dump|backup)$/i;
const signatures = [
  /sb_secret_[a-zA-Z0-9_-]{12,}/, /sb_publishable_[a-zA-Z0-9_-]{12,}/,
  /gh[pousr]_[a-zA-Z0-9]{20,}/, /github_pat_[a-zA-Z0-9_]{20,}/,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/, /AKIA[A-Z0-9]{16}/,
  /eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}/
];
const issues = [];
for (const name of files) {
  if (name !== '.env.example' && forbidden.test(name)) { issues.push(`${name}: запрещённый файл`); continue; }
  const contents = git(['show',`:${name}`]);
  if (signatures.some(pattern => pattern.test(contents)) || localValues.some(value => contents.includes(value))) issues.push(`${name}: возможный ключ или токен`);
  if (name === '.env.example' && contents.split(/\r?\n/).some(line => /^\s*[A-Z][A-Z0-9_]*\s*=\s*\S/.test(line))) issues.push(`${name}: пример должен содержать пустые значения`);
}
if (issues.length) { console.error(issues.join('\n')); process.exitCode = 1; }
else console.log(`Проверено ${files.length} файлов индекса: запрещённых файлов, известных форматов ключей и значений ключей из .env не найдено.`);
