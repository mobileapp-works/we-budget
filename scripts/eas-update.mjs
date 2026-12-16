// EAS Update で本番チャンネルに JS の直しを出すスクリプト。
//
// なぜ要るか: このアプリの EXPO_PUBLIC_* の値は eas.json の production プロファイルの env にある。
// `eas update` は eas.json のビルドプロファイルの env を読まないので、そのまま出すと
// 値が空の JS が届いてしまう。ここで production の env を入れてから `eas update` を動かす。
//
// 使い方（出す前に本田さんの OK を取る）:
//   npm run update:production -- "直した内容"
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const message = process.argv.slice(2).join(' ').trim();
if (!message) {
  console.error('使い方: npm run update:production -- "直した内容"');
  process.exit(1);
}

const eas = JSON.parse(readFileSync(new URL('../eas.json', import.meta.url), 'utf8'));
const env = { ...process.env, ...(eas.build?.production?.env ?? {}) };

const isWindows = process.platform === 'win32';
const quote = (s) => (isWindows ? `"${s.replace(/"/g, '\\"')}"` : s);
const args = ['--yes', 'eas-cli@latest', 'update', '--channel', 'production', '--environment', 'production', '--message', quote(message)];

const result = spawnSync('npx', args, { stdio: 'inherit', env, shell: isWindows });
process.exit(result.status ?? 1);
