import type { FetchText } from './types.js';

export const REPO = 'maven-central-java-ecosystem-mcp';
export const BASE_URL = 'https://search.maven.org/solrsearch/select';
export const BUNDLE_URL = `https://mcp.zovo.one/buy/bundle?src=gh.${REPO}`;
export const CHECK_URL = 'https://www.mcpstamp.com/check/';
export const SERVICES_URL = 'https://www.mcpstamp.com/services/#audit';
export const FREE_SERVERS_URL = 'https://www.mcpstamp.com/free-servers/';

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InputError';
  }
}

interface MavenDoc {
  id: string;
  g: string;
  a: string;
  v?: string;
  latestVersion?: string;
  p?: string;
  timestamp?: number;
  versionCount?: number;
  ec?: string[];
  tags?: string[];
}

interface MavenResponse {
  response?: {
    numFound?: number;
    start?: number;
    docs?: MavenDoc[];
  };
}

function sanitizeCoord(val: string, label: string): string {
  const clean = val.trim();
  if (!/^[A-Za-z0-9._-]{1,128}$/.test(clean)) {
    throw new InputError(`Invalid ${label} "${val}". Example: "com.google.guava" or "guava".`);
  }
  return clean;
}

function sanitizeClassName(val: string): string {
  const clean = val.trim();
  if (!/^[A-Za-z0-9_.$]{2,200}$/.test(clean)) {
    throw new InputError(`Invalid Java class name "${val}". Example: "JUnit" or "org.junit.Test".`);
  }
  return clean;
}

function formatTimestamp(ms?: number): string | null {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return null;
  return new Date(ms).toISOString();
}

function summarizeDoc(d: MavenDoc) {
  const version = d.v ?? d.latestVersion ?? null;
  return {
    id: d.id,
    group_id: d.g,
    artifact_id: d.a,
    version,
    packaging: d.p ?? 'jar',
    version_count: d.versionCount ?? null,
    updated_at: formatTimestamp(d.timestamp),
    extensions: d.ec ?? [],
    central_url: version
      ? `https://central.sonatype.com/artifact/${encodeURIComponent(d.g)}/${encodeURIComponent(d.a)}/${encodeURIComponent(version)}`
      : `https://central.sonatype.com/artifact/${encodeURIComponent(d.g)}/${encodeURIComponent(d.a)}`,
  };
}

async function queryMaven(fetchText: FetchText, params: URLSearchParams, cacheTtl = 1800) {
  params.set('wt', 'json');
  const url = `${BASE_URL}?${params.toString()}`;
  const raw = await fetchText(url, { cacheTtl });
  const parsed = JSON.parse(raw) as MavenResponse;
  const docs = parsed.response?.docs ?? [];
  const numFound = parsed.response?.numFound ?? docs.length;
  return { url, docs, numFound };
}

export async function searchMavenArtifacts(
  fetchText: FetchText,
  args: { query: string; limit?: number; start?: number }
): Promise<Record<string, unknown> & { summary: string }> {
  const q = args.query.trim();
  if (q.length < 2) throw new InputError('query must be at least 2 characters.');
  const rows = Math.min(Math.max(args.limit ?? 15, 1), 50);
  const start = Math.max(args.start ?? 0, 0);
  const params = new URLSearchParams({ q, rows: String(rows), start: String(start) });
  const { url, docs, numFound } = await queryMaven(fetchText, params, 900);
  const artifacts = docs.map(summarizeDoc);

  return {
    summary: `Found ${numFound.toLocaleString('en-US')} Maven Central artifacts for "${q}" (returning ${artifacts.length}; top match: ${artifacts[0]?.id ?? 'none'}).`,
    query: q,
    total_matches: numFound,
    start,
    returned_count: artifacts.length,
    artifacts,
    source: url,
  };
}

export async function getArtifactVersions(
  fetchText: FetchText,
  args: { group_id: string; artifact_id: string; limit?: number }
): Promise<Record<string, unknown> & { summary: string }> {
  const g = sanitizeCoord(args.group_id, 'group_id');
  const a = sanitizeCoord(args.artifact_id, 'artifact_id');
  const rows = Math.min(Math.max(args.limit ?? 20, 1), 100);
  const params = new URLSearchParams({ q: `g:${g} AND a:${a}`, core: 'gav', rows: String(rows) });
  const { url, docs, numFound } = await queryMaven(fetchText, params, 1800);
  const versions = docs.map((d) => ({
    version: d.v ?? d.latestVersion ?? null,
    packaging: d.p ?? 'jar',
    updated_at: formatTimestamp(d.timestamp),
    extensions: d.ec ?? [],
  }));

  return {
    summary: `${g}:${a} has ${numFound.toLocaleString('en-US')} published versions on Maven Central (returning ${versions.length}; latest: ${versions[0]?.version ?? 'none'}).`,
    group_id: g,
    artifact_id: a,
    total_versions: numFound,
    versions,
    source: url,
  };
}

