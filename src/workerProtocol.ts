export interface WorkerRequest {
    id: number;
    method: string;
    args: unknown[];
}

export interface WorkerSuccessResponse {
    id: number;
    success: true;
    result: unknown;
}

export interface WorkerFailureResponse {
    id: number;
    success: false;
    error: string;
    stack?: string;
}

export type WorkerResponse = WorkerSuccessResponse | WorkerFailureResponse;

export const WorkerMethods = {
    ready: "system.ready",
    dispose: "system.dispose",
    shapesIoFromStep: "shapes.io.fromStep",
    shapesIoToStep: "shapes.io.toStep",
    shapesIoFromBrep: "shapes.io.fromBrep",
    shapesIoToBrepBinary: "shapes.io.toBrepBinary",
    shapesShapeFromEdges: "shapes.shape.fromEdges",
    shapesShapeFromPolygon: "shapes.shape.fromPolygon",
    shapesShapeMakeCompound: "shapes.shape.makeCompound",
    shapesShapeIsEmpty: "shapes.shape.isEmpty",
    shapesSolidCreateBoxFromCorner: "shapes.solid.createBoxFromCorner",
    shapesSolidCreateCylinder: "shapes.solid.createCylinder",
    shapesSolidCreateEllipticCylinder: "shapes.solid.createEllipticCylinder",
    shapesDelete: "shapes.delete",
    transformsScale3d: "transforms.scale3d",
    transformsTransform: "transforms.transform",
    transformsExtrude: "transforms.extrude",
    transformsMirror: "transforms.mirror",
    booleansDifference: "booleans.difference",
    booleansUnion: "booleans.union",
    drawTessellateShape: "draw.tessellateShape",
    xcafParseStep: "xcaf.parseStep",
    xcafWriteStep: "xcaf.writeStep",
} as const;
