import type { BRepBuilderAPI_Transform, OpenCascadeInstance, TopAbs_ShapeEnum, TopoDS_Face } from "../../occt-step-lite";
import type { OcctShape, Point3, Vector3 } from "../../types";
import type { ShapeStore } from "../shapeStore";

export class OcctWorkerTransformsApi {
    constructor(private readonly oc: OpenCascadeInstance, private readonly store: ShapeStore) { }

    public scale3d(shapeId: number, scale: Vector3, center: Point3): OcctShape {
        if (scale[0] === 1 && scale[1] === 1 && scale[2] === 1) return { id: shapeId };

        const transform = new this.oc.gp_GTrsf_1();

        try {
            transform.SetValue(1, 1, scale[0]);
            transform.SetValue(1, 2, 0);
            transform.SetValue(1, 3, 0);
            transform.SetValue(1, 4, center[0] * (1 - scale[0]));
            transform.SetValue(2, 1, 0);
            transform.SetValue(2, 2, scale[1]);
            transform.SetValue(2, 3, 0);
            transform.SetValue(2, 4, center[1] * (1 - scale[1]));
            transform.SetValue(3, 1, 0);
            transform.SetValue(3, 2, 0);
            transform.SetValue(3, 3, scale[2]);
            transform.SetValue(3, 4, center[2] * (1 - scale[2]));
            transform.SetForm();

            const builder = new this.oc.BRepBuilderAPI_GTransform_2(this.store.get(shapeId), transform, true);

            try {
                if (!builder.IsDone()) throw new Error("Failed to transform shape");

                return this.store.register(builder.Shape());
            } finally {
                builder.delete();
            }
        } finally {
            transform.delete();
            this.store.delete(shapeId);
        }
    }

    public transform(shapeId: number, translation?: Vector3, rotationAxis?: Vector3, rotationAngle?: number, scaleFactor?: number): OcctShape {
        if ((rotationAxis === undefined) !== (rotationAngle === undefined)) throw new Error("rotationAxis and rotationAngle must be provided together");

        const scale = scaleFactor ?? 1;
        if (scale === 0) throw new Error("scaleFactor cannot be zero");

        const tx = translation?.[0] ?? 0;
        const ty = translation?.[1] ?? 0;
        const tz = translation?.[2] ?? 0;
        let r00 = 1;
        let r01 = 0;
        let r02 = 0;
        let r10 = 0;
        let r11 = 1;
        let r12 = 0;
        let r20 = 0;
        let r21 = 0;
        let r22 = 1;

        if (rotationAxis && rotationAngle !== undefined) {
            const length = Math.hypot(rotationAxis[0], rotationAxis[1], rotationAxis[2]);

            if (length === 0) {
                throw new Error("rotationAxis cannot be zero");
            }

            rotationAngle = rotationAngle * (Math.PI / 180);

            const x = rotationAxis[0] / length;
            const y = rotationAxis[1] / length;
            const z = rotationAxis[2] / length;
            const cosine = Math.cos(rotationAngle);
            const sine = Math.sin(rotationAngle);
            const oneMinusCosine = 1 - cosine;

            r00 = cosine + x * x * oneMinusCosine;
            r01 = x * y * oneMinusCosine - z * sine;
            r02 = x * z * oneMinusCosine + y * sine;
            r10 = y * x * oneMinusCosine + z * sine;
            r11 = cosine + y * y * oneMinusCosine;
            r12 = y * z * oneMinusCosine - x * sine;
            r20 = z * x * oneMinusCosine - y * sine;
            r21 = z * y * oneMinusCosine + x * sine;
            r22 = cosine + z * z * oneMinusCosine;
        }

        const transform = new this.oc.gp_Trsf_1();

        try {
            transform.SetValues(r00 * scale, r01 * scale, r02 * scale, tx, r10 * scale, r11 * scale, r12 * scale, ty, r20 * scale, r21 * scale, r22 * scale, tz);
            const builder = new this.oc.BRepBuilderAPI_Transform_2(this.store.get(shapeId), transform, true);

            try {
                if (!builder.IsDone()) {
                    throw new Error("Failed to transform shape");
                }

                return this.store.register(builder.Shape());
            } finally {
                builder.delete();
            }
        } finally {
            transform.delete();
            this.store.delete(shapeId);
        }
    }

