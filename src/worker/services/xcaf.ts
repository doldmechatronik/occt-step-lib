import type { gp_Trsf, Handle_XCAFDoc_ColorTool, Handle_XCAFDoc_ShapeTool, OpenCascadeInstance, STEPControl_StepModelType, TDF_Label, TDF_LabelSequence, TopoDS_Shape, XCAFDoc_ColorTool, XCAFDoc_ColorType, XCAFDoc_ShapeTool } from "../../occt-step-lite";
import type { ImportResult, SceneNode } from "../../services/xcaf";
import type { ShapeStore } from "../shapeStore";
import { randomUUID } from "../../types";

const MATRIX_TOLERANCE = 1e-9;

interface MatrixDecomposition {
    rigidMatrix: number[];
    scale: [number, number, number];
    hasScale: boolean;
}

export class OcctWorkerXcafApi {
    private readonly stepCache = new Map<number, ImportResult>();

    constructor(private readonly oc: OpenCascadeInstance, private readonly store: ShapeStore) { }

    public writeStep(root: SceneNode): Uint8Array {
        const { oc } = this;

        const path = `/tmp/xcaf-${randomUUID()}.step`;

        const extendedString = new oc.TCollection_ExtendedString_1();
        const doc = new oc.TDocStd_Document(extendedString);
        const docHandle = new oc.Handle_TDocStd_Document_2(doc);
        const mainLabel = doc.Main();

        const shapeToolHandle = oc.XCAFDoc_DocumentTool.ShapeTool(mainLabel);
        const colorToolHandle = oc.XCAFDoc_DocumentTool.ColorTool(mainLabel);
        const shapeTool = shapeToolHandle.get();
        const colorTool = colorToolHandle.get();

        const progress = new oc.Message_ProgressRange_1();
        const writer = new oc.STEPCAFControl_Writer_1();

        try {
            const rootLabel = this.addNode(shapeTool, colorTool, root);

            try {
                shapeTool.UpdateAssemblies();

                const status = writer.Transfer_1(docHandle, oc.STEPControl_StepModelType.STEPControl_AsIs as STEPControl_StepModelType, null as unknown as string, progress);

                if (!status) {
                    throw new Error("STEP export: Transfer failed");
                }

                const writeStatus = writer.Write(path);

                if (writeStatus !== oc.IFSelect_ReturnStatus.IFSelect_RetDone) {
                    throw new Error(`STEP export: Write failed with status ${writeStatus}`);
                }

                return oc.FS.readFile(path, { encoding: "binary" }).slice();
            } finally {
                rootLabel.delete();
            }
        } finally {
            try {
                oc.FS.unlink(path);
            } catch { }

            writer.delete();
            progress.delete();
            colorToolHandle.delete();
            shapeToolHandle.delete();
            mainLabel.delete();
            docHandle.delete();
            extendedString.delete();
        }
    }

    public parseStep(data: Uint8Array): ImportResult {
        const hash = hashUint8Array(data);
        const cached = this.stepCache.get(hash);

        if (cached) {
            const shapesExist = (node: SceneNode): boolean => {
                if (node.shape && !this.store.has(node.shape.id)) {
                    return false;
                }

                for (let i = 0; i < node.children.length; i++) {
                    if (!shapesExist(node.children[i])) {
                        return false;
                    }
                }

                return true;
            };

            if (shapesExist(cached.root)) {
                return cached;
            }
        }

        const { oc } = this;

        const path = `/tmp/xcaf-${randomUUID()}.step`;
        oc.FS.writeFile(path, data);

        const progress = new oc.Message_ProgressRange_1();
        const extendedString = new oc.TCollection_ExtendedString_1();
        const doc = new oc.TDocStd_Document(extendedString);
        const docHandle = new oc.Handle_TDocStd_Document_2(doc);
        const reader = new oc.STEPCAFControl_Reader_1();

        let mainLabel: TDF_Label | undefined;
        let shapeToolHandle: Handle_XCAFDoc_ShapeTool | undefined;
        let colorToolHandle: Handle_XCAFDoc_ColorTool | undefined;
        let freeLabels: TDF_LabelSequence | undefined;

        try {
            reader.SetColorMode(true);
            reader.SetNameMode(true);
            reader.SetLayerMode(false);

            const readStatus = reader.ReadFile(path);

            if (readStatus !== oc.IFSelect_ReturnStatus.IFSelect_RetDone) {
                throw new Error(`STEP read failed with status ${readStatus}`);
            }

            if (!reader.Transfer_1(docHandle, progress)) {
                throw new Error("STEP transfer into XCAF document failed");
            }

            mainLabel = doc.Main();

            shapeToolHandle = oc.XCAFDoc_DocumentTool.ShapeTool(mainLabel);
            colorToolHandle = oc.XCAFDoc_DocumentTool.ColorTool(mainLabel);

            const shapeTool = shapeToolHandle.get();
            const colorTool = colorToolHandle.get();

            freeLabels = new oc.TDF_LabelSequence_1();
            shapeTool.GetFreeShapes(freeLabels);

            const root: SceneNode = { name: "root", isAssembly: true, children: [] };

            for (let i = 1; i <= freeLabels.Length(); i++) {
                const label = freeLabels.Value(i);
                try {
                    const node = this.labelToNode(colorTool, label);

                    if (node) {
                        root.children.push(node);
                    }
                } finally {
                    label.delete();
                }
            }

            const result: ImportResult = { root };
            this.stepCache.set(hash, result);

            return result;
        } finally {
            try {
                oc.FS.unlink(path);
            } catch { }

            freeLabels?.delete();
            colorToolHandle?.delete();
            shapeToolHandle?.delete();
            mainLabel?.delete();
            reader.delete();
            docHandle.delete();
            extendedString.delete();
            progress.delete();
        }
    }

    private addNode(shapeTool: XCAFDoc_ShapeTool, colorTool: XCAFDoc_ColorTool, node: SceneNode, bakedScale?: [number, number, number]): TDF_Label {
        const nativeShape = node.shape ? this.store.get(node.shape.id) : undefined;
        const scaledShape = nativeShape && bakedScale ? this.applyScaleToShape(nativeShape, bakedScale) : undefined;
        const label = scaledShape ? shapeTool.AddShape(scaledShape, false, false) : nativeShape ? shapeTool.AddShape(nativeShape, false, false) : shapeTool.NewShape();

        try {
            this.setLabelName(label, node.name);
            if (node.color) this.setLabelColor(colorTool, label, node.color);

            for (const child of node.children) {
                let childMatrix = child.matrix;
                let childScale: [number, number, number] | undefined;

                if (child.matrix) {
                    const decomposition = decomposeThreeMatrix(child.matrix);

                    if (decomposition.hasScale) {
                        if (!child.shape) {
                            throw new Error(`STEP export: scaled assembly "${child.name}" is not supported`);
                        }

                        childScale = decomposition.scale;
                        childMatrix = decomposition.rigidMatrix;
                    }
                }

                const childLabel = this.addNode(shapeTool, colorTool, child, childScale);

                try {
                    if (node.isAssembly) {
                        const trsf = new this.oc.gp_Trsf_1();

                        try {
                            if (childMatrix) {
                                applyMatrixToTrsf(trsf, childMatrix);
                            }

                            const location = new this.oc.TopLoc_Location_2(trsf);

                            try {
                                const componentLabel = shapeTool.AddComponent_1(label, childLabel, location);
                                componentLabel.delete();
                            } finally {
                                location.delete();
                            }
                        } finally {
                            trsf.delete();
                        }
                    }
                } finally {
                    childLabel.delete();
                }
            }

            return label;
        } finally {
            scaledShape?.delete();
        }
    }

    private applyScaleToShape(shape: TopoDS_Shape, scale: [number, number, number]): TopoDS_Shape {
        const transform = new this.oc.gp_GTrsf_1();

        try {
            transform.SetValue(1, 1, scale[0]);
            transform.SetValue(1, 2, 0);
            transform.SetValue(1, 3, 0);
            transform.SetValue(1, 4, 0);
            transform.SetValue(2, 1, 0);
            transform.SetValue(2, 2, scale[1]);
            transform.SetValue(2, 3, 0);
            transform.SetValue(2, 4, 0);
            transform.SetValue(3, 1, 0);
            transform.SetValue(3, 2, 0);
            transform.SetValue(3, 3, scale[2]);
            transform.SetValue(3, 4, 0);
            transform.SetForm();

            const builder = new this.oc.BRepBuilderAPI_GTransform_2(shape, transform, true);

            try {
                if (!builder.IsDone()) {
                    throw new Error(`STEP export: failed to apply scale (${scale[0]}, ${scale[1]}, ${scale[2]})`);
                }

                return builder.Shape();
            } finally {
                builder.delete();
            }
        } finally {
            transform.delete();
        }
    }

