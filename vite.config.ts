import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { localApi } from './server/vite-api-plugin.js';

export default defineConfig(({ mode }) => {
  // '' = load every variable, not just VITE_*. These stay on the server side.
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''));
  return { plugins: [react(), localApi()] };
});
