import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  // Served from https://jselkirk.github.io/cs571WebDevProject/ on GitHub Pages,
  // so asset URLs must be prefixed with the repo name.
  base: '/cs571WebDevProject/',
  plugins: [react()],
})