    public extrude(shapeId: number, direction: Vector3, length: number): OcctShape {
        if (!(length > 0)) throw new Error(`Invalid length: ${length}`);

        const norm = Math.hypot(direction[0], direction[1], direction[2]);
        if (norm === 0) throw new Error("Extrusion direction cannot be zero");

        const axis: Vector3 = [direction[0] / norm, direction[1] / norm, direction[2] / norm];

        const { oc } = this;
        const TOL = 1e-7;

        const explorer = new oc.TopExp_Explorer_2(this.store.get(shapeId), oc.TopAbs_ShapeEnum.TopAbs_FACE as TopAbs_ShapeEnum, oc.TopAbs_ShapeEnum.TopAbs_SHAPE as TopAbs_ShapeEnum);

        const capFaces: TopoDS_Face[] = [];
        let capOffset = Infinity;

        let builder, compound;
        let vector, prism;

        try {
            let profile;

            for (; explorer.More(); explorer.Next()) {
                let current, face, adaptor, plane, planeAxis, normal, origin;
                let finder, planeHandle, fittedPlane, position;

                try {
                    current = explorer.Current();
                    face = oc.TopoDS.Face_1(current);
                    adaptor = new oc.BRepAdaptor_Surface_2(face, true);

                    if (adaptor.GetType() === oc.GeomAbs_SurfaceType.GeomAbs_Plane) {
                        // Normal analytical plane.
                        plane = adaptor.Plane();
                        planeAxis = plane.Axis();
                        origin = plane.Location();
                    } else {
                        // Fallback: try to find a plane from the face's boundary edges.
                        finder = new oc.BRepBuilderAPI_FindPlane_2(face, TOL);

                        if (!finder.Found()) continue;

                        planeHandle = finder.Plane();

                        if (planeHandle.IsNull()) continue;

                        fittedPlane = planeHandle.get();
                        position = fittedPlane.Position();

                        planeAxis = position.Axis();
                        origin = position.Location();
                    }

                    normal = planeAxis.Direction();

                    const alignment = normal.X() * axis[0] + normal.Y() * axis[1] + normal.Z() * axis[2];

                    if (Math.abs(alignment) < 1 - 1e-9) continue;

                    const offset = origin.X() * axis[0] + origin.Y() * axis[1] + origin.Z() * axis[2];

                    if (offset < capOffset - TOL) {
                        for (const cap of capFaces) {
                            cap.delete();
                        }

                        capFaces.length = 0;
                        capFaces.push(oc.TopoDS.Face_1(face));
                        capOffset = offset;
                    } else if (Math.abs(offset - capOffset) <= TOL) {
                        capFaces.push(oc.TopoDS.Face_1(face));
                    }
                } finally {
                    position?.delete();
                    fittedPlane?.delete();
                    planeHandle?.delete();
                    finder?.delete();
                    origin?.delete();
                    normal?.delete();
                    planeAxis?.delete();
                    plane?.delete();
                    adaptor?.delete();
                    face?.delete();
                    current?.delete();
                }
            }

            if (capFaces.length === 0) {
                throw new Error("extrude: no planar end face found");
            }

            if (capFaces.length === 1) {
                profile = capFaces[0];
            } else {
                // Extrude all end faces together.
                compound = new oc.TopoDS_Compound();
                builder = new oc.BRep_Builder();
                builder.MakeCompound(compound);

                for (const cap of capFaces) {
                    builder.Add(compound, cap);
                }

                profile = compound;
            }

            vector = new oc.gp_Vec_4(axis[0] * length, axis[1] * length, axis[2] * length);
            prism = new oc.BRepPrimAPI_MakePrism_1(profile, vector, true, true);

            if (!prism.IsDone()) throw new Error("Failed to extrude shape");

            const result = prism.Shape();

            if (result.IsNull()) {
                result.delete();
                throw new Error("Failed to extrude shape");
            }

            return this.store.register(result);
        } finally {
            prism?.delete();
            vector?.delete();
            compound?.delete();
            builder?.delete();

            for (const cap of capFaces) {
                cap.delete();
            }

            explorer.delete();

            this.store.delete(shapeId);
        }
    }

    public mirror(shapeId: number, origin: Point3, direction: Vector3): OcctShape {
        if (Math.hypot(direction[0], direction[1], direction[2]) === 0) throw new Error("Mirror direction cannot be zero");

        const { oc } = this;

        const transform = new oc.gp_Trsf_1();
        const point = new oc.gp_Pnt_3(origin[0], origin[1], origin[2]);
        const axisDirection = new oc.gp_Dir_4(direction[0], direction[1], direction[2]);
        const axis = new oc.gp_Ax1_2(point, axisDirection);
        let builder: BRepBuilderAPI_Transform | undefined;

        try {
            transform.SetMirror_2(axis);
            builder = new oc.BRepBuilderAPI_Transform_2(this.store.get(shapeId), transform, true);

            const result = builder.Shape();

            if (result.IsNull()) {
                result.delete();
                throw new Error("Failed to mirror shape");
            }

            return this.store.register(result);
        } finally {
            builder?.delete();
            axis.delete();
            axisDirection.delete();
            point.delete();
            transform.delete();
            this.store.delete(shapeId);
        }
    }
}
