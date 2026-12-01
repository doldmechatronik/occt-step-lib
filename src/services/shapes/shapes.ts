import type { OcctShape } from "../../types";
import type { OcctWorkerClient } from "../../workerClient";
import { WorkerMethods } from "../../workerProtocol";
import { OcctShapesEdgeApi } from "./edge";
import { OcctShapesIoApi } from "./io";
import { OcctShapesShapeApi } from "./shape";
import { OcctShapesSolidApi } from "./solid";

export class OcctShapesApi {
    public readonly io: OcctShapesIoApi;
    public readonly edge: OcctShapesEdgeApi;
    public readonly shape: OcctShapesShapeApi;
    public readonly solid: OcctShapesSolidApi;

    constructor(private readonly worker: OcctWorkerClient) {
        this.io = new OcctShapesIoApi(worker);
        this.edge = new OcctShapesEdgeApi();
        this.shape = new OcctShapesShapeApi(worker);
        this.solid = new OcctShapesSolidApi(worker);
    }

    public delete(shape: OcctShape | OcctShape[]): Promise<void> {
        return this.worker.call<void>(WorkerMethods.shapesDelete, [Array.isArray(shape) ? shape.map(s => s.id) : shape.id]);
    }
}
