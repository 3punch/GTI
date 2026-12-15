import { packager } from '@electron/packager';

// Builds release/GTI-win32-x64/GTI.exe from the already-built dist/ folder.
const appPaths = await packager({
  dir: '.',
  name: 'GTI',
  appVersion: '1.0.0',
  platform: 'win32',
  arch: 'x64',
  out: 'release',
  overwrite: true,
  asar: true,
  ignore: [
    /^\/(src|tests|public|release|node_modules|scripts|shots|\.git)(\/|$)/,
    /^\/(vite\.config\.js|package-lock\.json|README\.md|index\.html|\.gitignore)$/,
    /^\/[^/]*\.png$/,
    /^\/electron\/smoke\.cjs$/,
  ],
});
console.log('Packaged app:', appPaths);