    private labelToNode(colorTool: XCAFDoc_ColorTool, label: TDF_Label, inheritedColor?: [number, number, number]): SceneNode | null {
        const { oc } = this;

        let realLabel = label;
        let referredLabel: TDF_Label | undefined;
        let matrix: number[] | undefined;

        try {
            if (oc.XCAFDoc_ShapeTool.IsReference(label)) {
                referredLabel = new oc.TDF_Label();
                oc.XCAFDoc_ShapeTool.GetReferredShape(label, referredLabel);
                realLabel = referredLabel;

                const loc = oc.XCAFDoc_ShapeTool.GetLocation(label);

                try {
                    if (!loc.IsIdentity()) {
                        const trsf = loc.Transformation();

                        try {
                            matrix = trsfToMatrixArray(trsf);
                        } finally {
                            trsf.delete();
                        }
                    }
                } finally {
                    loc.delete();
                }
            }

            const node: SceneNode = {
                name: this.getLabelName(realLabel) || "unnamed",
                color: this.getLabelColor(colorTool, realLabel) ?? inheritedColor,
                matrix,
                isAssembly: false,
                children: [],
            };

            let childLabels: TDF_LabelSequence | undefined;

            try {
                if (oc.XCAFDoc_ShapeTool.IsAssembly(realLabel)) {
                    childLabels = new oc.TDF_LabelSequence_1();
                    oc.XCAFDoc_ShapeTool.GetComponents(realLabel, childLabels, false);

                    node.isAssembly = true;
                } else if (oc.XCAFDoc_ShapeTool.IsCompound(realLabel)) {
                    childLabels = new oc.TDF_LabelSequence_1();

                    node.isAssembly = oc.XCAFDoc_ShapeTool.GetSubShapes(realLabel, childLabels) && childLabels.Length() > 0;
                }

                if (node.isAssembly) {
                    for (let i = 1; i <= childLabels!.Length(); i++) {
                        const childLabel = childLabels!.Value(i);

                        try {
                            const child = this.labelToNode(colorTool, childLabel, node.color);

                            if (child) {
                                node.children.push(child);
                            }
                        } finally {
                            childLabel.delete();
                        }
                    }
                }
            } finally {
                childLabels?.delete();
            }

            if (!node.isAssembly) {
                const shapeOut = new oc.TopoDS_Shape();
                const got = oc.XCAFDoc_ShapeTool.GetShape_1(realLabel, shapeOut);

                if (!got) {
                    shapeOut.delete();
                    return null;
                }

                node.shape = this.store.register(shapeOut);
            }

            return node;
        } finally {
            referredLabel?.delete();
        }
    }

    private getLabelName(label: TDF_Label): string {
        const { oc } = this;

        const genericAttr = new oc.Handle_TDF_Attribute_1();

        try {
            const found = label.FindAttribute_1(oc.TDataStd_Name.GetID(), genericAttr);
            if (!found || genericAttr.IsNull()) return "";

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const nameAttr: any = genericAttr.get();
            if (!nameAttr || typeof nameAttr.Get !== "function") return "";

            const extStr = nameAttr.Get();

            try {
                const ascii = new oc.TCollection_AsciiString_13(extStr, 0);

                try {
                    return ascii.ToCString();
                } finally {
                    ascii.delete();
                }
            } finally {
                extStr.delete?.();
            }
        } catch {
            return "";
        } finally {
            genericAttr.delete();
        }
    }

    private setLabelName(label: TDF_Label, name: string): void {
        const { oc } = this;
        const extStr = new oc.TCollection_ExtendedString_2(name, true);

        try {
            oc.TDataStd_Name.Set_1(label, extStr);
        } catch {
            console.warn(`occt-step-lib: failed to set label name "${name}"`);
        } finally {
            extStr.delete();
        }
    }

    private getLabelColor(colorTool: XCAFDoc_ColorTool, label: TDF_Label): [number, number, number] | undefined {
        const { oc } = this;

        const color = new oc.Quantity_Color_1();

        try {
            const hasColor = colorTool.GetColor_4(label, oc.XCAFDoc_ColorType.XCAFDoc_ColorSurf as XCAFDoc_ColorType, color) || colorTool.GetColor_4(label, oc.XCAFDoc_ColorType.XCAFDoc_ColorGen as XCAFDoc_ColorType, color);

            return hasColor ? [color.Red(), color.Green(), color.Blue()] : undefined;
        } catch {
            return undefined;
        } finally {
            color.delete();
        }
    }

