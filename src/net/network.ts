/**
 * Opening and finding connections, on the phone or in Node: both offer the same functions
 */

import type { RawSocket } from './peer';

interface RawServer {
  on(event: string, listener: (...args: any[]) => void): unknown;
  listen(options: { port: number; host: string }, listener: () => void): unknown;
  close(): unknown;
}

export interface SocketLibrary {
  createServer(listener: (socket: any) => void): RawServer;
  createConnection(options: any, listener: () => void): RawSocket;
}

export interface Network {
  /** Rejects when the port cannot be used */
  listen(port: number, onSocket: (socket: RawSocket) => void): Promise<{ close: () => void }>;
  /** Rejects when nobody answers */
  connect(host: string, port: number): Promise<RawSocket>;
  /** This phone's address on the Wi-Fi, or null when it has none */
  ownAddress(): Promise<string | null>;
}

const CONNECT_MS = 3000;

export function createNetwork(
  library: SocketLibrary,
  ownAddress: () => Promise<string | null>,
  /** Extra options for each attempt to connect, tried in turn */
  attempts: object[] = [{}]
): Network {
  const connectOnce = (host: string, port: number, extra: object) =>
    new Promise<RawSocket>((resolve, reject) => {
      const socket = library.createConnection(
        { host, port, connectTimeout: CONNECT_MS, ...extra },
        () => {
          clearTimeout(timer);
          resolve(socket);
        }
      );
      const fail = () => {
        clearTimeout(timer);
        socket.destroy();
        reject(new Error('Nobody answers'));
      };
      const timer = setTimeout(fail, CONNECT_MS);
      socket.on('error', fail);
      socket.on('close', fail);
    });

  return {
    ownAddress,
    listen: (port, onSocket) =>
      new Promise((resolve, reject) => {
        const server = library.createServer(onSocket);
        server.on('error', reject);
        server.listen({ port, host: '0.0.0.0' }, () => resolve({ close: () => server.close() }));
      }),
    connect: async (host, port) => {
      let failure: unknown;
      for (const extra of attempts) {
        try {
          return await connectOnce(host, port, extra);
        } catch (error) {
          failure = error;
        }
      }
      throw failure;
    },
  };
}
