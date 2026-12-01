import type { WorkerRequest, WorkerResponse } from "./workerProtocol";
import { WorkerMethods } from "./workerProtocol";

interface PendingRequest {
    resolve: (value: unknown) => void;
    reject: (error: Error) => void;
}

export class OcctWorkerClient {
    private readonly worker: Worker;
    private readonly pending = new Map<number, PendingRequest>();
    private nextRequestId = 1;
    private terminated = false;

    private constructor() {
        this.worker = new Worker(new URL("./worker/occt.worker.ts", import.meta.url), { type: "module", name: "occt-step-lib" });

        this.worker.onmessage = event => this.handleMessage(event as MessageEvent<WorkerResponse>);
        this.worker.onerror = event => this.failAll(new Error(event.message || "OCCT worker failed"));
        this.worker.onmessageerror = () => this.failAll(new Error("OCCT worker returned an unreadable message"));
    }

    public static async create(): Promise<OcctWorkerClient> {
        const client = new OcctWorkerClient();
        await client.call<void>(WorkerMethods.ready);

        return client;
    }

    public call<T>(method: string, args: unknown[] = [], transfer: Transferable[] = []): Promise<T> {
        if (this.terminated) return Promise.reject(new Error("OCCT worker has been terminated"));

        const id = this.nextRequestId++;
        const request: WorkerRequest = { id, method, args };

        return new Promise<T>((resolve, reject) => {
            this.pending.set(id, { resolve: value => resolve(value as T), reject });

            try {
                this.worker.postMessage(request, transfer);
            } catch (error) {
                this.pending.delete(id);

                reject(error instanceof Error ? error : new Error(String(error)));
            }
        });
    }

    public async dispose(): Promise<void> {
        if (this.terminated) return;

        try {
            await this.call<void>(WorkerMethods.dispose);
        } finally {
            this.terminated = true;
            this.worker.terminate();

            this.failAll(new Error("OCCT worker has been terminated"));
        }
    }

    private handleMessage(event: MessageEvent<WorkerResponse>): void {
        const response = event.data;
        const pending = this.pending.get(response.id);

        if (!pending) return;

        this.pending.delete(response.id);

        if (response.success) {
            pending.resolve(response.result);
        } else {
            const error = new Error(response.error);

            if (response.stack) {
                error.stack = response.stack;
            }

            pending.reject(error);
        }
    }

    private failAll(error: Error): void {
        for (const pending of this.pending.values()) {
            pending.reject(error);
        }

        this.pending.clear();
    }
}

export function copyForTransfer(bytes: Uint8Array): Uint8Array {
    return bytes.slice();
}
