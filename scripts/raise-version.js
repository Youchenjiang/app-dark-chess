/**
 * Raises the version everywhere at once, with what is new in it for the people who play:
 *
 *   node scripts/raise-version.js middle "多了五種棋" "玩法改成圖卡"
 *
 *   first   the app becomes something else
 *   middle  the app can do something it could not do before
 *   last    something it could do works better, or works again
 *
 * The lines, one to three, are shown in the settings and on the release page.
 */

const fs = require('fs');
const path = require('path');

const PLACES = ['first', 'middle', 'last'];
const MAX_LINE = 30;

function raise(version, place) {
  const parts = version.split('.').map(Number);
  const index = PLACES.indexOf(place);
  if (index < 0) throw new Error(`Say which number: ${PLACES.join(', ')}`);
  const raised = parts.map((part, i) => (i < index ? part : i === index ? part + 1 : 0));
  // Two digits each in Android's own number
  if (raised.slice(1).some(part => part > 99)) throw new Error(`No room for ${raised.join('.')}`);
  return raised.join('.');
}

function raiseVersion(root, place, news, today) {
  const file = name => path.join(root, name);
  const read = name => JSON.parse(fs.readFileSync(file(name), 'utf8'));
  const write = (name, data) => fs.writeFileSync(file(name), `${JSON.stringify(data, null, 2)}\n`);

  if (news.length < 1 || news.length > 3) throw new Error('Say what is new in one to three lines');
  const long = news.find(line => [...line].length > MAX_LINE);
  if (long) throw new Error(`Longer than ${MAX_LINE} characters: ${long}`);
  const version = raise(read('version.json').version, place);

  const changelog = fs.readFileSync(file('CHANGELOG.md'), 'utf8');
  const heading = '## Unreleased\n';
  if (!changelog.includes(heading)) throw new Error('No "Unreleased" part in CHANGELOG.md');
  const lines = news.map(line => `- ${line}`).join('\n');

  write('version.json', { version, news });
  write('package.json', { ...read('package.json'), version });
  const lock = read('package-lock.json');
  lock.packages[''].version = version;
  write('package-lock.json', { ...lock, version });
  fs.writeFileSync(
    file('CHANGELOG.md'),
    changelog.replace(heading, () => `${heading}\n## ${version} - ${today}\n\n${lines}\n`)
  );
  return version;
}

module.exports = { raise, raiseVersion };

if (require.main === module) {
  const [place, ...news] = process.argv.slice(2);
  const today = new Date().toISOString().slice(0, 10);
  console.log(raiseVersion(path.join(__dirname, '..'), place, news, today));
}
