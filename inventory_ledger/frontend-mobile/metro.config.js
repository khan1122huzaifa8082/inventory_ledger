// metro.config.js
// Fix for: react-native-paper-dates 500 error on web.
//
// The package sets "react-native": "src/index" which Metro resolves for native
// (TypeScript source).  On the web platform, Metro picks the same field first,
// then falls back to resolving internal sub-paths from the TS source, which the
// Hermes web bundler cannot process.  This custom resolver intercepts the top-
// level package import on web and redirects it to the pre-built JS (lib/module).

const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

const PAPER_DATES_PKG = path.join(
  __dirname,
  'node_modules',
  'react-native-paper-dates'
);

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && moduleName === 'react-native-paper-dates') {
    // Point directly at the pre-built ESM bundle that Metro can parse.
    return {
      type: 'sourceFile',
      filePath: path.join(PAPER_DATES_PKG, 'lib', 'module', 'index.js'),
    };
  }
  // Fall back to Metro's default resolution for everything else.
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
