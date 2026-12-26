declare module 'zip-stream' {
  import { Readable, Transform } from 'node:stream';

  export default class ZipStream extends Transform {
    constructor(options?: { zlib?: { level: number } });
    entry(source: Buffer | Readable, data: { name: string; store?: boolean }, callback: (error?: Error) => void): void;
    finalize(): void;
  }
}
