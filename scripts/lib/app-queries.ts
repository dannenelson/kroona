/// <reference types="node" />
// lib/db/queries i Node (brief 95–96): samma frågor som appen, som anon.
// lib/db läser lib/supabase (AsyncStorage); här styrs den till en anon-klient
// (scripts/stubs/supabase.ts).
import './node-hooks';
import Module from 'node:module';
import path from 'node:path';

type Internals = { _resolveFilename: (request: string, parent: { filename?: string } | undefined, ...rest: unknown[]) => string };
const internals = Module as unknown as Internals;
const resolve = internals._resolveFilename;
internals._resolveFilename = function (request, parent, ...rest) {
  if (request === '../supabase' && parent?.filename?.includes(`${path.sep}lib${path.sep}db${path.sep}`)) {
    return path.join(__dirname, '..', 'stubs', 'supabase.ts');
  }
  return resolve.call(this, request, parent, ...rest);
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
export const queries = require('../../lib/db/queries') as typeof import('../../lib/db/queries');
