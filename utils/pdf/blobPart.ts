// TypeScript's DOM lib only accepts ArrayBuffer-backed views as Blob parts.
// Copying the exact byte range satisfies that without changing the data.
export const toBlobPart = (data: Uint8Array): ArrayBuffer =>
  data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer
