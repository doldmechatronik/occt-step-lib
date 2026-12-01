import { OcctBooleansApi } from "./services/booleans";
import { OcctDrawApi } from "./services/draw";
import { OcctShapesApi } from "./services/shapes";
import { OcctTransformsApi } from "./services/transforms";
import { OcctXcafApi } from "./services/xcaf";
import { OcctWorkerClient } from "./workerClient";

let occtApi: OcctApi | undefined;
let loadingApi: Promise<OcctApi> | null = null;

class OcctApi {
    public readonly draw: OcctDrawApi;
    public readonly xcaf: OcctXcafApi;
    public readonly shapes: OcctShapesApi;
    public readonly transforms: OcctTransformsApi;
    public readonly booleans: OcctBooleansApi;

    constructor(private readonly worker: OcctWorkerClient) {
        this.draw = new OcctDrawApi(worker);
        this.xcaf = new OcctXcafApi(worker);
        this.shapes = new OcctShapesApi(worker);
        this.transforms = new OcctTransformsApi(worker);
        this.booleans = new OcctBooleansApi(worker);
    }

    public async dispose(): Promise<void> {
        await this.worker.dispose();

        if (occtApi === this) {
            occtApi = undefined;
        }

        if (loadingApi) {
            loadingApi = null;
        }
    }
}

export default async function getOcctApi(): Promise<OcctApi> {
    if (occtApi) {
        return occtApi;
    }

    if (!loadingApi) {
        loadingApi = OcctWorkerClient.create().then(worker => {
            occtApi = new OcctApi(worker);

            return occtApi;
        }).catch(error => {
            loadingApi = null;

            throw error;
        });
    }

    return loadingApi;
}

