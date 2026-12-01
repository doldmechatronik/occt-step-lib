// eslint-disable-next-line spaced-comment
/// <reference lib="webworker" />

import type { ImportOptions, ShapeThreeData } from "../services/draw";
import type { EdgeDefinition, Point3, Vector3 } from "../types";
import type { SceneNode } from "../services/xcaf";
import type { WorkerRequest, WorkerResponse } from "../workerProtocol";
import { getOCCT } from "../occtLoader";
import { WorkerMethods } from "../workerProtocol";
import { ShapeStore } from "./shapeStore";
import { OcctWorkerBooleansApi } from "./services/booleans";
import { OcctWorkerDrawApi } from "./services/draw";
import { OcctWorkerShapesApi } from "./services/shapes";
import { OcctWorkerTransformsApi } from "./services/transforms";
import { OcctWorkerXcafApi } from "./services/xcaf";

interface WorkerRuntime {
    store: ShapeStore;
    shapes: OcctWorkerShapesApi;
    draw: OcctWorkerDrawApi;
    transforms: OcctWorkerTransformsApi;
    booleans: OcctWorkerBooleansApi;
    xcaf: OcctWorkerXcafApi;
}

const workerScope = self as DedicatedWorkerGlobalScope;

const runtimePromise = getOCCT().then(oc => {
    const store = new ShapeStore();

    return {
        store,
        shapes: new OcctWorkerShapesApi(oc, store),
        draw: new OcctWorkerDrawApi(oc, store),
        transforms: new OcctWorkerTransformsApi(oc, store),
        booleans: new OcctWorkerBooleansApi(oc, store),
        xcaf: new OcctWorkerXcafApi(oc, store),
    } satisfies WorkerRuntime;
});

let queue = Promise.resolve();

workerScope.onmessage = event => {
    const request = event.data as WorkerRequest;

    queue = queue.then(() => handleRequest(request)).catch(error => postFailure(request.id, error));
};

async function handleRequest(request: WorkerRequest): Promise<void> {
    const runtime = await runtimePromise;

    let result: unknown;
    let transferables: Transferable[] | undefined;

    switch (request.method) {
        case WorkerMethods.ready:
            result = undefined;
            break;
        case WorkerMethods.dispose:
            runtime.store.clear();
            result = undefined;
            break;
        case WorkerMethods.shapesIoFromStep:
            result = runtime.shapes.io.fromStep(request.args[0] as Uint8Array);
            break;
        case WorkerMethods.shapesIoToStep:
            result = runtime.shapes.io.toStep(request.args[0] as number);

            transferables = [(result as Uint8Array).buffer as ArrayBuffer];
            break;
        case WorkerMethods.shapesIoFromBrep:
            result = runtime.shapes.io.fromBrep(request.args[0] as Uint8Array);
            break;
        case WorkerMethods.shapesIoToBrepBinary:
            result = runtime.shapes.io.toBrepBinary(request.args[0] as number);

            transferables = [(result as Uint8Array).buffer as ArrayBuffer];
            break;
        case WorkerMethods.shapesShapeFromEdges:
            result = runtime.shapes.shape.fromEdges(request.args[0] as EdgeDefinition[], request.args[1] as Vector3);
            break;
        case WorkerMethods.shapesShapeFromPolygon:
            result = runtime.shapes.shape.fromPolygon(request.args[0] as Point3[], request.args[1] as Vector3);
            break;
        case WorkerMethods.shapesShapeMakeCompound:
            result = runtime.shapes.shape.makeCompound(request.args[0] as number[]);
            break;
        case WorkerMethods.shapesShapeIsEmpty:
            result = runtime.shapes.shape.isEmpty(request.args[0] as number);
            break;
        case WorkerMethods.shapesSolidCreateBoxFromCorner:
            result = runtime.shapes.solid.createBoxFromCorner(request.args[0] as number, request.args[1] as number, request.args[2] as number, request.args[3] as Point3);
            break;
        case WorkerMethods.shapesSolidCreateCylinder:
            result = runtime.shapes.solid.createCylinder(request.args[0] as number, request.args[1] as number, request.args[2] as Point3, request.args[3] as Vector3, request.args[4] as Vector3);
            break;
        case WorkerMethods.shapesSolidCreateEllipticCylinder:
            result = runtime.shapes.solid.createEllipticCylinder(request.args[0] as number, request.args[1] as number, request.args[2] as number, request.args[3] as Point3, request.args[4] as Vector3, request.args[5] as Vector3);
            break;
        case WorkerMethods.shapesDelete:
            runtime.shapes.delete(request.args[0] as number | number[]);
            result = undefined;
            break;
        case WorkerMethods.transformsScale3d:
            result = runtime.transforms.scale3d(request.args[0] as number, request.args[1] as Vector3, request.args[2] as Point3);
            break;
        case WorkerMethods.transformsTransform:
            result = runtime.transforms.transform(request.args[0] as number, request.args[1] as Vector3 | undefined, request.args[2] as Vector3 | undefined, request.args[3] as number | undefined, request.args[4] as number | undefined);
            break;
        case WorkerMethods.transformsExtrude:
            result = runtime.transforms.extrude(request.args[0] as number, request.args[1] as Vector3, request.args[2] as number);
            break;
        case WorkerMethods.transformsMirror:
            result = runtime.transforms.mirror(request.args[0] as number, request.args[1] as Point3, request.args[2] as Vector3);
            break;
        case WorkerMethods.booleansDifference:
            result = runtime.booleans.difference(request.args[0] as number, request.args[1] as number[]);
            break;
        case WorkerMethods.booleansUnion:
            result = runtime.booleans.union(request.args[0] as number[]);
            break;
        case WorkerMethods.drawTessellateShape:
            result = runtime.draw.tessellateShape(request.args[0] as number, request.args[1] as ImportOptions | undefined);

            transferables = [
                (result as ShapeThreeData).faces.positions.buffer as ArrayBuffer,
                (result as ShapeThreeData).faces.normals.buffer as ArrayBuffer,
                (result as ShapeThreeData).faces.indices!.buffer as ArrayBuffer,
                (result as ShapeThreeData).wireSegments.buffer as ArrayBuffer,
            ];
            break;
        case WorkerMethods.xcafParseStep:
            result = runtime.xcaf.parseStep(request.args[0] as Uint8Array);
            break;
        case WorkerMethods.xcafWriteStep:
            result = runtime.xcaf.writeStep(request.args[0] as SceneNode);

            transferables = [(result as Uint8Array).buffer as ArrayBuffer];
            break;
        default:
            throw new Error(`Unknown OCCT worker method: ${request.method}`);
    }

    const response: WorkerResponse = {
        id: request.id,
        success: true,
        result,
    };

    if (transferables) {
        workerScope.postMessage(response, transferables);
    } else {
        workerScope.postMessage(response);
    }
}

function postFailure(id: number, error: unknown): void {
    const normalized = error instanceof Error ? error : new Error(String(error));

    const response: WorkerResponse = {
        id,
        success: false,
        error: normalized.message,
        stack: normalized.stack,
    };

    workerScope.postMessage(response);
}
