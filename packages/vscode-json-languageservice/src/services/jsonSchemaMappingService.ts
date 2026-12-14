import { JSONSchema } from "../jsonSchema.js";
import { normalizeId } from "../parser/jsonParser.js";
import { schemaContributions } from "./configuration.js";
import { toDiagnostic, UnresolvedSchema } from "./jsonSchemaService.js";
import { ErrorCode, SchemaConfiguration, SchemaRequestService } from "../jsonLanguageTypes.js";
import { URI } from "vscode-uri";
import { PromiseConstructor } from "../jsonLanguageTypes.js";

import * as l10n from '@vscode/l10n';
import * as Strings from '../utils/strings.js';
import * as Json from 'jsonc-parser';

export class JsonSchemaMappingService {
    private schemaConfiguration: Record<string, SchemaConfiguration[]> = {}
    private availableSchemas: string[] = [];

    constructor(
        private readonly promise: PromiseConstructor,
        private readonly requestService?: SchemaRequestService
    ) { }

    public setSchemaConfiguration(schemas: SchemaConfiguration[]) {
        this.schemaConfiguration = {};
        this.availableSchemas = [...Object.keys(schemaContributions.schemas!)];

        for (const schema of schemas) {
            const id = normalizeId(schema.uri);
            const existing = this.schemaConfiguration[id];
            if (existing) {
                existing.push(schema);
            } else {
                this.schemaConfiguration[id] = [schema];
                this.availableSchemas.push(id);
            }
        }
    }

    public getSchemaContent(uri: string): PromiseLike<UnresolvedSchema> {
        const normalizedUri = normalizeId(uri);

        const contributed = schemaContributions.schemas![normalizedUri];
        if (contributed) {
            return this.promise.resolve(new UnresolvedSchema(contributed, []));
        }

        const configured = this.schemaConfiguration[normalizedUri];
        if (configured) {
            if (configured.length > 1) {
                throw new Error(l10n.t('Multiple sources configured for schema \'{0}\', assignment is ambiguous.', uri));
            }

            if (configured[0].schema) {
                return this.promise.resolve(new UnresolvedSchema(configured[0].schema, []));
            }

            if (configured[0].retrievalUri) {
                return this.loadSchema(configured[0].retrievalUri);
            }
        }

        return this.loadSchema(uri);
    }

    public getAvailableSchemas(): string[] {
        return this.availableSchemas;
    }

    private loadSchema(url: string): PromiseLike<UnresolvedSchema> {
        if (!this.requestService) {
            const errorMessage = l10n.t('Unable to load schema from \'{0}\'. No schema request service available', toDisplayString(url));
            return this.promise.resolve(new UnresolvedSchema(<JSONSchema>{}, [toDiagnostic(errorMessage, ErrorCode.SchemaResolveError, url)]));
        }
        return this.requestService(url).then(
            content => {
                if (!content) {
                    const errorMessage = l10n.t('Unable to load schema from \'{0}\': No content.', toDisplayString(url));
                    return new UnresolvedSchema(<JSONSchema>{}, [toDiagnostic(errorMessage, ErrorCode.SchemaResolveError, url)]);
                }
                const errors = [];
                if (content.charCodeAt(0) === 65279) {
                    errors.push(toDiagnostic(l10n.t('Problem reading content from \'{0}\': UTF-8 with BOM detected, only UTF 8 is allowed.', toDisplayString(url)), ErrorCode.SchemaResolveError, url));
                    content = content.trimStart();
                }

                let schemaContent: JSONSchema = {};
                const jsonErrors: Json.ParseError[] = [];
                schemaContent = Json.parse(content, jsonErrors);
                if (jsonErrors.length) {
                    errors.push(toDiagnostic(l10n.t('Unable to parse content from \'{0}\': Parse error at offset {1}.', toDisplayString(url), jsonErrors[0].offset), ErrorCode.SchemaResolveError, url));
                }
                return new UnresolvedSchema(schemaContent, errors);
            },
            (error: any) => {
                let { message, code } = error;
                if (typeof message !== 'string') {
                    let errorMessage = error.toString() as string;
                    const errorSplit = error.toString().split('Error: ');
                    if (errorSplit.length > 1) {
                        // more concise error message, URL and context are attached by caller anyways
                        errorMessage = errorSplit[1];
                    }
                    if (Strings.endsWith(errorMessage, '.')) {
                        errorMessage = errorMessage.substr(0, errorMessage.length - 1);
                    }
                    message = errorMessage;
                }
                let errorCode = ErrorCode.SchemaResolveError;
                if (typeof code === 'number' && code < 0x10000) {
                    errorCode += code;
                }
                const errorMessage = l10n.t('Unable to load schema from \'{0}\': {1}.', toDisplayString(url), message);
                return new UnresolvedSchema(<JSONSchema>{}, [toDiagnostic(errorMessage, errorCode, url)]);
            }
        );
    }
}

function toDisplayString(url: string) {
	try {
		const uri = URI.parse(url);
		if (uri.scheme === 'file') {
			return uri.fsPath;
		}
	} catch (e) {
		// ignore
	}
	return url;
}