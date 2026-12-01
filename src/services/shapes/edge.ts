import type { ArcThroughTwoPointsAndTangentEdgeDefinition, LineEdgeDefinition, Point3, Vector3 } from "../../types";

export class OcctShapesEdgeApi {
    public line(start: Point3, end: Point3): LineEdgeDefinition {
        return { type: "line", start, end };
    }

    public arcThroughTwoPointsAndTangent(start: Point3, tangentVec: Vector3, end: Point3): ArcThroughTwoPointsAndTangentEdgeDefinition {
        return { type: "arcThroughTwoPointsAndTangent", start, tangentVec, end };
    }
}
