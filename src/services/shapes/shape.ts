import type { EdgeDefinition, OcctShape, Point3, Vector3 } from "../../types";
import type { OcctWorkerClient } from "../../workerClient";
import { WorkerMethods } from "../../workerProtocol";

export class OcctShapesShapeApi {
    constructor(private readonly worker: OcctWorkerClient) { }

    public fromEdges(edges: EdgeDefinition[], direction: Vector3): Promise<OcctShape> {
        return this.worker.call<OcctShape>(WorkerMethods.shapesShapeFromEdges, [edges, direction]);
    }

    public fromPolygon(points: Point3[], direction: Vector3): Promise<OcctShape> {
        return this.worker.call<OcctShape>(WorkerMethods.shapesShapeFromPolygon, [points, direction]);
    }

    public makeCompound(shapes: OcctShape[]): Promise<OcctShape> {
        return this.worker.call<OcctShape>(WorkerMethods.shapesShapeMakeCompound, [shapes.map(shape => shape.id)]);
    }

    public isEmpty(shape: OcctShape): Promise<boolean> {
        return this.worker.call<boolean>(WorkerMethods.shapesShapeIsEmpty, [shape.id]);
    }
}
