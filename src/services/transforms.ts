import type { OcctShape, Point3, Vector3 } from "../types";
import type { OcctWorkerClient } from "../workerClient";
import { WorkerMethods } from "../workerProtocol";

export class OcctTransformsApi {
    constructor(private readonly worker: OcctWorkerClient) { }

    public scale3d(shape: OcctShape, scale: Vector3, center: Point3): Promise<OcctShape> {
        return this.worker.call<OcctShape>(WorkerMethods.transformsScale3d, [shape.id, scale, center]);
    }

    public transform(shape: OcctShape, translation?: Vector3, rotationAxis?: Vector3, rotationAngle?: number, scaleFactor?: number): Promise<OcctShape> {
        return this.worker.call<OcctShape>(WorkerMethods.transformsTransform, [shape.id, translation, rotationAxis, rotationAngle, scaleFactor]);
    }

    public extrude(shape: OcctShape, direction: Vector3, length: number): Promise<OcctShape> {
        return this.worker.call<OcctShape>(WorkerMethods.transformsExtrude, [shape.id, direction, length]);
    }

    public mirror(shape: OcctShape, origin: Point3, direction: Vector3): Promise<OcctShape> {
        return this.worker.call<OcctShape>(WorkerMethods.transformsMirror, [shape.id, origin, direction]);
    }
}