export async function searchByGroupId(
  fetchText: FetchText,
  args: { group_id: string; limit?: number; start?: number }
): Promise<Record<string, unknown> & { summary: string }> {
  const g = sanitizeCoord(args.group_id, 'group_id');
  const rows = Math.min(Math.max(args.limit ?? 20, 1), 50);
  const start = Math.max(args.start ?? 0, 0);
  const params = new URLSearchParams({ q: `g:${g}`, rows: String(rows), start: String(start) });
  const { url, docs, numFound } = await queryMaven(fetchText, params, 1800);
  const artifacts = docs.map(summarizeDoc);

  return {
    summary: `Group "${g}" contains ${numFound.toLocaleString('en-US')} artifacts on Maven Central (returning ${artifacts.length}).`,
    group_id: g,
    total_artifacts: numFound,
    start,
    returned_count: artifacts.length,
    artifacts,
    source: url,
  };
}

export async function searchByClassName(
  fetchText: FetchText,
  args: { class_name: string; limit?: number }
): Promise<Record<string, unknown> & { summary: string }> {
  const cls = sanitizeClassName(args.class_name);
  const rows = Math.min(Math.max(args.limit ?? 15, 1), 50);
  const prefix = cls.includes('.') ? 'fc' : 'c';
  const params = new URLSearchParams({ q: `${prefix}:${cls}`, rows: String(rows) });
  const { url, docs, numFound } = await queryMaven(fetchText, params, 1800);
  const artifacts = docs.map(summarizeDoc);

  return {
    summary: `Found ${numFound.toLocaleString('en-US')} Maven artifacts matching class "${cls}" (${prefix} lookup; returning ${artifacts.length}).`,
    class_name: cls,
    lookup_mode: prefix === 'fc' ? 'fully_qualified_class' : 'simple_class_name',
    total_matches: numFound,
    returned_count: artifacts.length,
    artifacts,
    source: url,
  };
}

export async function getLatestArtifactCoords(
  fetchText: FetchText,
  args: { group_id: string; artifact_id: string }
): Promise<Record<string, unknown> & { summary: string }> {
  const g = sanitizeCoord(args.group_id, 'group_id');
  const a = sanitizeCoord(args.artifact_id, 'artifact_id');
  const params = new URLSearchParams({ q: `g:${g} AND a:${a}`, rows: '1' });
  const { url, docs } = await queryMaven(fetchText, params, 1800);
  const top = docs[0];
  if (!top) {
    throw new InputError(`Artifact ${g}:${a} was not found on Maven Central.`);
  }
  const version = top.latestVersion ?? top.v ?? 'UNKNOWN';
  const packaging = top.p ?? 'jar';
  const mavenXml = `<dependency>\n  <groupId>${g}</groupId>\n  <artifactId>${a}</artifactId>\n  <version>${version}</version>\n</dependency>`;
  const gradleKotlin = `implementation("${g}:${a}:${version}")`;
  const gradleGroovy = `implementation '${g}:${a}:${version}'`;
  const sbt = `libraryDependencies += "${g}" % "${a}" % "${version}"`;

  return {
    summary: `Latest Maven Central coordinates for ${g}:${a} are version ${version} (${packaging}, ${top.versionCount ?? 1} published versions).`,
    group_id: g,
    artifact_id: a,
    latest_version: version,
    packaging,
    version_count: top.versionCount ?? null,
    updated_at: formatTimestamp(top.timestamp),
    coordinates: {
      gav: `${g}:${a}:${version}`,
      maven_xml: mavenXml,
      gradle_kotlin: gradleKotlin,
      gradle_groovy: gradleGroovy,
      sbt,
    },
    central_url: `https://central.sonatype.com/artifact/${encodeURIComponent(g)}/${encodeURIComponent(a)}/${encodeURIComponent(version)}`,
    source: url,
  };
}
