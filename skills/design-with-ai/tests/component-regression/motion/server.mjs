import { createServer } from 'vite';

export default async function serve() {
  const server = await createServer({
    cacheDir: 'node_modules/.vite-motion',
    optimizeDeps: { entries: ['motion/index.html'] },
    server: { host: '127.0.0.1', port: 4174, strictPort: true, hmr: false },
  });
  await server.listen();
  return () => server.close();
}