    private setLabelColor(colorTool: XCAFDoc_ColorTool, label: TDF_Label, rgb: [number, number, number]): void {
        const { oc } = this;

        const color = new oc.Quantity_Color_3(rgb[0], rgb[1], rgb[2], oc.Quantity_TypeOfColor);

        try {
            colorTool.SetColor_2(label, color, oc.XCAFDoc_ColorType.XCAFDoc_ColorSurf as XCAFDoc_ColorType);
        } catch {
            console.warn("occt-step-lib: failed to set label color");
        } finally {
            color.delete();
        }
    }
}

function trsfToMatrixArray(trsf: gp_Trsf): number[] {
    const matrix = new Array<number>(16).fill(0);
    matrix[15] = 1;

    for (let row = 1; row <= 3; row++) {
        for (let col = 1; col <= 4; col++) {
            matrix[(col - 1) * 4 + row - 1] = trsf.Value(row, col);
        }
    }

    return matrix;
}

function applyMatrixToTrsf(trsf: gp_Trsf, m: number[]): void {
    // m is column-major (THREE.Matrix4 layout); gp_Trsf.SetValues wants
    // row-major 3x4 (a11,a12,a13,a14, a21,... a34).
    trsf.SetValues(
        m[0], m[4], m[8], m[12],
        m[1], m[5], m[9], m[13],
        m[2], m[6], m[10], m[14],
    );
}

function decomposeThreeMatrix(matrix: number[]): MatrixDecomposition {
    if (matrix.length !== 16) throw new Error(`Expected a 16-element transform matrix, received ${matrix.length}`);

    let sx = Math.hypot(matrix[0], matrix[1], matrix[2]);
    const sy = Math.hypot(matrix[4], matrix[5], matrix[6]);
    const sz = Math.hypot(matrix[8], matrix[9], matrix[10]);

    if (sx <= MATRIX_TOLERANCE || sy <= MATRIX_TOLERANCE || sz <= MATRIX_TOLERANCE) throw new Error(`STEP export: zero scale is not supported: (${sx}, ${sy}, ${sz})`);

    const determinant = matrix[0] * (matrix[5] * matrix[10] - matrix[6] * matrix[9]) - matrix[4] * (matrix[1] * matrix[10] - matrix[2] * matrix[9]) + matrix[8] * (matrix[1] * matrix[6] - matrix[2] * matrix[5]);

    if (determinant < 0) sx = -sx;

    const x0 = matrix[0] / sx;
    const x1 = matrix[1] / sx;
    const x2 = matrix[2] / sx;
    const y0 = matrix[4] / sy;
    const y1 = matrix[5] / sy;
    const y2 = matrix[6] / sy;
    const z0 = matrix[8] / sz;
    const z1 = matrix[9] / sz;
    const z2 = matrix[10] / sz;

    const xy = Math.abs(x0 * y0 + x1 * y1 + x2 * y2);
    const xz = Math.abs(x0 * z0 + x1 * z1 + x2 * z2);
    const yz = Math.abs(y0 * z0 + y1 * z1 + y2 * z2);

    if (xy > MATRIX_TOLERANCE || xz > MATRIX_TOLERANCE || yz > MATRIX_TOLERANCE) throw new Error("STEP export: matrix contains shear");

    const scale: [number, number, number] = [sx, sy, sz];
    const hasScale = Math.abs(sx - 1) > MATRIX_TOLERANCE || Math.abs(sy - 1) > MATRIX_TOLERANCE || Math.abs(sz - 1) > MATRIX_TOLERANCE;
    const rigidMatrix = [x0, x1, x2, 0, y0, y1, y2, 0, z0, z1, z2, 0, matrix[12], matrix[13], matrix[14], 1];

    return { rigidMatrix, scale, hasScale };
}

function hashUint8Array(bytes: Uint8Array): number {
    let hash = 0x811c9dc5;

    for (let i = 0; i < bytes.length; i++) {
        hash ^= bytes[i];
        hash = Math.imul(hash, 0x01000193);
    }

    return hash >>> 0;
}
