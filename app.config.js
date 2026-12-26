// Everything about the app is in app.json, apart from its version, which is in version.json.
// The web version on GitHub Pages lives in a folder of its site, and only that build says which.
const { version } = require('./version.json');

/** Android only installs a file over one with a lower or equal number: 10203 for 1.2.3 */
const [big, middle, small] = version.split('.').map(Number);
const versionCode = big * 10000 + middle * 100 + small;

module.exports = ({ config }) => ({
  ...config,
  version,
  android: { ...config.android, versionCode },
  ...(process.env.WEB_BASE_URL && {
    experiments: { ...config.experiments, baseUrl: process.env.WEB_BASE_URL },
  }),
});
