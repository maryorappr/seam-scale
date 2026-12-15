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

async function readPattern(filePath, allowImages = true) {
  const ext = path.extname(filePath).toLowerCase()
  if (
    ext !== '.pdf' &&
    !(allowImages && ['.png', '.jpg', '.jpeg'].includes(ext))
  )
    throw new Error(
      allowImages ? 'Choose a PDF, PNG, or JPEG file.' : 'Choose a PDF file.',
    )
  const handle = await fs.open(filePath, 'r')
  try {
    const info = await handle.stat()
    if (!info.isFile() || info.size > MAX_INPUT_BYTES)
      throw new Error('Choose a pattern file smaller than 25 MB.')
    const bytes = await handle.readFile()
    if (ext === '.pdf') pdfBytes(bytes, MAX_INPUT_BYTES)
    else if (
      bytes.length > MAX_INPUT_BYTES ||
      (ext === '.png'
        ? !bytes
            .subarray(0, 8)
            .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
        : !bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255])))
    )
      throw new Error('Choose a valid PNG or JPEG smaller than 25 MB.')
    return { name: path.basename(filePath), bytes: new Uint8Array(bytes) }
  } finally {
    await handle.close()
  }
}

const readPdf = (filePath) => readPattern(filePath, false)
module.exports = {
  MAX_INPUT_BYTES,
  MAX_OUTPUT_BYTES,
  pdfBytes,
  readPdf,
  readPattern,
}
