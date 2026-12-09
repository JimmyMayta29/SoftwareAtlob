declare module 'busboy' {
  import type { IncomingHttpHeaders } from 'node:http';
  import type { Readable, Writable } from 'node:stream';

  interface Multipart extends Writable {
    on(event: 'file', listener: (nombre: string, archivo: Readable) => void): this;
    on(event: 'field', listener: (nombre: string, valor: string, info: { nameTruncated: boolean; valueTruncated: boolean }) => void): this;
    on(event: 'filesLimit' | 'fieldsLimit' | 'partsLimit', listener: () => void): this;
    on(event: 'close', listener: () => void): this;
    on(event: 'error', listener: (error: Error) => void): this;
  }

  export default function busboy(opts: {
    headers: IncomingHttpHeaders;
    limits: { files: number; fileSize: number; fields: number; fieldSize: number; parts: number };
  }): Multipart;
}
