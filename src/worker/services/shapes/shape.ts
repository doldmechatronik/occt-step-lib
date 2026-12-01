import type { OpenCascadeInstance, TopAbs_ShapeEnum, TopoDS_Edge, TopoDS_Shape, TopoDS_Wire } from "../../../occt-step-lite";
import type { EdgeDefinition, OcctShape, Point3, Vector3 } from "../../../types";
import type { ShapeStore } from "../../shapeStore";

export class OcctWorkerShapesShapeApi {
    constructor(private readonly oc: OpenCascadeInstance, private readonly store: ShapeStore) { }

    public fromPolygon(points: Point3[], direction: Vector3): OcctShape {
        if (points.length < 3) throw new Error("A polygon face requires at least three points");

        const polygon = new this.oc.BRepBuilderAPI_MakePolygon_1();
        let wire: TopoDS_Wire | undefined;

        try {
            for (const point of points) {
                const nativePoint = new this.oc.gp_Pnt_3(point[0], point[1], point[2]);

                try {
                    polygon.Add_1(nativePoint);
                } finally {
                    nativePoint.delete();
                }
            }

            polygon.Close();

            if (!polygon.IsDone()) throw new Error("Failed to create polygon wire");

            wire = polygon.Wire();

            const faceBuilder = new this.oc.BRepBuilderAPI_MakeFace_15(wire, true);

            try {
                const face = faceBuilder.Shape();

                if (face.IsNull()) {
                    face.delete();
                    throw new Error("Failed to create polygon face; points must be planar");
                }

                const vector = new this.oc.gp_Vec_4(direction[0], direction[1], direction[2]);
                const prismBuilder = new this.oc.BRepPrimAPI_MakePrism_1(face, vector, true, true);

                try {
                    const shape = prismBuilder.Shape();

                    if (shape.IsNull()) {
                        shape.delete();
                        throw new Error("Failed to extrude face");
                    }

                    return this.store.register(shape);
                } finally {
                    prismBuilder.delete();
                    vector.delete();
                    face.delete();
                }
            } finally {
                faceBuilder.delete();
            }
        } finally {
            wire?.delete();
            polygon.delete();
        }
    }

    public fromEdges(edges: EdgeDefinition[], direction: Vector3): OcctShape {
        if (edges.length === 0) throw new Error("At least one edge is required");
        if (Math.hypot(direction[0], direction[1], direction[2]) <= 1e-12) throw new Error("Extrusion direction must not be zero");

        const wireBuilder = new this.oc.BRepBuilderAPI_MakeWire_1();
        const nativeEdges: TopoDS_Edge[] = [];
        let wire: TopoDS_Wire | undefined;

        try {
            for (const definition of edges) {
                const edge = this.createEdge(definition);
                nativeEdges.push(edge);
                wireBuilder.Add_1(edge);
            }

            if (!wireBuilder.IsDone()) throw new Error("Failed to create wire from edges");

            wire = wireBuilder.Wire();
            const faceBuilder = new this.oc.BRepBuilderAPI_MakeFace_15(wire, true);

            try {
                const face = faceBuilder.Shape();

                if (face.IsNull()) {
                    face.delete();
                    throw new Error("Failed to create planar face from edges");
                }

                const vector = new this.oc.gp_Vec_4(direction[0], direction[1], direction[2]);
                const prismBuilder = new this.oc.BRepPrimAPI_MakePrism_1(face, vector, true, true);

                try {
                    const shape = prismBuilder.Shape();

                    if (shape.IsNull()) {
                        shape.delete();
                        throw new Error("Failed to extrude face");
                    }

                    return this.store.register(shape);
                } finally {
                    prismBuilder.delete();
                    vector.delete();
                    face.delete();
                }
            } finally {
                faceBuilder.delete();
            }
        } finally {
            wire?.delete();
            for (const edge of nativeEdges) edge.delete();
            wireBuilder.delete();
        }
    }

    private createEdge(definition: EdgeDefinition): TopoDS_Edge {
        const start = new this.oc.gp_Pnt_3(definition.start[0], definition.start[1], definition.start[2]);
        const end = new this.oc.gp_Pnt_3(definition.end[0], definition.end[1], definition.end[2]);

        try {
            if (definition.type === "line") {
                const builder = new this.oc.BRepBuilderAPI_MakeEdge_3(start, end);

                try {
                    if (!builder.IsDone()) throw new Error("Failed to create line edge");
                    return builder.Edge();
                } finally {
                    builder.delete();
                }
            }

            const tangent = new this.oc.gp_Vec_4(definition.tangentVec[0], definition.tangentVec[1], definition.tangentVec[2]);
            const arcBuilder = new this.oc.GC_MakeArcOfCircle_5(start, tangent, end);

            try {
                if (!arcBuilder.IsDone()) throw new Error("Failed to create tangent arc");

                const trimmedCurve = arcBuilder.Value();
                const curve = new this.oc.Handle_Geom_Curve_2(trimmedCurve.get());
                const edgeBuilder = new this.oc.BRepBuilderAPI_MakeEdge_24(curve);

                try {
                    if (!edgeBuilder.IsDone()) throw new Error("Failed to create arc edge");
                    return edgeBuilder.Edge();
                } finally {
                    edgeBuilder.delete();
                    curve.delete();
                }
            } finally {
                arcBuilder.delete();
                tangent.delete();
            }
        } finally {
            end.delete();
            start.delete();
        }
    }

    public makeCompound(shapeIds: number[]): OcctShape {
        const compound = new this.oc.TopoDS_Compound();
        const builder = new this.oc.BRep_Builder();

        try {
            builder.MakeCompound(compound);

            for (const shapeId of shapeIds) {
                builder.Add(compound, this.store.get(shapeId));
            }

            return this.store.register(compound);
        } catch (error) {
            compound.delete();

            throw error;
        } finally {
            builder.delete();
        }
    }

    public isEmpty(shapeId: number): boolean {
        const shape = this.store.get(shapeId);

        if (shape.IsNull()) return true;

        return !this.hasSubshapeOfType(shape, this.oc.TopAbs_ShapeEnum.TopAbs_FACE as TopAbs_ShapeEnum)
            && !this.hasSubshapeOfType(shape, this.oc.TopAbs_ShapeEnum.TopAbs_EDGE as TopAbs_ShapeEnum)
            && !this.hasSubshapeOfType(shape, this.oc.TopAbs_ShapeEnum.TopAbs_VERTEX as TopAbs_ShapeEnum);
    }

    private hasSubshapeOfType(shape: TopoDS_Shape, type: TopAbs_ShapeEnum): boolean {
        const explorer = new this.oc.TopExp_Explorer_2(shape, type, this.oc.TopAbs_ShapeEnum.TopAbs_SHAPE as TopAbs_ShapeEnum);

        try {
            return explorer.More();
        } finally {
            explorer.delete();
        }
    }
}
