import { WorkspaceContextService } from "../jsonLanguageTypes.js";
import { normalizeId } from "../parser/jsonParser.js";
import { CacheConfiguration } from "../utils/cacheConfiguration.js";
import { LruTtlCache } from "../utils/lruTtlCache.js";
import { JsonSchemaMappingService } from "./jsonSchemaMappingService.js";
import { JSONSchemaService, ResolvedSchema } from "./jsonSchemaService.js";
import { PromiseConstructor } from "../jsonLanguageTypes.js";

export class JsonSchemaDirectoryService {
    private readonly schemas = new LruTtlCache<string, JSONSchemaService>(CacheConfiguration.SchemaDirectory);

    public constructor(
        private readonly mappingService: JsonSchemaMappingService,
        private readonly contextService?: WorkspaceContextService,
        private readonly promiseConstructor?: PromiseConstructor
    ) { }

    public getResolvedSchema(uri: string): PromiseLike<ResolvedSchema | undefined> {
        const id = normalizeId(uri);

        let schemaService = this.schemas.get(id);
        if (!schemaService) {
            schemaService = new JSONSchemaService(this.mappingService, this.contextService, this.promiseConstructor);
            schemaService.registerExternalSchema({ uri: id });
            this.schemas.set(id, schemaService);
        }

        return schemaService.getResolvedSchema(id);
    }

    public notifySchemaChanged(uri: string) {
        let changed = false;
        this.schemas.foreach(x => changed ||= x.onResourceChange(uri));
        return changed;
    }

    public dispose(): void {
        this.schemas.dispose();
    }
}