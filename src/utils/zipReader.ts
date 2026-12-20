/**
 * Zero-dependency browser & Node ESM ZIP reader using Central Directory parsing
 * and the native Web Streams DecompressionStream("deflate-raw") API.
 * Used for parsing .docx, .xlsx, and .pptx archives directly in the browser.
 */

export interface ZipEntry {
  name: string;
  generalPurposeFlag: number;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

const textDecoder = new TextDecoder("utf-8", { fatal: false });
const MAX_INFLATED_ENTRY_BYTES = 50 * 1024 * 1024; // 50 MB safety cap against ZIP bombs

async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
  if (compressed.byteLength === 0) {
    return new Uint8Array(0);
  }
  if (typeof DecompressionStream === "undefined") {
    throw new Error("This browser does not support native ZIP decompression.");
  }
  const stream = new DecompressionStream("deflate-raw");
  const writer = stream.writable.getWriter();
  const safeCopy = new Uint8Array(compressed.byteLength);
  safeCopy.set(compressed);
  // Write and read concurrently so large streams (>64 KB) never hit backpressure deadlock.
  const writePromise = writer.write(safeCopy).then(() => writer.close());
  // Attach a no-op rejection handler upfront so early stream errors never emit unhandledrejection.
  void writePromise.catch(() => {});

  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let totalLen = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalLen += value.byteLength;
        if (totalLen > MAX_INFLATED_ENTRY_BYTES) {
          void reader.cancel().catch(() => {});
          throw new Error("Archive entry exceeds maximum safe decompressed size (50 MB).");
        }
        chunks.push(value);
      }
    }
    await writePromise;
  } catch (err) {
    void writePromise.catch(() => {});
    throw err;
  }
  const out = new Uint8Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

function findEndOfCentralDirectory(bytes: Uint8Array): number {
  const minPos = Math.max(0, bytes.length - 65557);
  let fallback = -1;
  for (let i = bytes.length - 22; i >= minPos; i--) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      const commentLen = bytes[i + 20] | (bytes[i + 21] << 8);
      if (i + 22 + commentLen === bytes.length) {
        return i;
      }
      if (fallback < 0) fallback = i;
    }
  }
  return fallback;
}

export class SimpleZipArchive {
  private readonly bytes: Uint8Array;
  private readonly view: DataView;
  private readonly entries = new Map<string, ZipEntry>();
  private readonly lowerEntries = new Map<string, ZipEntry>();

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.parseCentralDirectory();
  }

  private normalizePath(path: string): string {
    return path.replace(/\\/g, "/").replace(/^\/+/, "").replace(/^(?:\.\/)+/, "");
  }

  private lookup(path: string): ZipEntry | undefined {
    const norm = this.normalizePath(path);
    const direct = this.entries.get(norm) ?? this.lowerEntries.get(norm.toLowerCase());
    if (direct) return direct;
    if (norm.includes("%")) {
      try {
        const decoded = this.normalizePath(decodeURIComponent(norm));
        return this.entries.get(decoded) ?? this.lowerEntries.get(decoded.toLowerCase());
      } catch {
        return undefined;
      }
    }
    return undefined;
  }

  private parseCentralDirectory() {
    const eocdOffset = findEndOfCentralDirectory(this.bytes);
    if (eocdOffset < 0) {
      throw new Error("Invalid or corrupt archive file.");
    }
    const cdCount = this.view.getUint16(eocdOffset + 10, true);
    const cdSize = this.view.getUint32(eocdOffset + 12, true);
    const cdOffset = this.view.getUint32(eocdOffset + 16, true);
    const cdEnd = Math.min(this.bytes.length, cdOffset + cdSize);

    let pos = cdOffset;
    let count = 0;
    while (pos + 46 <= cdEnd && (cdCount === 0 || count < cdCount)) {
      const sig = this.view.getUint32(pos, true);
      if (sig !== 0x02014b50) break;

      const generalPurposeFlag = this.view.getUint16(pos + 8, true);
      const compressionMethod = this.view.getUint16(pos + 10, true);
      const compressedSize = this.view.getUint32(pos + 20, true);
      const uncompressedSize = this.view.getUint32(pos + 24, true);
      const fileNameLen = this.view.getUint16(pos + 28, true);
      const extraLen = this.view.getUint16(pos + 30, true);
      const commentLen = this.view.getUint16(pos + 32, true);
      const localHeaderOffset = this.view.getUint32(pos + 42, true);

      const nameBytes = this.bytes.subarray(pos + 46, pos + 46 + fileNameLen);
      const name = this.normalizePath(textDecoder.decode(nameBytes));

      const meta: ZipEntry = {
        name,
        generalPurposeFlag,
        compressionMethod,
        compressedSize,
        uncompressedSize,
        localHeaderOffset,
      };
      this.entries.set(name, meta);
      this.lowerEntries.set(name.toLowerCase(), meta);

      pos += 46 + fileNameLen + extraLen + commentLen;
      count++;
    }
  }

  listFiles(): string[] {
    return Array.from(this.entries.keys());
  }

  has(path: string): boolean {
    return Boolean(this.lookup(path));
  }

  async readBytes(path: string): Promise<Uint8Array | null> {
    const entry = this.lookup(path);
    if (!entry) return null;
    if ((entry.generalPurposeFlag & 0x0001) !== 0) {
      throw new Error(`Encrypted ZIP entry '${path}' is not supported.`);
    }

    const lh = entry.localHeaderOffset;
    if (lh + 30 > this.bytes.length) return null;
    if (this.view.getUint32(lh, true) !== 0x04034b50) return null;

    const lhNameLen = this.view.getUint16(lh + 26, true);
    const lhExtraLen = this.view.getUint16(lh + 28, true);
    const dataStart = lh + 30 + lhNameLen + lhExtraLen;
    const dataEnd = dataStart + entry.compressedSize;
    if (dataStart > this.bytes.length || dataEnd > this.bytes.length) return null;
    const rawSlice = this.bytes.subarray(dataStart, dataEnd);

    if (entry.compressionMethod === 0) {
      if (rawSlice.byteLength > MAX_INFLATED_ENTRY_BYTES) {
        throw new Error(`Archive entry '${path}' exceeds maximum safe size (50 MB).`);
      }
      return new Uint8Array(rawSlice);
    }
    if (entry.compressionMethod === 8) {
      if (entry.compressedSize === 0 || entry.uncompressedSize === 0) {
        return new Uint8Array(0);
      }
      return inflateRaw(rawSlice);
    }
    throw new Error(`Unsupported ZIP compression method ${entry.compressionMethod} for ${path}`);
  }

  async readText(path: string): Promise<string | null> {
    const data = await this.readBytes(path);
    if (!data) return null;
    return textDecoder.decode(data);
  }
}
