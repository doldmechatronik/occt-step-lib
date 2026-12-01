import type { OcctShape, Point3, Vector3 } from "../../types";
import type { OcctWorkerClient } from "../../workerClient";
import { WorkerMethods } from "../../workerProtocol";

export class OcctShapesSolidApi {
    constructor(private readonly worker: OcctWorkerClient) { }

    public createBoxFromCorner(width: number, length: number, height: number, corner: Point3 = [0, 0, 0]): Promise<OcctShape> {
        return this.worker.call<OcctShape>(WorkerMethods.shapesSolidCreateBoxFromCorner, [width, length, height, corner]);
    }

    public createCylinder(radius: number, height: number, center: Point3, direction: Vector3 = [0, 1, 0], xDirection: Vector3 = [1, 0, 0]): Promise<OcctShape> {
        return this.worker.call<OcctShape>(WorkerMethods.shapesSolidCreateCylinder, [radius, height, center, direction, xDirection]);
    }

    public createEllipticCylinder(xRadius: number, yRadius: number, height: number, center: Point3, direction: Vector3, xDirection: Vector3): Promise<OcctShape> {
        return this.worker.call<OcctShape>(WorkerMethods.shapesSolidCreateEllipticCylinder, [xRadius, yRadius, height, center, direction, xDirection]);
    }
}
