const fs = require('node:fs/promises')
const path = require('node:path')

const MAX_INPUT_BYTES = 25 * 1024 * 1024
const MAX_OUTPUT_BYTES = 100 * 1024 * 1024

function pdfBytes(value, maxBytes) {
  if (
    !(value instanceof Uint8Array) ||
    value.byteLength < 5 ||
    value.byteLength > maxBytes
  ) {
    throw new Error(
      'The PDF is empty, invalid, or exceeds the file size limit.',
    )
  }
  if (Buffer.from(value.subarray(0, 5)).toString('ascii') !== '%PDF-') {
    throw new Error('Choose a valid PDF file.')
  }
  return value
}

async function readPdf(filePath) {
  if (path.extname(filePath).toLowerCase() !== '.pdf')
    throw new Error('Choose a PDF file.')
  const handle = await fs.open(filePath, 'r')
  try {
    const info = await handle.stat()
    if (!info.isFile() || info.size > MAX_INPUT_BYTES)
      throw new Error('Choose a PDF smaller than 25 MB.')
    const bytes = await handle.readFile()
    pdfBytes(bytes, MAX_INPUT_BYTES)
    return { name: path.basename(filePath), bytes: new Uint8Array(bytes) }
  } finally {
    await handle.close()
  }
}

module.exports = { MAX_INPUT_BYTES, MAX_OUTPUT_BYTES, pdfBytes, readPdf }
