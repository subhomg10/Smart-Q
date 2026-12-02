/* WebSocket transport with bounded exponential reconnect and cancellable timers. */
export interface SocketClient { connect(url: string, handlers: SocketHandlers): void; disconnect(): void; isConnected(): boolean; send(message: unknown): void; }
export interface SocketHandlers { onOpen?: () => void; onMessage?: (data: unknown) => void; onClose?: (event: CloseEvent) => void; onError?: (event: Event) => void; }

export class WsSocketClient implements SocketClient {
  private ws: WebSocket | null = null;
  private url: string | null = null;
  private handlers: SocketHandlers = {};
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private stopped = true;
  private readonly maxReconnectAttempts = 10;
  private readonly baseDelayMs = 900;
  private generation = 0;

  connect(url: string, handlers: SocketHandlers): void {
    this.disconnect();
    this.stopped = false;
    this.generation += 1;
    this.url = url;
    this.handlers = handlers;
    this.reconnectAttempts = 0;
    this.openSocket(this.generation);
  }

  private openSocket(generation: number): void {
    if (this.stopped || !this.url || generation !== this.generation) return;
    try {
      const socket = new WebSocket(this.url);
      this.ws = socket;
      socket.onopen = () => {
        if (generation !== this.generation) { socket.close(); return; }
        this.reconnectAttempts = 0;
        this.handlers.onOpen?.();
      };
      socket.onmessage = (event) => {
        if (generation !== this.generation) return;
        try { this.handlers.onMessage?.(JSON.parse(String(event.data))); }
        catch { /* malformed frame is ignored; next snapshot refresh restores state */ }
      };
      socket.onclose = (event) => {
        if (generation !== this.generation) return;
        this.ws = null;
        this.handlers.onClose?.(event);
        this.scheduleReconnect(generation);
      };
      socket.onerror = (event) => {
        if (generation === this.generation) this.handlers.onError?.(event);
      };
    } catch {
      this.scheduleReconnect(generation);
    }
  }

  private scheduleReconnect(generation: number): void {
    if (this.stopped || generation !== this.generation || this.reconnectAttempts >= this.maxReconnectAttempts) return;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    const delay = Math.min(this.baseDelayMs * (2 ** this.reconnectAttempts), 30000);
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket(generation);
    }, delay);
  }

  disconnect(): void {
    this.stopped = true;
    this.generation += 1;
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
    if (this.ws) {
      const socket = this.ws;
      this.ws = null;
      socket.onclose = null;
      socket.onerror = null;
      socket.onmessage = null;
      socket.onopen = null;
      try { socket.close(); } catch { /* already closed */ }
    }
    this.url = null;
  }
  isConnected(): boolean { return typeof WebSocket !== 'undefined' && this.ws?.readyState === WebSocket.OPEN; }
  send(message: unknown): void {
    if (this.isConnected()) this.ws?.send(JSON.stringify(message));
  }
}
