import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import zlib from 'node:zlib';

const brotli = promisify(zlib.brotliCompress);
const gzip = promisify(zlib.gzip);

const COMPRESSIBLE = /^(?:text\/|application\/(?:json|javascript|manifest\+json)|image\/svg\+xml|font\/ttf)/;
const MIN_COMPRESS_BYTES = 512;

/**
 * An immutable in-memory response body with a strong ETag. Compressed variants are produced off the main
 * thread the first time a client asks for them (or by `warm()`), then reused for every later request.
 */
export class CachedBody {
  constructor(body, { type, cacheControl, quality = 11 }) {
    this.identity = Buffer.isBuffer(body) ? body : Buffer.from(body);
    this.type = type;
    this.cacheControl = cacheControl;
    this.quality = quality;
    this.compressible = COMPRESSIBLE.test(type) && this.identity.length >= MIN_COMPRESS_BYTES;
    this.hash = createHash('sha1').update(this.identity).digest('base64url').slice(0, 20);
    this.variants = { br: null, gzip: null };
    this.pending = { br: null, gzip: null };
    this.headers = new Map();
  }

  /** Returns the compressed buffer when ready, otherwise a promise for it. */
  encoded(encoding) {
    if (this.variants[encoding]) return this.variants[encoding];
    if (!this.pending[encoding]) {
      const job =
        encoding === 'br'
          ? brotli(this.identity, {
              params: {
                [zlib.constants.BROTLI_PARAM_QUALITY]: this.quality,
                [zlib.constants.BROTLI_PARAM_SIZE_HINT]: this.identity.length,
              },
            })
          : gzip(this.identity, { level: this.quality >= 9 ? 9 : 6 });
      this.pending[encoding] = job.then((buffer) => {
        this.variants[encoding] = buffer;
        this.pending[encoding] = null;
        return buffer;
      });
    }
    return this.pending[encoding];
  }

  async warm() {
    if (this.compressible) await this.encoded('br');
  }

  headersFor(encoding, length) {
    const cached = this.headers.get(encoding);
    if (cached) return cached;
    const headers = {
      'Content-Type': this.type,
      'Content-Length': length,
      'Cache-Control': this.cacheControl,
      ETag: this.etag(encoding),
    };
    if (this.compressible) headers.Vary = 'Accept-Encoding';
    if (encoding !== 'identity') headers['Content-Encoding'] = encoding;
    this.headers.set(encoding, headers);
    return headers;
  }

  etag(encoding) {
    return encoding === 'identity' ? `"${this.hash}"` : `"${this.hash}-${encoding}"`;
  }
}

function acceptedEncoding(header) {
  if (!header) return 'identity';
  let best = 'identity';
  for (const part of header.split(',')) {
    const [name, ...params] = part.trim().toLowerCase().split(';');
    if (params.some((param) => /^\s*q=0(?:\.0*)?\s*$/.test(param))) continue;
    if (name === 'br') return 'br';
    if (name === 'gzip') best = 'gzip';
  }
  return best;
}

function write(req, res, entry, status, encoding, buffer) {
  const headers = entry.headersFor(encoding, buffer.length);
  const match = req.headers['if-none-match'];
  // Any variant's validator proves the client already holds this exact content.
  if (status === 200 && match && match.includes(entry.hash)) {
    const notModified = { 'Cache-Control': headers['Cache-Control'], ETag: headers.ETag };
    if (headers.Vary) notModified.Vary = headers.Vary;
    res.writeHead(304, notModified);
    res.end();
    return;
  }
  res.writeHead(status, headers);
  if (req.method === 'HEAD') res.end();
  else res.end(buffer);
}

export function sendCached(req, res, entry, status = 200) {
  const encoding = entry.compressible ? acceptedEncoding(req.headers['accept-encoding']) : 'identity';
  if (encoding === 'identity') {
    write(req, res, entry, status, encoding, entry.identity);
    return;
  }
  const encoded = entry.encoded(encoding);
  if (Buffer.isBuffer(encoded)) {
    write(req, res, entry, status, encoding, encoded);
    return;
  }
  encoded.then(
    (buffer) => write(req, res, entry, status, encoding, buffer),
    () => write(req, res, entry, status, 'identity', entry.identity),
  );
}
