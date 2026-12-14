import { useCallback, useEffect, useRef, useState } from 'react'
import type { ExportDocument } from '../lib/export'
import './PdfPreview.css'

function PdfSheet({
  bytes,
  index,
  title,
  width,
  root,
  onReady,
}: {
  bytes: Uint8Array
  index: number
  title: string
  width: number
  root: React.RefObject<HTMLDivElement | null>
  onReady: (bytes: Uint8Array, index: number, error?: string) => void
}) {
  const sheet = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [visible, setVisible] = useState(false)
  const [height, setHeight] = useState(width * 1.294)
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { root: root.current, rootMargin: '300px' },
    )
    observer.observe(sheet.current!)
    return () => observer.disconnect()
  }, [root])
  useEffect(() => {
    if (!visible) {
      if (canvas.current) {
        canvas.current.width = 0
        canvas.current.height = 0
      }
      return
    }
    let active = true
    const target = window.document.createElement('canvas')
    void (async () => {
      try {
        const { renderExportPage } = await import('../lib/pdf-preview')
        if (!active) return
        const destroy = await renderExportPage(
          bytes,
          index + 1,
          target,
          width,
          Infinity,
        )
        try {
          if (active && canvas.current) {
            canvas.current.width = target.width
            canvas.current.height = target.height
            canvas.current.style.width = target.style.width
            canvas.current.style.height = target.style.height
            canvas.current.getContext('2d')!.drawImage(target, 0, 0)
            setHeight(parseFloat(target.style.height))
            onReady(bytes, index)
          }
        } finally {
          await destroy()
        }
      } catch (error) {
        if (active)
          onReady(
            bytes,
            index,
            error instanceof Error
              ? error.message
              : 'Could not render PDF page.',
          )
      }
    })()
    return () => {
      active = false
    }
  }, [bytes, index, width, visible, onReady])
  return (
    <div
      ref={sheet}
      className="pdf-sheet"
      data-page-index={index}
      style={{ width, minHeight: height }}
    >
      <canvas ref={canvas} aria-label={`PDF page ${index + 1}: ${title}`} />
    </div>
  )
}

type Props = {
  document: ExportDocument
  excluded: string[]
  skippedBlank: number
  busy: boolean
  error: string
  onExclude: (key: string, excluded: boolean) => void
  onPrint?: () => void
  onSave: (sheetIndex?: number) => Promise<boolean>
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
  onPrint,
  onClose,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState('fit')
  const [stageWidth, setStageWidth] = useState(650)
  const [index, setIndex] = useState(0)
  const [rendered, setRendered] = useState<{
    bytes: Uint8Array
    indices: number[]
  } | null>(null)
  const [renderError, setRenderError] = useState('')
  const [sheetSaved, setSheetSaved] = useState('')
  const currentIndex = Math.min(index, document.pages.length - 1)
  const page = document.pages[currentIndex]
  const rendering =
    !renderError &&
    (rendered?.bytes !== document.bytes ||
      !rendered.indices.includes(currentIndex))
  const onReady = useCallback(
    (bytes: Uint8Array, index: number, error?: string) => {
      if (error) {
        setRenderError(error)
        return
      }
      setRenderError('')
      setRendered((previous) => ({
        bytes,
        indices:
          previous?.bytes === bytes
            ? [...new Set([...previous.indices, index])]
            : [index],
      }))
    },
    [],
  )
  function goTo(next: number) {
    setIndex(next)
    const node = stage.current?.querySelector<HTMLElement>(
      `[data-page-index="${next}"]`,
    )
    if (node && stage.current) stage.current.scrollTop = node.offsetTop - 24
  }
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setStageWidth(entry.contentRect.width),
    )
    observer.observe(stage.current!)
    return () => observer.disconnect()
  }, [])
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
            {document.pages.length} pages · Print at Actual Size using the
            matching paper size.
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
              onClick={() => goTo(i)}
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
        <div
          className="pdf-page-stage"
          ref={stage}
          tabIndex={0}
          aria-label="Scrollable PDF preview"
          onScroll={() => {
            const container = stage.current!
            const sheets = Array.from(
              container.querySelectorAll<HTMLElement>('.pdf-sheet'),
            )
            const nearest = sheets.reduce(
              (best, item) =>
                Math.abs(item.offsetTop - container.scrollTop - 24) <
                Math.abs(best.offsetTop - container.scrollTop - 24)
                  ? item
                  : best,
              sheets[0],
            )
            if (nearest) setIndex(Number(nearest.dataset.pageIndex))
          }}
        >
          <div className="pdf-stack">
            {document.pages.map((item, i) => (
              <PdfSheet
                key={`${i}:${item.key ?? item.kind}`}
                bytes={document.bytes}
                index={i}
                title={item.title}
                width={
                  zoom === 'fit' ? Math.max(180, stageWidth - 48) : Number(zoom)
                }
                root={stage}
                onReady={onReady}
              />
            ))}
          </div>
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
            onClick={() => goTo(currentIndex - 1)}
          >
            ←
          </button>
          <label htmlFor="pdf-page-number">Page</label>
          <select
            id="pdf-page-number"
            value={currentIndex}
            onChange={(e) => goTo(Number(e.target.value))}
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
            onClick={() => goTo(currentIndex + 1)}
          >
            →
          </button>
        </div>
        <div>
          <label htmlFor="pdf-zoom">View</label>
          <select
            id="pdf-zoom"
            value={zoom}
            onChange={(e) => setZoom(e.target.value)}
          >
            <option value="fit">Fit width</option>
            <option value="816">Large</option>
            <option value="1224">Larger</option>
            <option value="1632">200%</option>
            <option value="2448">300%</option>
            <option value="3264">400%</option>
          </select>
          {rendering && <span>Rendering…</span>}
          {page.key && (
            <button
              className="exclude-sheet"
              disabled={busy}
              onClick={() => onExclude(page.key!, true)}
            >
              Remove this sheet
            </button>
          )}
        </div>
        <div>
          <span role="status">{sheetSaved}</span>
          {page.kind === 'tile' && (
            <button
              className="save-sheet"
              disabled={busy || rendering || !!renderError}
              onClick={async () => {
                setSheetSaved('')
                if (await onSave(currentIndex))
                  setSheetSaved('Saved ' + page.title)
              }}
            >
              Save this sheet
            </button>
          )}
          {onPrint && (
            <button
              className="print-preview"
              disabled={busy || rendering || !!renderError}
              onClick={onPrint}
            >
              Print…
            </button>
          )}
          <button
            className="save-preview"
            disabled={busy || rendering || !!renderError}
            onClick={() => void onSave()}
          >
            {busy ? 'Preparing…' : 'Save full PDF'}
          </button>
        </div>
      </footer>
    </dialog>
  )
}
