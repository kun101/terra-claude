import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import zlib from 'node:zlib';

const brotli = promisify(zlib.brotliCompress);
const gzip = promisify(zlib.gzip);

const COMPRESSIBLE = /^(?:text\/|application\/(?:json|javascript|manifest\+json)|image\/svg\+xml|font\/ttf)/;
const MIN_COMPRESS_BYTES = 512;
// Good enough to answer the first request within a few milliseconds.
export const FAST_QUALITY = 5;

const compressors = {
  br: (body, quality) =>
    brotli(body, {
      params: {
        [zlib.constants.BROTLI_PARAM_QUALITY]: quality,
        [zlib.constants.BROTLI_PARAM_SIZE_HINT]: body.length,
      },
    }),
  gzip: (body, quality) => gzip(body, { level: Math.min(quality, 9) }),
};

// Best-quality compression takes up to a second per body, so it runs one body at a time and never delays a response.
let improvements = Promise.resolve();

/**
 * An immutable in-memory response body with an ETag. Compressed variants are produced off the main thread the first
 * time a client asks for them (or by `warm()`), then reused for every later request. The first one is made quickly and
 * replaced by a smaller one in the background.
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
    this.improving = { br: null, gzip: null };
    this.headers = new Map();
  }

  /** Returns the compressed buffer when ready, otherwise a promise for it. */
  encoded(encoding) {
    if (this.variants[encoding]) return this.variants[encoding];
    this.pending[encoding] ??= compressors[encoding](this.identity, FAST_QUALITY).then((buffer) => {
      this.variants[encoding] ??= buffer;
      if (this.quality > FAST_QUALITY) this.improve(encoding).catch(() => {});
      return this.variants[encoding];
    });
    return this.pending[encoding];
  }

  improve(encoding) {
    this.improving[encoding] ??= improvements = improvements
      .catch(() => {})
      .then(() => compressors[encoding](this.identity, this.quality))
      .then((buffer) => {
        this.variants[encoding] = buffer;
        this.headers.delete(encoding);
      });
    return this.improving[encoding];
  }

  /** Resolves once the best variant for current browsers is there. */
  async warm() {
    if (this.compressible) await this.improve('br');
  }

  headersFor(encoding, length) {
    const cached = this.headers.get(encoding);
    if (cached && cached['Content-Length'] === length) return cached;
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
    // Weak, because the compressed bytes behind it may be replaced by smaller ones.
    return encoding === 'identity' ? `"${this.hash}"` : `W/"${this.hash}-${encoding}"`;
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
