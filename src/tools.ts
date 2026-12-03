// Tool registry shared by the stdio and Cloudflare Worker entries.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  getArtifactVersions,
  getLatestArtifactCoords,
  InputError,
  REPO,
  searchByClassName,
  searchByGroupId,
  searchMavenArtifacts,
} from './core.js';
import type { FetchText } from './types.js';

export const VERSION = '1.0.0';

export const META = {
  alias: 'maven-central-java-ecosystem',
  metaDescription:
    'Live Maven Central Solr Search API for Java and JVM artifact discovery, version history, group audits, class lookups, and dependency coordinates over MCP.',
  intro:
    'Live Maven Central package intelligence for Java, Kotlin, and Scala engineering, SBOM auditing, dependency upgrades, and class resolution.',
};

export const TOOL_INFO = [
  {
    name: 'search_maven_artifacts',
    blurb: 'Search Maven Central artifacts by keyword with latest version, packaging, and release timestamp.',
  },
  {
    name: 'get_artifact_versions',
    blurb: 'List published release versions for a Maven groupId and artifactId ordered from newest to oldest.',
  },
  {
    name: 'search_by_group_id',
    blurb: 'Audit all Maven Central artifacts published under a specific organization or groupId.',
  },
  {
    name: 'search_by_class_name',
    blurb: 'Find Maven Central JARs containing a simple or fully qualified Java class name.',
  },
  {
    name: 'get_latest_artifact_coords',
    blurb: 'Resolve the latest artifact version and return copy-ready Maven XML, Gradle, and SBT coordinates.',
  },
];

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

function ok(data: Record<string, unknown> & { summary: string }) {
  return {
    content: [{ type: 'text' as const, text: `${data.summary}\n\n${JSON.stringify(data, null, 2)}` }],
    structuredContent: data,
  };
}

function fail(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return {
    isError: true,
    content: [{ type: 'text' as const, text: `${e instanceof InputError ? 'Error' : 'Upstream Maven Central API error'}: ${msg}` }],
  };
}

const wrap = <A>(fn: (a: A) => Promise<Record<string, unknown> & { summary: string }>) => async (a: A) => {
  try {
    return ok(await fn(a));
  } catch (e) {
    return fail(e);
  }
};

export function createServer(fetchText: FetchText): McpServer {
  const server = new McpServer({ name: REPO, version: VERSION });

  server.registerTool(
    'search_maven_artifacts',
    {
      title: 'Search Maven Central artifacts',
      description: 'Search Maven Central by keyword and return matching Java and JVM artifacts with latest versions and release dates.',
      inputSchema: {
        query: z.string().min(2).describe('Search query (e.g. "guice", "jackson-databind", "spring-boot").'),
        limit: z.number().int().min(1).max(50).optional().describe('Maximum artifacts to return (default 15).'),
        start: z.number().int().min(0).optional().describe('Pagination offset (default 0).'),
      },
      annotations: { title: 'Search Maven Central artifacts', ...RO },
    },
    wrap((a: any) => searchMavenArtifacts(fetchText, a))
  );

  server.registerTool(
    'get_artifact_versions',
    {
      title: 'Get Maven artifact versions',
      description: 'List published release versions and timestamps for a Maven groupId and artifactId.',
      inputSchema: {
        group_id: z.string().min(1).describe('Maven groupId (e.g. "com.google.guava", "org.apache.logging.log4j").'),
        artifact_id: z.string().min(1).describe('Maven artifactId (e.g. "guava", "log4j-core").'),
        limit: z.number().int().min(1).max(100).optional().describe('Maximum versions to return (default 20).'),
      },
      annotations: { title: 'Get Maven artifact versions', ...RO },
    },
    wrap((a: any) => getArtifactVersions(fetchText, a))
  );

  server.registerTool(
    'search_by_group_id',
    {
      title: 'Search Maven artifacts by group ID',
      description: 'List artifacts published under a Maven groupId to audit an organization portfolio.',
      inputSchema: {
        group_id: z.string().min(1).describe('Maven groupId (e.g. "org.springframework.boot", "io.netty").'),
        limit: z.number().int().min(1).max(50).optional().describe('Maximum artifacts to return (default 20).'),
        start: z.number().int().min(0).optional().describe('Pagination offset (default 0).'),
      },
      annotations: { title: 'Search Maven artifacts by group ID', ...RO },
    },
    wrap((a: any) => searchByGroupId(fetchText, a))
  );

  server.registerTool(
    'search_by_class_name',
    {
      title: 'Search Maven artifacts by Java class name',
      description: 'Locate Maven Central artifacts providing a simple class name or fully qualified Java class name.',
      inputSchema: {
        class_name: z.string().min(2).describe('Simple or fully qualified class name (e.g. "JUnit" or "com.fasterxml.jackson.databind.ObjectMapper").'),
        limit: z.number().int().min(1).max(50).optional().describe('Maximum artifacts to return (default 15).'),
      },
      annotations: { title: 'Search Maven artifacts by Java class name', ...RO },
    },
    wrap((a: any) => searchByClassName(fetchText, a))
  );

  server.registerTool(
    'get_latest_artifact_coords',
    {
      title: 'Get latest Maven artifact coordinates',
      description: 'Resolve the latest Maven Central version and generate Maven XML, Gradle Kotlin, Gradle Groovy, and SBT snippets.',
      inputSchema: {
        group_id: z.string().min(1).describe('Maven groupId (e.g. "com.google.guava").'),
        artifact_id: z.string().min(1).describe('Maven artifactId (e.g. "guava").'),
      },
      annotations: { title: 'Get latest Maven artifact coordinates', ...RO },
    },
    wrap((a: any) => getLatestArtifactCoords(fetchText, a))
  );

  return server;
}
