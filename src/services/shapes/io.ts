import type { OcctShape } from "../../types";
import { copyForTransfer, type OcctWorkerClient } from "../../workerClient";
import { WorkerMethods } from "../../workerProtocol";

export class OcctShapesIoApi {
    constructor(private readonly worker: OcctWorkerClient) { }

    public fromStep(bytes: Uint8Array): Promise<OcctShape> {
        const transferable = copyForTransfer(bytes);

        return this.worker.call<OcctShape>(WorkerMethods.shapesIoFromStep, [transferable], [transferable.buffer]);
    }

    public toStep(shape: OcctShape): Promise<Uint8Array> {
        return this.worker.call<Uint8Array>(WorkerMethods.shapesIoToStep, [shape.id]);
    }

    public fromBrep(bytes: Uint8Array): Promise<OcctShape> {
        const transferable = copyForTransfer(bytes);

        return this.worker.call<OcctShape>(WorkerMethods.shapesIoFromBrep, [transferable], [transferable.buffer]);
    }

    public toBrepBinary(shape: OcctShape): Promise<Uint8Array> {
        return this.worker.call<Uint8Array>(WorkerMethods.shapesIoToBrepBinary, [shape.id]);
    }
}
