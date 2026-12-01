import type { Handle_Poly_Triangulation, OpenCascadeInstance, TopAbs_ShapeEnum, TopLoc_Location_1, TopoDS_Face } from "../../occt-step-lite";
import type { ImportOptions, ShapeThreeData } from "../../services/draw";
import type { ShapeStore } from "../shapeStore";

const DEFAULT_LINEAR_DEFLECTION = 0.1;
const DEFAULT_ANGULAR_DEFLECTION = 0.5;

export class OcctWorkerDrawApi {
    constructor(private readonly oc: OpenCascadeInstance, private readonly store: ShapeStore) { }

    public tessellateShape(shapeId: number, options: ImportOptions = {}): ShapeThreeData {
        const { oc } = this;

        const shape = this.store.get(shapeId);

        const positions: number[] = [];
        const normals: number[] = [];
        const indices: number[] = [];

        const seenEdges = new Set<number>();
        const wireSegments: number[] = [];

        const mesher = new oc.BRepMesh_IncrementalMesh_2(
            shape,
            options.linearDeflection ?? DEFAULT_LINEAR_DEFLECTION,
            false, options.angularDeflection ?? DEFAULT_ANGULAR_DEFLECTION,
            false,
        );

        try {
            if (!mesher.IsDone()) {
                throw new Error("OCCT tessellation failed");
            }

            const explorer = new oc.TopExp_Explorer_2(shape, oc.TopAbs_ShapeEnum.TopAbs_FACE as TopAbs_ShapeEnum, oc.TopAbs_ShapeEnum.TopAbs_SHAPE as TopAbs_ShapeEnum);

            try {
                for (; explorer.More(); explorer.Next()) {
                    const current = explorer.Current();
                    const face = oc.TopoDS.Face_1(current);
                    const location = new oc.TopLoc_Location_1();

                    try {
                        const triangulationHandle = oc.BRep_Tool.Triangulation(face, location, 0);

                        try {
                            if (triangulationHandle.IsNull()) {
                                continue;
                            }

                            const triangulation = triangulationHandle.get();
                            const polyConnect = new oc.Poly_Connect_2(triangulationHandle);
                            const transform = location.Transformation();

                            try {
                                const vertexOffset = positions.length / 3;

                                const nodeCount = triangulation.NbNodes();
                                const triangleCount = triangulation.NbTriangles();

                                const faceReversed = face.Orientation_1() === oc.TopAbs_Orientation.TopAbs_REVERSED;
                                const transformReversed = transform.IsNegative();
                                const reverseWinding = faceReversed !== transformReversed;

                                const normalsBuffer = new oc.TColgp_Array1OfDir_2(1, nodeCount);

                                try {
                                    oc.StdPrs_ToolTriangulatedShape.Normal(face, polyConnect, normalsBuffer);

                                    for (let nodeIndex = 1; nodeIndex <= nodeCount; nodeIndex++) {
                                        const localPoint = triangulation.Node(nodeIndex);
                                        const localNormal = normalsBuffer.Value(nodeIndex);

                                        try {
                                            const worldPoint = localPoint.Transformed(transform);
                                            const worldNormal = localNormal.Transformed(transform);

                                            try {
                                                if (transformReversed) {
                                                    worldNormal.Reverse();
                                                }

                                                positions.push(worldPoint.X(), worldPoint.Y(), worldPoint.Z());
                                                normals.push(worldNormal.X(), worldNormal.Y(), worldNormal.Z());
                                            } finally {
                                                worldNormal.delete?.();
                                                worldPoint.delete?.();
                                            }
                                        } finally {
                                            localNormal.delete?.();
                                            localPoint.delete?.();
                                        }
                                    }

                                    for (let triangleIndex = 1; triangleIndex <= triangleCount; triangleIndex++) {
                                        const triangle = triangulation.Triangle(triangleIndex);

                                        try {
                                            const a = triangle.Value(1) - 1;
                                            let b = triangle.Value(2) - 1;
                                            let c = triangle.Value(3) - 1;

                                            if (reverseWinding) {
                                                [b, c] = [c, b];
                                            }

                                            indices.push(vertexOffset + a, vertexOffset + b, vertexOffset + c);
                                        } finally {
                                            triangle.delete?.();
                                        }
                                    }

                                    this.appendWireSegments(
                                        face,
                                        triangulationHandle,
                                        location,
                                        vertexOffset,
                                        positions,
                                        wireSegments,
                                        seenEdges,
                                    );
                                } finally {
                                    normalsBuffer.delete();
                                }
                            } finally {
                                transform.delete?.();
                                polyConnect.delete();
                            }
                        } finally {
                            triangulationHandle.delete();
                        }
                    } finally {
                        location.delete();
                        face.delete();
                        current.delete?.();
                    }
                }
            } finally {
                explorer.delete();
            }

            return {
                faces: {
                    positions: new Float32Array(positions),
                    normals: new Float32Array(normals),
                    indices: new Uint32Array(indices),
                },
                wireSegments: new Float32Array(wireSegments),
            };
        } finally {
            mesher.delete();
        }
    }

    private appendWireSegments(face: TopoDS_Face, triangulationHandle: Handle_Poly_Triangulation, location: TopLoc_Location_1, vertexOffset: number, positions: number[], wireSegments: number[], seenEdges: Set<number>): void {
        const { oc } = this;
        const edgeExplorer = new oc.TopExp_Explorer_2(face, oc.TopAbs_ShapeEnum.TopAbs_EDGE as TopAbs_ShapeEnum, oc.TopAbs_ShapeEnum.TopAbs_SHAPE as TopAbs_ShapeEnum);

        try {
            for (; edgeExplorer.More(); edgeExplorer.Next()) {
                const currentEdge = edgeExplorer.Current();
                const edge = oc.TopoDS.Edge_1(currentEdge);

                try {
                    const edgeHash = edge.HashCode(2147483647);

                    if (seenEdges.has(edgeHash)) {
                        continue;
                    }

                    const polygonHandle = oc.BRep_Tool.PolygonOnTriangulation_1(edge, triangulationHandle, location);

                    try {
                        if (polygonHandle.IsNull()) {
                            continue;
                        }

                        seenEdges.add(edgeHash);

                        const polygon = polygonHandle.get();
                        const polygonNodes = polygon.Nodes();

                        try {
                            const lower = polygonNodes.Lower();
                            const upper = polygonNodes.Upper();

                            for (let polygonIndex = lower; polygonIndex < upper; polygonIndex++) {
                                const first = (vertexOffset + polygonNodes.Value(polygonIndex) - 1) * 3;
                                const second = (vertexOffset + polygonNodes.Value(polygonIndex + 1) - 1) * 3;

                                wireSegments.push(
                                    positions[first], positions[first + 1], positions[first + 2],
                                    positions[second], positions[second + 1], positions[second + 2],
                                );
                            }
                        } finally {
                            polygonNodes.delete?.();
                        }
                    } finally {
                        polygonHandle.delete();
                    }
                } finally {
                    edge.delete();
                    currentEdge.delete?.();
                }
            }
        } finally {
            edgeExplorer.delete();
        }
    }
}
