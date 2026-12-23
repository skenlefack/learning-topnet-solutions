// ============================================================================
// Signs release builds with the Google Play upload key. The key and its
// passwords never enter the repository: they are read from the TOPNET_UPLOAD_*
// properties of ~/.gradle/gradle.properties (see README, "Build Android").
// Without them a release build falls back to the debug key, which Google Play
// refuses: fine for a local test, never uploadable.
// ============================================================================
const { withAppBuildGradle } = require('expo/config-plugins');

const RELEASE_CONFIG = `
        release {
            if (project.hasProperty('TOPNET_UPLOAD_STORE_FILE')) {
                storeFile file(TOPNET_UPLOAD_STORE_FILE)
                storePassword TOPNET_UPLOAD_STORE_PASSWORD
                keyAlias TOPNET_UPLOAD_KEY_ALIAS
                keyPassword TOPNET_UPLOAD_KEY_PASSWORD
            }
        }`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let gradle = cfg.modResults.contents;
    if (gradle.includes('TOPNET_UPLOAD_STORE_FILE')) return cfg;

    const debugConfig = /(signingConfigs \{\s*debug \{[^}]*\})/;
    const releaseUsesDebug = /(release \{[^}]*?)signingConfig signingConfigs\.debug/;
    if (!debugConfig.test(gradle) || !releaseUsesDebug.test(gradle)) {
      throw new Error('with-release-signing: android/app/build.gradle no longer has the expected layout');
    }
    gradle = gradle.replace(debugConfig, `$1${RELEASE_CONFIG}`);
    gradle = gradle.replace(
      releaseUsesDebug,
      "$1signingConfig project.hasProperty('TOPNET_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug"
    );
    cfg.modResults.contents = gradle;
    return cfg;
  });
};
