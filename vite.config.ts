import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base relativa: la app funciona igual en localhost y en GitHub Pages (subcarpeta /inkair/).
export default defineConfig({
  base: './',
  plugins: [react()],
})
