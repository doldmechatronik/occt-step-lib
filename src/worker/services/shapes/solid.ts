import type { OpenCascadeInstance } from "../../../occt-step-lite";
import type { OcctShape, Point3, Vector3 } from "../../../types";
import type { ShapeStore } from "../../shapeStore";

export class OcctWorkerShapesSolidApi {
    constructor(private readonly oc: OpenCascadeInstance, private readonly store: ShapeStore) { }

    public createBoxFromCorner(width: number, length: number, height: number, corner: Point3): OcctShape {
        const point = new this.oc.gp_Pnt_3(corner[0], corner[1], corner[2]);
        const builder = new this.oc.BRepPrimAPI_MakeBox_3(point, width, height, length);

        try {
            const shape = builder.Shape();

            if (shape.IsNull()) {
                shape.delete();
                throw new Error("Failed to create box");
            }

            return this.store.register(shape);
        } finally {
            builder.delete();
            point.delete();
        }
    }

    public createCylinder(radius: number, height: number, center: Point3, direction: Vector3, xDirection: Vector3): OcctShape {
        const point = new this.oc.gp_Pnt_3(center[0], center[1], center[2]);
        const axisDirection = new this.oc.gp_Dir_4(direction[0], direction[1], direction[2]);
        const axisXDirection = new this.oc.gp_Dir_4(xDirection[0], xDirection[1], xDirection[2]);
        const axis = new this.oc.gp_Ax2_2(point, axisDirection, axisXDirection);
        const builder = new this.oc.BRepPrimAPI_MakeCylinder_3(axis, radius, height);

        try {
            const shape = builder.Shape();

            if (shape.IsNull()) {
                shape.delete();
                throw new Error("Failed to create cylinder");
            }

            return this.store.register(shape);
        } finally {
            builder.delete();
            axis.delete();
            axisXDirection.delete();
            axisDirection.delete();
            point.delete();
        }
    }

    public createEllipticCylinder(xRadius: number, yRadius: number, height: number, center: Point3, direction: Vector3, xDirection: Vector3): OcctShape {
        if (!(xRadius > 0 && yRadius > 0 && height > 0)) {
            throw new Error(`Invalid elliptic cylinder dimensions: ${xRadius}, ${yRadius}, ${height}`);
        }

        const { oc } = this;

        // gp_Elips needs major >= minor: if Y is the longer axis, use the old Y axis (direction × xDirection) as the major axis.
        let major = xRadius;
        let minor = yRadius;
        let majorDirection = xDirection;

        if (yRadius > xRadius) {
            major = yRadius;
            minor = xRadius;
            majorDirection = [
                direction[1] * xDirection[2] - direction[2] * xDirection[1],
                direction[2] * xDirection[0] - direction[0] * xDirection[2],
                direction[0] * xDirection[1] - direction[1] * xDirection[0],
            ];
        }

        let point, axisDirection, axisXDirection, axis, ellipse;
        let edgeBuilder, edge, wireBuilder, wire, faceBuilder, face;
        let vector, prism;

        try {
            point = new oc.gp_Pnt_3(center[0], center[1], center[2]);
            axisDirection = new oc.gp_Dir_4(direction[0], direction[1], direction[2]);
            axisXDirection = new oc.gp_Dir_4(majorDirection[0], majorDirection[1], majorDirection[2]);
            axis = new oc.gp_Ax2_2(point, axisDirection, axisXDirection);
            ellipse = new oc.gp_Elips_2(axis, major, minor);

            edgeBuilder = new oc.BRepBuilderAPI_MakeEdge_12(ellipse);
            if (!edgeBuilder.IsDone()) throw new Error("Failed to create ellipse edge");
            edge = edgeBuilder.Edge();

            wireBuilder = new oc.BRepBuilderAPI_MakeWire_2(edge);
            if (!wireBuilder.IsDone()) throw new Error("Failed to create ellipse wire");
            wire = wireBuilder.Wire();

            faceBuilder = new oc.BRepBuilderAPI_MakeFace_15(wire, true);
            if (!faceBuilder.IsDone()) throw new Error("Failed to create ellipse face");
            face = faceBuilder.Shape();

            // Extrusion vector along the cylinder axis
            vector = new oc.gp_Vec_4(
                axisDirection.X() * height,
                axisDirection.Y() * height,
                axisDirection.Z() * height,
            );

            prism = new oc.BRepPrimAPI_MakePrism_1(face, vector, false, true);
            if (!prism.IsDone()) throw new Error("Failed to create elliptical cylinder");

            const shape = prism.Shape();

            if (shape.IsNull()) {
                shape.delete();
                throw new Error("Failed to create elliptical cylinder");
            }

            return this.store.register(shape);
        } finally {
            prism?.delete();
            vector?.delete();
            face?.delete();
            faceBuilder?.delete();
            wire?.delete();
            wireBuilder?.delete();
            edge?.delete();
            edgeBuilder?.delete();
            ellipse?.delete();
            axis?.delete();
            axisXDirection?.delete();
            axisDirection?.delete();
            point?.delete();
        }
    }
}
