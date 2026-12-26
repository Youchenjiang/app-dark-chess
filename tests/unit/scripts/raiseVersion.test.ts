/**
 * One command raises the version everywhere, and every place agrees on it
 */

import fs from 'fs';
import os from 'os';
import path from 'path';

const { raise, raiseVersion } = require('../../../scripts/raise-version');
const root = path.join(__dirname, '../../..');
const FILES = ['version.json', 'package.json', 'package-lock.json', 'CHANGELOG.md'];
const read = (folder: string, name: string) => fs.readFileSync(path.join(folder, name), 'utf8');

describe('The version', () => {
  it('should be the same everywhere, and known to Android', () => {
    const { version, news } = JSON.parse(read(root, 'version.json'));
    expect(JSON.parse(read(root, 'package.json')).version).toBe(version);
    expect(JSON.parse(read(root, 'package-lock.json')).version).toBe(version);
    expect(read(root, 'CHANGELOG.md')).toContain(`\n## ${version} - `);
    expect(news.length).toBeGreaterThan(0);

    const config = require('../../../app.config.js')({ config: { android: { package: 'x' } } });
    const [big, middle, small] = version.split('.').map(Number);
    expect(config.version).toBe(version);
    expect(config.android).toEqual({
      package: 'x',
      versionCode: big * 10000 + middle * 100 + small,
    });
  });
});

describe('Raising it', () => {
  it('should start the smaller numbers again', () => {
    expect(raise('1.2.3', 'last')).toBe('1.2.4');
    expect(raise('1.2.3', 'middle')).toBe('1.3.0');
    expect(raise('1.2.3', 'first')).toBe('2.0.0');
    expect(() => raise('1.2.99', 'last')).toThrow('No room');
    expect(() => raise('1.2.3', 'minor')).toThrow('Say which number');
  });

  it('should change every place, and nothing when something is wrong', () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'version-'));
    FILES.forEach(name => fs.copyFileSync(path.join(root, name), path.join(folder, name)));
    const write = (lines: string[]) =>
      fs.writeFileSync(
        path.join(folder, 'CHANGELOG.md'),
        `# Changelog\n\n## Unreleased\n\n${lines.map(line => `- ${line}\n`).join('')}\nDetails\n`
      );

    [[], ['一', '二', '三', '四', '五'], ['長'.repeat(31)]].forEach(lines => {
      write(lines);
      const before = FILES.map(name => read(folder, name));
      expect(() => raiseVersion(folder, 'last', '2027-01-02')).toThrow();
      expect(FILES.map(name => read(folder, name))).toEqual(before);
    });

    write(['修好 $& 了']);
    const version = raiseVersion(folder, 'last', '2027-01-02');
    expect(JSON.parse(read(folder, 'version.json'))).toEqual({ version, news: ['修好 $& 了'] });
    expect(JSON.parse(read(folder, 'package.json')).version).toBe(version);
    expect(JSON.parse(read(folder, 'package-lock.json')).version).toBe(version);
    expect(read(folder, 'CHANGELOG.md')).toContain(
      `## Unreleased\n\n## ${version} - 2027-01-02\n\n- 修好 $& 了\n\nDetails\n`
    );
    fs.rmSync(folder, { recursive: true });
  });
});
