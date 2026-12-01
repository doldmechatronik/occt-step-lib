import initOpenCascade, { type OpenCascadeInstance } from "./occt-step-lite";
import openCascadeWasmUrl from "./occt-step-lite/occt-step-lite.wasm?url";

// import initOpenCascade, { type OpenCascadeInstance } from "./occt-step-full";
// import openCascadeWasmUrl from "./occt-step-full/opencascade.full.wasm?url";

let instance: OpenCascadeInstance | null = null;
let loading: Promise<OpenCascadeInstance> | null = null;

export async function getOCCT(): Promise<OpenCascadeInstance> {
    if (instance) return instance;
    if (!loading) {
        // @ts-expect-error The generated Emscripten initializer type does not expose locateFile consistently.
        loading = initOpenCascade({
            locateFile(path: string) {
                return path.endsWith(".wasm") ? openCascadeWasmUrl : path;
            },
        }).then(oc => {
            instance = oc;
            return oc;
        }).catch(error => {
            loading = null;
            throw error;
        });
    }
    return loading;
}
