import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshPhysicalMaterial } from "three";
import { LineMaterial, LineSegments2, LineSegmentsGeometry } from "three/examples/jsm/Addons.js";
import type { OcctShape } from "../types";
import type { OcctWorkerClient } from "../workerClient";
import { WorkerMethods } from "../workerProtocol";

export interface ImportOptions {
    /** Linear deflection for tessellation in world units. Default 0.1. */
    linearDeflection?: number;
    /** Angular deflection in radians. Default 0.5. */
    angularDeflection?: number;
}

export interface DrawOptions {
    /** Shape color. */
    color?: [number, number, number];
    /** Wire color. */
    wireColor?: [number, number, number];
    /** Wire width in pixels, per LineMaterial convention. */
    wireWidth?: number;
}

export interface BuildOptions extends ImportOptions, DrawOptions { }

export interface ShapeThreeData {
    /** Triangulated surface, ready for a BufferGeometry. */
    faces: {
        positions: Float32Array;
        normals: Float32Array;
        indices?: Uint32Array;
    };
    /**
   * Wireframe, as a flat array of segment endpoint pairs
   * (x0,y0,z0, x1,y1,z1, x0,y0,z0, x1,y1,z1, ...) — directly consumable
   * by three.js LineSegmentsGeometry.setPositions() for a Line2 wireframe.
   */
    wireSegments: Float32Array;
}

export class OcctDrawApi {
    constructor(private readonly worker: OcctWorkerClient) { }

    public async drawShape(shape: OcctShape, options: BuildOptions = {}): Promise<Group> {
        const data = await this.tessellateShape(shape, options);

        return this.drawTessellation(data, options);
    }

    public tessellateShape(shape: OcctShape, options: ImportOptions = {}): Promise<ShapeThreeData> {
        return this.worker.call<ShapeThreeData>(WorkerMethods.drawTessellateShape, [shape.id, options]);
    }

    public drawTessellation(data: ShapeThreeData, options: DrawOptions = {}): Group {
        const group = new Group();
        const color = options.color ?? [1, 1, 1];

        const geometry = new BufferGeometry();
        geometry.setAttribute("position", new BufferAttribute(data.faces.positions, 3));
        geometry.setAttribute("normal", new BufferAttribute(data.faces.normals, 3));

        if (data.faces.indices) {
            geometry.setIndex(new BufferAttribute(data.faces.indices, 1));
        }

        const material = new MeshPhysicalMaterial({
            color: new Color(color[0], color[1], color[2]),
            polygonOffset: true,
            polygonOffsetFactor: 1,
            polygonOffsetUnits: 2,
            roughness: 0.4,
            clearcoat: 1,
            clearcoatRoughness: 0.5,
        });

        const mesh = new Mesh(geometry, material);
        group.add(mesh);

        if (data.wireSegments.length > 0) {
            const wireGeometry = new LineSegmentsGeometry();
            wireGeometry.setPositions(data.wireSegments);

            const wireColor = options.wireColor ?? [0, 0, 0];
            const wireMaterial = new LineMaterial({
                color: new Color(wireColor[0], wireColor[1], wireColor[2]).getHex(),
                linewidth: 1,
            });

            const wireLine = new LineSegments2(wireGeometry, wireMaterial);
            wireLine.computeLineDistances();
            group.add(wireLine);
        }

        return group;
    }
}
