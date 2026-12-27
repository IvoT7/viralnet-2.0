import { io, type Socket } from 'socket.io-client';

/** Opens a Socket.IO connection to one of the API's game namespaces (/versus, /audience). */
export function openGameSocket(apiUrl: string, namespace: string, token: string | null): Socket {
  // The API's address without /api, where Socket.IO listens.
  const origin = apiUrl.replace(/\/api\/?$/, '');
  return io(`${origin}/${namespace}`, {
    auth: { token: token ?? undefined },
    transports: ['websocket', 'polling'],
  });
}

/** Sends a message and waits for the server's answer; no answer in 15 s counts as "server". */
export async function ask<T extends { ok: true }>(
  socket: Socket,
  event: string,
  body?: unknown,
): Promise<T | { ok: false; error: string }> {
  try {
    const waiting = socket.timeout(15_000);
    return await (body === undefined ? waiting.emitWithAck(event) : waiting.emitWithAck(event, body));
  } catch {
    return { ok: false, error: 'server' };
  }
}
