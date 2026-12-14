import { useEffect, useRef, useState } from 'react'
import type { ExportDocument } from '../lib/export'
import './PdfPreview.css'

type Props = {
  document: ExportDocument
  excluded: string[]
  skippedBlank: number
  busy: boolean
  error: string
  onExclude: (key: string, excluded: boolean) => void
  onSave: () => void
  onClose: () => void
}

export function PdfPreview({
  document,
  excluded,
  skippedBlank,
  busy,
  error,
  onExclude,
  onSave,
  onClose,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const [rendered, setRendered] = useState<{
    bytes: Uint8Array
    index: number
  } | null>(null)
  const [renderError, setRenderError] = useState('')
  const currentIndex = Math.min(index, document.pages.length - 1)
  const page = document.pages[currentIndex]
  const rendering =
    !renderError &&
    (rendered?.bytes !== document.bytes || rendered.index !== currentIndex)
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])
  useEffect(() => {
    let active = true
    let destroy: (() => Promise<void>) | undefined
    const target = window.document.createElement('canvas')
    async function render() {
      const { renderExportPage } = await import('../lib/pdf-preview')
      if (!active) return
      setRenderError('')
      try {
        destroy = await renderExportPage(
          document.bytes,
          currentIndex + 1,
          target,
          Math.max(180, (stage.current?.clientWidth ?? 600) - 48),
          Math.max(240, (stage.current?.clientHeight ?? 650) - 48),
        )
        if (active && canvas.current) {
          canvas.current.width = target.width
          canvas.current.height = target.height
          canvas.current.style.width = target.style.width
          canvas.current.style.height = target.style.height
          canvas.current.getContext('2d')!.drawImage(target, 0, 0)
          setRendered({ bytes: document.bytes, index: currentIndex })
        }
      } catch (e) {
        if (active)
          setRenderError(
            e instanceof Error ? e.message : 'Could not render this page.',
          )
      } finally {
        await destroy?.()
      }
    }
    void render()
    return () => {
      active = false
      void destroy?.()
    }
  }, [document.bytes, currentIndex])
  return (
    <dialog
      ref={dialog}
      className="pdf-preview"
      aria-labelledby="pdf-preview-title"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) onClose()
      }}
    >
      <header className="pdf-preview-heading">
        <div>
          <h2 id="pdf-preview-title">Preview your printable PDF</h2>
          <p>
            {document.pages.length} pages · This is the exact PDF that will be
            saved.
            {skippedBlank
              ? ` ${skippedBlank} blank pattern sheets skipped.`
              : ''}
          </p>
        </div>
        <button
          aria-label="Close PDF preview"
          disabled={busy}
          onClick={onClose}
        >
          ×
        </button>
      </header>
      <div className="pdf-preview-body">
        <aside className="pdf-page-list" aria-label="Exported PDF pages">
          {document.pages.map((item, i) => (
            <button
              key={`${item.kind}:${item.key ?? i}`}
              className={i === currentIndex ? 'active' : ''}
              onClick={() => setIndex(i)}
            >
              <span>{i + 1}</span>
              {item.title}
            </button>
          ))}
          {excluded.length > 0 && (
            <div className="excluded-sheets">
              <strong>Excluded sheets</strong>
              {excluded.map((key) => (
                <button
                  key={key}
                  disabled={busy}
                  onClick={() => onExclude(key, false)}
                >
                  Restore pattern {Number(key.split(':')[0]) + 1} /{' '}
                  {key.split(':')[1]}
                </button>
              ))}
            </div>
          )}
        </aside>
        <div className="pdf-page-stage" ref={stage}>
          <canvas
            ref={canvas}
            aria-label={`PDF page ${currentIndex + 1}: ${page.title}`}
          />
          {rendering && <span className="pdf-rendering">Rendering page…</span>}
        </div>
      </div>
      {(error || renderError) && (
        <p className="error" role="alert">
          {error || renderError}
        </p>
      )}
      <footer className="pdf-preview-footer">
        <div>
          <button
            aria-label="Previous PDF page"
            disabled={currentIndex === 0}
            onClick={() => setIndex(currentIndex - 1)}
          >
            ←
          </button>
          <label htmlFor="pdf-page-number">Page</label>
          <select
            id="pdf-page-number"
            value={currentIndex}
            onChange={(e) => setIndex(Number(e.target.value))}
          >
            {document.pages.map((item, i) => (
              <option value={i} key={i}>
                {i + 1} / {document.pages.length} · {item.title}
              </option>
            ))}
          </select>
          <button
            aria-label="Next PDF page"
            disabled={currentIndex === document.pages.length - 1}
            onClick={() => setIndex(currentIndex + 1)}
          >
            →
          </button>
        </div>
        <div>
          {page.key && (
            <button
              className="exclude-sheet"
              disabled={busy}
              onClick={() => onExclude(page.key!, true)}
            >
              Remove this sheet
            </button>
          )}
          <button
            className="save-preview"
            disabled={busy || rendering || !!renderError}
            onClick={onSave}
          >
            {busy ? 'Preparing…' : 'Save this PDF'}
          </button>
        </div>
      </footer>
    </dialog>
  )
}
