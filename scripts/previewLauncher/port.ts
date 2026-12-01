import { createServer } from 'node:net';

function availablePort(port: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen({ host: '127.0.0.1', port, exclusive: true }, () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        server.close(); reject(new Error('Unable to select a loopback port')); return;
      }
      server.close((error) => error ? reject(error) : resolve(address.port));
    });
  });
}

export async function selectPort(port: number, explicit: boolean): Promise<number> {
  try {
    return await availablePort(port);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw error;
    if (explicit) throw new Error(`Preview port ${port} is occupied; choose another --port`);
    return availablePort(0);
  }
}
