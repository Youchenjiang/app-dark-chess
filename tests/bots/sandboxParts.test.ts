/** Everything the sandbox runs has to fit into texts, made without any extra package */

const { build } = require('../../scripts/build-sandbox') as { build: () => string };

it('should put the rules and computers into texts that stand on their own', () => {
  const text = build();
  const read = (key: string): string =>
    JSON.parse(new RegExp(`^  ${key}: (".*"),$`, 'm').exec(text)![1]);
  for (const key of ['program', 'referee', 'frame']) {
    expect(read(key)).not.toMatch(/require\("/);
    expect(() => new Function(read(key))).not.toThrow();
  }
  // Drawing the boards takes React, which has no business in there
  expect(text).not.toContain('react');
});
