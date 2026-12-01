import type { OcctShape } from "../types";
import type { OcctWorkerClient } from "../workerClient";
import { WorkerMethods } from "../workerProtocol";

export class OcctBooleansApi {
    constructor(private readonly worker: OcctWorkerClient) { }

    public difference(shape: OcctShape, shapes: OcctShape[]): Promise<OcctShape> {
        return this.worker.call<OcctShape>(WorkerMethods.booleansDifference, [shape.id, shapes.map(item => item.id)]);
    }

    public union(shapes: OcctShape[]): Promise<OcctShape> {
        return this.worker.call<OcctShape>(WorkerMethods.booleansUnion, [shapes.map(shape => shape.id)]);
    }
}
