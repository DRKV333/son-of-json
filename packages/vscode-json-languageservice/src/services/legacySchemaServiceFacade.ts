import { WorkspaceContextService } from "../jsonLanguageTypes.js";
import { JSONDocument, normalizeId } from "../parser/jsonParser.js";
import { JsonSchemaAssociationService } from "./jsonSchemaAssociationService.js";
import { JsonSchemaDirectoryService } from "./jsonSchemaDirectoryService.js";
import { JsonSchemaMappingService } from "./jsonSchemaMappingService.js";
import { IJSONSchemaService, ResolvedSchema } from "./jsonSchemaService.js";
import { PromiseConstructor } from "../jsonLanguageTypes.js";
import { URI } from "vscode-uri";

export class LegacySchemaServiceFacade implements IJSONSchemaService {

    public constructor(
        private readonly schemaDirectory: JsonSchemaDirectoryService,
        private readonly schemaAssociation: JsonSchemaAssociationService,
        private readonly schemaMapping: JsonSchemaMappingService,
        private readonly promiseConstructor: PromiseConstructor,
        private readonly contextService?: WorkspaceContextService
    ) { }

    public getSchemaForResource(resource: string, document?: JSONDocument): PromiseLike<ResolvedSchema | undefined> {
        if (document) {
            // first use $schema if present
            let schemeId = this.getSchemaFromProperty(resource, document);
            if (schemeId) {
                const id = normalizeId(schemeId);
                return this.schemaDirectory.getResolvedSchema(id);
            }
        }

        const associatedId = this.schemaAssociation.getAssociatedSchemas(resource);

        if (associatedId.length > 0) {
            return this.schemaDirectory.getResolvedSchema(associatedId[0]); // TODO: Combine schemas, is there is more then one.
        }

        return this.promiseConstructor.resolve(undefined);
    }

    public getRegisteredSchemaIds(filter?: (scheme: string) => boolean): string[] {
        return this.schemaMapping.getAvailableSchemas().filter(id => {
            const scheme = URI.parse(id).scheme;
            return scheme !== 'schemaservice' && (!filter || filter(scheme));
        });
    }

    private getSchemaFromProperty(resource: string, document: JSONDocument): string | undefined {
        if (document.root?.type === 'object') {
            for (const p of document.root.properties) {
                if (p.keyNode.value === '$schema' && p.valueNode?.type === 'string') {
                    let schemaId = p.valueNode.value;
                    if (this.contextService && !/^\w[\w\d+.-]*:/.test(schemaId)) { // has scheme
                        schemaId = this.contextService.resolveRelativePath(schemaId, resource);
                    }
                    return schemaId;
                }
            }
        }
        return undefined;
    }
}