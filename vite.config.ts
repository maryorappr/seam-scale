import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  base: './',
  plugins: [
    react(),
    {
      name: 'development-refresh-csp',
      transformIndexHtml(html) {
        // Vite/React inject an inline refresh preamble during development only.
        return command === 'serve'
          ? html.replace(
              "script-src 'self'",
              "script-src 'self' 'unsafe-inline'",
            )
          : html
      },
    },
  ],
}))
