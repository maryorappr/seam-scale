const fs = require('node:fs/promises')
const path = require('node:path')

const MAX_INPUT_BYTES = 25 * 1024 * 1024
const MAX_OUTPUT_BYTES = 100 * 1024 * 1024
const decimal = '\\d{1,8}(?:\\.\\d{1,9})?'
const pair = `${decimal} ${decimal}`
const header = new RegExp(
  `^<svg xmlns="http://www\\.w3\\.org/2000/svg" width="(${decimal})mm" height="(${decimal})mm" viewBox="0 0 \\1 \\2">$`,
)
const group =
  /^<g id="outline" fill="#[0-9a-f]{6}" stroke="none">$|^<g id="(?:seam|markings)" fill="none" stroke="#[0-9a-f]{6}" stroke-width="0\.1">$/
const stroke = new RegExp(`^M ${pair}(?: L ${pair})+(?: Z)?$`)

function generatedSvg(value) {
  const lines = value.trimEnd().split('\n')
  if (!header.test(lines.shift()) || lines.pop() !== '</svg>') return false
  let open = false,
    count = 0
  for (const line of lines) {
    if (!open && group.test(line)) open = true
    else if (open && line === '</g>') open = false
    else if (open && line.startsWith('<path d="') && line.endsWith('"/>')) {
      const paths = line.slice(9, -3).split(/ (?=M )/)
      if (paths.length > 64 || paths.some((path) => !stroke.test(path)))
        return false
      count++
    } else return false
  }
  return !open && count > 0 && count <= 5000
}

function pieceSvgText(value) {
  // Accept only numeric paths and the three generated layer groups.
  if (
    typeof value !== 'string' ||
    value.length > 16 * 1024 * 1024 ||
    !generatedSvg(value)
  )
    throw new Error('Choose a valid traced-piece SVG.')
  return value
}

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
  pieceSvgText,
  readPdf,
  readPattern,
}
