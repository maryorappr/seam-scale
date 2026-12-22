const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const {
  readPdf,
  pdfBytes,
  pieceSvgText,
  MAX_INPUT_BYTES,
} = require('./files.cjs')

test('native file reading returns bytes and a basename, without exposing source paths', async () => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'seam-and-scale-files-'))
  try {
    const filename = path.join(temp, 'pattern.pdf')
    await fs.writeFile(filename, '%PDF-1.7\nfixture')
    const result = await readPdf(filename)
    assert.equal(result.name, 'pattern.pdf')
    assert.equal(Buffer.from(result.bytes).toString(), '%PDF-1.7\nfixture')
    assert.deepEqual(Object.keys(result).sort(), ['bytes', 'name'])
    await fs.writeFile(path.join(temp, 'invalid.pdf'), 'not a PDF')
    await assert.rejects(readPdf(path.join(temp, 'invalid.pdf')), /valid PDF/)
    await assert.rejects(
      readPdf(path.join(temp, 'pattern.txt')),
      /Choose a PDF/,
    )
    const big = await fs.open(path.join(temp, 'large.pdf'), 'w')
    await big.truncate(MAX_INPUT_BYTES + 1)
    await big.close()
    await assert.rejects(readPdf(path.join(temp, 'large.pdf')), /25 MB/)
  } finally {
    await fs.rm(temp, { recursive: true, force: true })
  }
})

test('save validation refuses invalid, oversized, and nonbinary payloads', () => {
  assert.throws(() => pdfBytes('file contents', 100), /invalid/)
  assert.throws(
    () => pdfBytes(Uint8Array.from([1, 2, 3, 4, 5]), 100),
    /valid PDF/,
  )
  assert.throws(() => pdfBytes(Buffer.from('%PDF-1.7'), 6), /limit/)
  const good = Buffer.from('%PDF-1.7')
  assert.equal(pdfBytes(good, 100), good)
})
test('SVG save payloads are limited to generated paths and layer groups', () => {
  const cut =
    '<svg xmlns="http://www.w3.org/2000/svg" width="10mm" height="5mm" viewBox="0 0 10 5">\n' +
    '<g id="outline" fill="#151515" stroke="none">\n<path d="M 0 0 L 10 0 L 10 5 L 0 5 Z"/>\n</g>\n</svg>\n'
  assert.equal(pieceSvgText(cut), cut)
  assert.throws(
    () => pieceSvgText(cut.replace('</svg>', '<script>void(0)</script></svg>')),
    /traced-piece SVG/,
  )
  assert.throws(
    () => pieceSvgText(cut.replace('0 0 10 5', '0 0 100 5')),
    /traced-piece SVG/,
  )
})
