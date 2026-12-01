import type { OcctShape } from "../types";
import { copyForTransfer, type OcctWorkerClient } from "../workerClient";
import { WorkerMethods } from "../workerProtocol";

export interface SceneNode {
    /** Display name (part or assembly name from the STEP file / user-assigned). */
    name: string;
    /** RGB color 0..1, if this node has an explicit color assignment. */
    color?: [number, number, number];
    /** Local 4x4 transform relative to the parent node, column-major. */
    matrix?: number[];
    /** True for assembly/group nodes; false for leaf part nodes. */
    isAssembly?: boolean;
    /** Present on leaf nodes: opaque reference to worker-owned geometry. */
    shape?: OcctShape;
    children: SceneNode[];
}

export interface ImportResult {
    root: SceneNode;
}

export class OcctXcafApi {
    constructor(private readonly worker: OcctWorkerClient) { }

    public async parseStep(data: Uint8Array): Promise<ImportResult> {
        const transferable = copyForTransfer(data);

        return this.worker.call<ImportResult>(WorkerMethods.xcafParseStep, [transferable], [transferable.buffer]);
    }

    public writeStep(root: SceneNode): Promise<Uint8Array> {
        return this.worker.call<Uint8Array>(WorkerMethods.xcafWriteStep, [root]);
    }
}
