type Listener = (value?: unknown) => void;

/** Stands in for a Socket.IO connection: a test decides what the server answers and when something arrives. */
export class FakeSocket {
  readonly sent: [event: string, body?: unknown][] = [];
  /** The server's answer for each event; a missing one is a server that never answers. */
  readonly answers: Record<string, unknown> = {};
  disconnected = false;
  private readonly listeners = new Map<string, Listener[]>();

  on(event: string, listener: Listener): this {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener]);
    return this;
  }

  timeout(): { emitWithAck: (event: string, body?: unknown) => Promise<unknown> } {
    return {
      emitWithAck: async (event, body) => {
        this.sent.push(body === undefined ? [event] : [event, body]);
        if (!(event in this.answers)) throw new Error('operation has timed out');
        return this.answers[event];
      },
    };
  }

  disconnect(): void {
    this.disconnected = true;
  }

  /** Something arrives from the server (or the connection changes). */
  arrive(event: string, value?: unknown): void {
    for (const listener of this.listeners.get(event) ?? []) listener(value);
  }
}
