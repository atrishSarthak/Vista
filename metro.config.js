const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

// Apply NativeWind transforms first, then override resolver settings
// so withNativeWind cannot re-enable the broken exports resolver.
const nativeWindConfig = withNativeWind(config, { input: './global.css' });

// Metro's unstable_enablePackageExports resolver incorrectly reports
// files as missing even though they exist on disk (Metro bug with
// certain package.json "exports" shapes). Disabling it makes Metro
// fall back to the `main` field which resolves correctly.
nativeWindConfig.resolver.unstable_enablePackageExports = false;

module.exports = nativeWindConfig;
