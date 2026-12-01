import type { OpenCascadeInstance } from "../../../occt-step-lite";
import type { ShapeStore } from "../../shapeStore";
import { OcctWorkerShapesIoApi } from "./io";
import { OcctWorkerShapesShapeApi } from "./shape";
import { OcctWorkerShapesSolidApi } from "./solid";

export class OcctWorkerShapesApi {
    public readonly io: OcctWorkerShapesIoApi;
    public readonly shape: OcctWorkerShapesShapeApi;
    public readonly solid: OcctWorkerShapesSolidApi;

    constructor(oc: OpenCascadeInstance, private readonly store: ShapeStore) {
        this.io = new OcctWorkerShapesIoApi(oc, store);
        this.shape = new OcctWorkerShapesShapeApi(oc, store);
        this.solid = new OcctWorkerShapesSolidApi(oc, store);
    }

    public delete(shapeId: number | number[]): void {
        const ids = Array.isArray(shapeId) ? shapeId : [shapeId];

        for (const id of ids) {
            this.store.delete(id);
        }
    }
}
