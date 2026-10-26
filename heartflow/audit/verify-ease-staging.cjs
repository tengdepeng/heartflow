// 重建「我方缓动改写」精确文件清单（用于重新精确暂存，避免混入他人并发改动）
// 全部在仓库根目录 E:/Heartflow/heartflow 下操作，路径一律 root-relative。
const { execSync } = require('child_process');
const root = 'E:/Heartflow/heartflow';
function git(args) { return execSync('git ' + args, { cwd: root, encoding: 'utf-8' }); }

// 被删行必须命中这些（裸 timing-function）
const RM_RE = /\b(ease|ease-in|ease-out|ease-in-out|linear)\b|cubic-bezier\(/;
// 被加行必须命中 hf-ease 引用（或 design-tokens.css 的令牌定义注释行）
const ADD_RE = /hf-ease/;

const allModified = git('diff HEAD --name-only').split('\n').map(s => s.trim()).filter(Boolean);
const pureFiles = [];
const impureFiles = [];

for (const rel of allModified) {
  if (!/^heartflow\/project\/frontend\/src\/.*\.(vue|css)$/.test(rel)) continue;
  let diff;
  const diffPath = rel.replace(/^heartflow\//, ''); // cwd 已是 E:/Heartflow/heartflow，路径须相对 cwd
  try { diff = git(`diff HEAD -- "${diffPath}"`); } catch { continue; }
  if (!diff.includes('hf-ease')) continue; // 与缓动无关的他人改动跳过

  const lines = diff.split('\n');
  let pure = true, reason = '';
  for (const ln of lines) {
    if (ln.startsWith('+++') || ln.startsWith('---') || ln.startsWith('@@')) continue;
    if (ln.startsWith('+')) {
      // 允许：hf-ease 引用行、design-tokens.css 的 /* 注释 */ 定义行
      if (!ADD_RE.test(ln) && !/^\+\s*\/\*/.test(ln) && !/^\+\s*\/\//.test(ln)) {
        pure = false; reason = 'added line not easing: ' + ln.slice(0, 90); break;
      }
    } else if (ln.startsWith('-')) {
      if (!RM_RE.test(ln)) {
        pure = false; reason = 'removed line not easing: ' + ln.slice(0, 90); break;
      }
    }
  }
  if (pure) pureFiles.push(rel); else impureFiles.push({ rel, reason });
}

console.log('=== 纯缓动改写文件（可安全精确暂存）：' + pureFiles.length + ' ===');
pureFiles.forEach(f => console.log('  ' + f));
console.log('\n=== 不纯文件（已排除，含疑似他人并发改动）：' + impureFiles.length + ' ===');
impureFiles.forEach(o => console.log('  ' + o.rel + '  >>> ' + o.reason));
require('fs').writeFileSync(root + '/audit/_ease_stage_list.txt', pureFiles.join('\n') + (pureFiles.length ? '\n' : ''), 'utf-8');
console.log('\n清单已写入 audit/_ease_stage_list.txt');
