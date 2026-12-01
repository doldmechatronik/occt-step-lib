import type { OpenCascadeInstance } from "../../occt-step-lite";
import type { OcctShape } from "../../types";
import type { ShapeStore } from "../shapeStore";

export class OcctWorkerBooleansApi {
    constructor(private readonly oc: OpenCascadeInstance, private readonly store: ShapeStore) { }

    public difference(shapeId: number, shapeIds: number[]): OcctShape {
        if (shapeIds.length === 0) return { id: shapeId }; // Return the original shape

        const { oc } = this;

        const argumentsList = new oc.TopTools_ListOfShape_1();
        const toolsList = new oc.TopTools_ListOfShape_1();
        const builder = new oc.BRepAlgoAPI_Cut_1();
        const progress = new oc.Message_ProgressRange_1();

        try {
            argumentsList.Append_1(this.store.get(shapeId));

            for (const toolShapeId of shapeIds) {
                toolsList.Append_1(this.store.get(toolShapeId));
            }

            builder.SetArguments(argumentsList);
            builder.SetTools(toolsList);
            builder.Build(progress);

            if (builder.HasErrors()) {
                throw new Error("Boolean difference failed");
            }

            const result = builder.Shape();

            if (result.IsNull()) {
                result.delete();
                throw new Error("Boolean union produced a null shape");
            }

            return this.store.register(result);
        } finally {
            progress.delete();
            builder.delete();
            toolsList.delete();
            argumentsList.delete();

            this.deleteInputShapes(shapeIds);
        }
    }

    public union(shapeIds: number[]): OcctShape {
        if (shapeIds.length === 0) throw new Error("Union requires at least one shape");
        if (shapeIds.length === 1) return { id: shapeIds[0] };

        const { oc } = this;

        const argumentsList = new oc.TopTools_ListOfShape_1();
        const toolsList = new oc.TopTools_ListOfShape_1();
        const builder = new oc.BRepAlgoAPI_Fuse_1();
        const progress = new oc.Message_ProgressRange_1();

        try {
            argumentsList.Append_1(this.store.get(shapeIds[0]));

            for (let i = 1; i < shapeIds.length; i++) {
                toolsList.Append_1(this.store.get(shapeIds[i]));
            }

            builder.SetArguments(argumentsList);
            builder.SetTools(toolsList);
            builder.Build(progress);

            if (builder.HasErrors()) throw new Error("Boolean union failed");

            const result = builder.Shape();

            if (result.IsNull()) {
                result.delete();
                throw new Error("Boolean union produced a null shape");
            }

            return this.store.register(result);
        } finally {
            progress.delete();
            builder.delete();
            toolsList.delete();
            argumentsList.delete();

            this.deleteInputShapes(shapeIds);
        }
    }

    private deleteInputShapes(shapeIds: number[]): void {
        for (const shapeId of new Set(shapeIds)) {
            this.store.delete(shapeId);
        }
    }
}
