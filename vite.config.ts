import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({ plugins: [react()], base: './', server: { port: 5173, strictPort: true }, build: { rolldownOptions: { input: { main: 'index.html', render: 'render.html' } } } });
