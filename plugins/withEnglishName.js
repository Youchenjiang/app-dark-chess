/**
 * Config plugin: a second app name for Android phones set to English
 *
 * Expo SDK 51 translates the name on iOS only. Android looks in values-en first when the phone
 * is in English, and shows `name` from app.json in every other language.
 */

const fs = require('fs');
const path = require('path');
const { withDangerousMod, withSettingsGradle } = require('expo/config-plugins');

/** Build tools are safest with a project name in plain letters; nobody sees this one */
const withPlainProjectName = (config, name) =>
  withSettingsGradle(config, mod => {
    mod.modResults.contents = mod.modResults.contents.replace(
      /rootProject\.name = .*/,
      `rootProject.name = '${name}'`
    );
    return mod;
  });

module.exports = (config, { name }) =>
  withDangerousMod(withPlainProjectName(config, name), [
    'android',
    mod => {
      const folder = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/values-en');
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(
        path.join(folder, 'strings.xml'),
        `<resources>\n  <string name="app_name">${name}</string>\n</resources>\n`
      );
      return mod;
    },
  ]);
