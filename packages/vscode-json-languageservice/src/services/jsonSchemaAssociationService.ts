import { URI } from "vscode-uri";
import { createRegex } from "../utils/glob.js";
import { LruTtlCache } from "../utils/lruTtlCache.js";
import { CacheConfiguration } from "../utils/cacheConfiguration.js";
import { SchemaConfiguration } from "../jsonLanguageTypes.js";
import { normalizeId } from "../parser/jsonParser.js";

const BANG = '!';
const PATH_SEP = '/';

interface IGlobWrapper {
    regexp: RegExp;
    include: boolean;
}

class FilePatternAssociation {
    private readonly globWrappers: IGlobWrapper[];

    constructor(pattern: string[], private readonly folderUri: string | undefined, private readonly uris: string[]) {
        this.globWrappers = [];
        try {
            for (let patternString of pattern) {
                const include = patternString[0] !== BANG;
                if (!include) {
                    patternString = patternString.substring(1);
                }
                if (patternString.length > 0) {
                    if (patternString[0] === PATH_SEP) {
                        patternString = patternString.substring(1);
                    }
                    this.globWrappers.push({
                        regexp: createRegex('**/' + patternString, { extended: true, globstar: true }),
                        include: include,
                    });
                }
            };
            if (folderUri) {
                folderUri = normalizeResourceForMatching(folderUri);
                if (!folderUri.endsWith('/')) {
                    folderUri = folderUri + '/';
                }
                this.folderUri = folderUri;
            }
        } catch (e) {
            this.globWrappers.length = 0;
            this.uris = [];
        }
    }

    public matchesPattern(fileName: string): boolean {
        if (this.folderUri && !fileName.startsWith(this.folderUri)) {
            return false;
        }
        let match = false;
        for (const { regexp, include } of this.globWrappers) {
            if (regexp.test(fileName)) {
                match = include;
            }
        }
        return match;
    }

    public getURIs() {
        return this.uris;
    }
}

export class JsonSchemaAssociationService {
    private filePatternAssociations: FilePatternAssociation[] = [];
    private readonly resolutionCache = new LruTtlCache<string, string[]>(CacheConfiguration.SchemaAssociations);

    public setFilePatternAssociations(configurations: SchemaConfiguration[]) {
        this.filePatternAssociations = [];
        for (const config of configurations) {
            if (config.fileMatch && config.fileMatch.length) {
                this.filePatternAssociations.push(new FilePatternAssociation(config.fileMatch, config.folderUri, [normalizeId(config.uri)]));
            }
        }
    }

    public getAssociatedSchemas(resource: string): string[] {
        const normalizedResource = normalizeResourceForMatching(resource);

        const cachedResult = this.resolutionCache.get(normalizedResource);
        if (cachedResult) {
            return cachedResult
        }

        const result = this.doGetAssociatedSchemas(normalizedResource);
        this.resolutionCache.set(normalizedResource, result);
        return result;
    }

    private doGetAssociatedSchemas(normalizedResource: string): string[] {
        const seen: { [schemaId: string]: boolean } = Object.create(null);
        const schemas: string[] = [];
        for (const entry of this.filePatternAssociations) {
            if (entry.matchesPattern(normalizedResource)) {
                for (const schemaId of entry.getURIs()) {
                    if (!seen[schemaId]) {
                        schemas.push(schemaId);
                        seen[schemaId] = true;
                    }
                }
            }
        }
        return schemas;
    }

    public notifyResourceRemoved(resource: string) {
        const normalizedResource = normalizeResourceForMatching(resource);
        this.resolutionCache.delete(normalizedResource);
    }

    public dispose() {
        this.resolutionCache.dispose();
    }
}

function normalizeResourceForMatching(resource: string): string {
    // remove queries and fragments, normalize drive capitalization
    try {
        return URI.parse(resource).with({ fragment: null, query: null }).toString(true);
    } catch (e) {
        return resource;
    }
}