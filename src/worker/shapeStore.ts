import type { TopoDS_Shape } from "../occt-step-lite";
import type { OcctShape } from "../types";

export class ShapeStore {
    private readonly shapes = new Map<number, TopoDS_Shape>();
    private nextId = 1;

    public register(shape: TopoDS_Shape): OcctShape {
        const id = this.nextId++;

        this.shapes.set(id, shape);

        return { id };
    }

    public has(id: number): boolean {
        return this.shapes.has(id);
    }

    public get(id: number): TopoDS_Shape {
        const shape = this.shapes.get(id);

        if (!shape) {
            throw new Error(`Unknown or deleted OCCT shape ${id}`);
        }

        return shape;
    }

    public delete(id: number): void {
        const shape = this.shapes.get(id);

        if (!shape) return;

        this.shapes.delete(id);
        shape.delete();
    }

    public clear(): void {
        for (const shape of this.shapes.values()) {
            shape.delete();
        }

        this.shapes.clear();
    }
}
