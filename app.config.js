// Everything about the app is in app.json. The web version on GitHub Pages lives in a folder of
// its site, and only that build says which one.
module.exports = ({ config }) =>
  process.env.WEB_BASE_URL
    ? { ...config, experiments: { ...config.experiments, baseUrl: process.env.WEB_BASE_URL } }
    : config;
