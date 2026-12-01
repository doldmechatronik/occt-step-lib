/**
 * Opaque reference to a TopoDS_Shape owned by the OCCT Web Worker.
 *
 * `native` is a worker-side shape id rather than a
 * TopoDS_Shape JavaScript wrapper. Application code should treat it as opaque.
 */
export interface OcctShape {
    /** @internal Worker-side shape id. */
    id: number;
}

export type Point3 = [number, number, number];
export type Vector3 = [number, number, number];

export interface LineEdgeDefinition {
    type: "line";
    start: Point3;
    end: Point3;
}

export interface ArcThroughTwoPointsAndTangentEdgeDefinition {
    type: "arcThroughTwoPointsAndTangent";
    start: Point3;
    tangentVec: Vector3;
    end: Point3;
}

export type EdgeDefinition = LineEdgeDefinition | ArcThroughTwoPointsAndTangentEdgeDefinition;

export function randomUUID(): string {
    if (typeof crypto.randomUUID === "function") return crypto.randomUUID();

    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);

    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;

    const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0"));

    return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10).join("")}`;
}
