import type { OpenCascadeInstance, STEPControl_StepModelType } from "../../../occt-step-lite";
import type { ShapeStore } from "../../shapeStore";
import { randomUUID, type OcctShape } from "../../../types";

export class OcctWorkerShapesIoApi {
    constructor(private readonly oc: OpenCascadeInstance, private readonly store: ShapeStore) { }

    public fromStep(bytes: Uint8Array): OcctShape {
        const { oc } = this;

        const path = `/tmp/shape-${randomUUID()}.step`;
        const progress = new oc.Message_ProgressRange_1();
        const reader = new oc.STEPControl_Reader_1();

        try {
            oc.FS.writeFile(path, bytes);
            const status = reader.ReadFile(path);

            if (status !== oc.IFSelect_ReturnStatus.IFSelect_RetDone) {
                throw new Error(`STEP read failed with status ${status}`);
            }

            if (!reader.TransferRoots(progress)) {
                throw new Error("STEP transfer failed");
            }

            const shape = reader.OneShape();

            if (shape.IsNull()) {
                shape.delete();
                throw new Error("STEP transfer produced an empty shape");
            }

            return this.store.register(shape);
        } finally {
            try {
                oc.FS.unlink(path);
            } catch { }

            reader.delete();
            progress.delete();
        }
    }

    public toStep(shapeId: number): Uint8Array {
        const { oc } = this;

        const path = `/tmp/shape-${randomUUID()}.step`;
        const progress = new oc.Message_ProgressRange_1();
        const writer = new oc.STEPControl_Writer_1();

        try {
            const status = writer.Transfer(this.store.get(shapeId), oc.STEPControl_StepModelType.STEPControl_AsIs as STEPControl_StepModelType, true, progress);

            if (status !== oc.IFSelect_ReturnStatus.IFSelect_RetDone) {
                throw new Error("STEP transfer failed");
            }

            const writeStatus = writer.Write(path);

            if (writeStatus !== oc.IFSelect_ReturnStatus.IFSelect_RetDone) {
                throw new Error("Failed to export STEP file");
            }

            return oc.FS.readFile(path, { encoding: "binary" }).slice();
        } finally {
            writer.delete();
            progress.delete();

            try {
                oc.FS.unlink(path);
            } catch { }
        }
    }

    public fromBrep(bytes: Uint8Array): OcctShape {
        const { oc } = this;

        const path = `/tmp/shape-${randomUUID()}.brepbin`;
        const progress = new oc.Message_ProgressRange_1();
        const shape = new oc.TopoDS_Shape();

        try {
            oc.FS.writeFile(path, bytes);
            const success = oc.BinTools.Read_2(shape, path, progress);

            if (!success || shape.IsNull()) {
                throw new Error("Failed to read binary BREP");
            }

            return this.store.register(shape);
        } catch (error) {
            shape.delete();

            throw error;
        } finally {
            progress.delete();

            try {
                oc.FS.unlink(path);
            } catch { }
        }
    }

    public toBrepBinary(shapeId: number): Uint8Array {
        const { oc } = this;

        const path = `/tmp/shape-${randomUUID()}.brepbin`;
        const progress = new oc.Message_ProgressRange_1();

        try {
            const success = oc.BinTools.Write_3(this.store.get(shapeId), path, progress);

            if (!success) {
                throw new Error("Failed to write binary BREP");
            }

            return oc.FS.readFile(path, { encoding: "binary" }).slice();
        } finally {
            progress.delete();

            try {
                oc.FS.unlink(path);
            } catch { }
        }
    }
}
