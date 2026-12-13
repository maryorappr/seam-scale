export {}

declare global {
  interface Window {
    stitchscale?: {
      platform: string
      openPdf: () => Promise<{ name: string; bytes: Uint8Array } | null>
      savePdf: (bytes: Uint8Array) => Promise<{ name: string } | null>
      onCommand: (callback: (command: 'open' | 'export') => void) => () => void
    }
  }
}
