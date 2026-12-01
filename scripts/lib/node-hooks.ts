/// <reference types="node" />
// Gör så att data/*.ts kan läsas i Node (brief 86). Importeras först i skripten.
// - require av bilder och SVG ger filens absoluta sökväg (Metro ger ett id).
// - 'react-native' ersätts av scripts/stubs/react-native.js.
import Module from 'node:module';
import path from 'node:path';

type LoadedModule = { exports: unknown };
type ModuleInternals = {
  _extensions: Record<string, (m: LoadedModule, filename: string) => void>;
  _resolveFilename: (request: string, ...rest: unknown[]) => string;
};

const internals = Module as unknown as ModuleInternals;

for (const ext of ['.jpeg', '.jpg', '.png', '.webp', '.svg']) {
  internals._extensions[ext] = (m, filename) => {
    m.exports = filename;
  };
}

const resolve = internals._resolveFilename;
internals._resolveFilename = function (request: string, ...rest: unknown[]) {
  if (request === 'react-native') return path.join(__dirname, '..', 'stubs', 'react-native.js');
  return resolve.call(this, request, ...rest);
};
