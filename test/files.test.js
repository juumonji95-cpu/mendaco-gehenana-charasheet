// js/app/ のファイルは同じ変数を共有するので、名前の重なりと、index.html への書き忘れを確かめる
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'js', 'app');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.js'));

test('js/app のファイルは、全部 index.html で読み込まれ、start.js が最後', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const listed = [...html.matchAll(/<script src="js\/app\/([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual([...listed].sort(), [...files].sort());
  assert.equal(listed.at(-1), 'start.js');
});

test('js/app のファイルをつなげても、同じ名前の宣言が重ならない', () => {
  const all = files.map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  assert.doesNotThrow(() => new Function(all)); // const・let の重なりは、読み込むだけで誤りになる
  const fns = [...all.matchAll(/^(?:async )?function (\w+)/gm)].map(m => m[1]);
  assert.deepEqual(fns.filter((n, i) => fns.indexOf(n) !== i), []);
});
