import { describe, expect, it } from 'vitest';
import {
  getArtifactVersions,
  getLatestArtifactCoords,
  InputError,
  searchByClassName,
  searchByGroupId,
  searchMavenArtifacts,
} from '../src/core.js';
import { normalizeProtocolVersion } from '../src/worker.js';
import { TOOL_INFO } from '../src/tools.js';
import type { FetchText } from '../src/types.js';

const SEARCH_JSON = JSON.stringify({
  response: {
    numFound: 979,
    start: 0,
    docs: [
      {
        id: 'com.google.inject:guice',
        g: 'com.google.inject',
        a: 'guice',
        latestVersion: '7.0.0',
        p: 'jar',
        timestamp: 1700000000000,
        versionCount: 42,
        ec: ['.jar', '.pom'],
      },
    ],
  },
});

const VERSIONS_JSON = JSON.stringify({
  response: {
    numFound: 2,
    start: 0,
    docs: [
      { id: 'com.google.guava:guava:33.4.8-jre', g: 'com.google.guava', a: 'guava', v: '33.4.8-jre', p: 'bundle', timestamp: 1744651522422, ec: ['.jar', '.pom'] },
      { id: 'com.google.guava:guava:33.4.7-jre', g: 'com.google.guava', a: 'guava', v: '33.4.7-jre', p: 'bundle', timestamp: 1744000000000, ec: ['.jar', '.pom'] },
    ],
  },
});

const GROUP_JSON = JSON.stringify({
  response: {
    numFound: 3,
    start: 0,
    docs: [
      { id: 'com.google.guava:guava', g: 'com.google.guava', a: 'guava', latestVersion: '33.4.8-jre', p: 'bundle', versionCount: 150, timestamp: 1744651522422 },
      { id: 'com.google.guava:failureaccess', g: 'com.google.guava', a: 'failureaccess', latestVersion: '1.0.3', p: 'bundle', versionCount: 4, timestamp: 1740000000000 },
    ],
  },
});

const CLASS_JSON = JSON.stringify({
  response: {
    numFound: 22,
    start: 0,
    docs: [
      { id: 'junit:junit:4.13.2', g: 'junit', a: 'junit', v: '4.13.2', p: 'jar', timestamp: 1613224594000 },
    ],
  },
});

const EMPTY_JSON = JSON.stringify({ response: { numFound: 0, start: 0, docs: [] } });

const mockFetch: FetchText = async (url) => {
  if (url.includes('core=gav')) return VERSIONS_JSON;
  if (url.includes('q=c%3A') || url.includes('q=fc%3A')) return CLASS_JSON;
  if (url.includes('missing')) return EMPTY_JSON;
  if (url.includes('q=g%3Acom.google.guava+AND+a%3Aguava') || url.includes('q=g%3Acom.google.guava%20AND%20a%3Aguava')) return GROUP_JSON;
  if (url.includes('q=g%3Acom.google.guava')) return GROUP_JSON;
  if (url.includes('q=guice')) return SEARCH_JSON;
  throw new Error('HTTP 404');
};

describe('maven-central-java-ecosystem-mcp', () => {
  it('registers all 5 tools', () => {
    expect(TOOL_INFO).toHaveLength(5);
  });

  it('searches Maven Central artifacts by keyword', async () => {
    const res = await searchMavenArtifacts(mockFetch, { query: 'guice' });
    expect(res.total_matches).toBe(979);
    expect((res.artifacts as Array<{ artifact_id: string }>)[0].artifact_id).toBe('guice');
  });

  it('rejects short search query', async () => {
    await expect(searchMavenArtifacts(mockFetch, { query: 'a' })).rejects.toThrow(InputError);
  });

  it('lists artifact versions via core=gav', async () => {
    const res = await getArtifactVersions(mockFetch, { group_id: 'com.google.guava', artifact_id: 'guava' });
    expect(res.total_versions).toBe(2);
    expect((res.versions as Array<{ version: string }>)[0].version).toBe('33.4.8-jre');
  });

  it('rejects invalid group_id', async () => {
    await expect(getArtifactVersions(mockFetch, { group_id: 'bad group!', artifact_id: 'guava' })).rejects.toThrow(InputError);
  });

  it('searches artifacts by group_id', async () => {
    const res = await searchByGroupId(mockFetch, { group_id: 'com.google.guava' });
    expect(res.total_artifacts).toBe(3);
    expect(res.returned_count).toBe(2);
  });

  it('searches by simple class name using c: prefix', async () => {
    const res = await searchByClassName(mockFetch, { class_name: 'JUnit' });
    expect(res.lookup_mode).toBe('simple_class_name');
    expect(res.source).toContain('c%3AJUnit');
  });

  it('searches by fully qualified class name using fc: prefix', async () => {
    const res = await searchByClassName(mockFetch, { class_name: 'org.junit.Test' });
    expect(res.lookup_mode).toBe('fully_qualified_class');
    expect(res.source).toContain('fc%3Aorg.junit.Test');
  });

  it('rejects invalid class name', async () => {
    await expect(searchByClassName(mockFetch, { class_name: 'bad class!' })).rejects.toThrow(InputError);
  });

  it('returns Maven XML, Gradle, and SBT coordinates for latest version', async () => {
    const res = await getLatestArtifactCoords(mockFetch, { group_id: 'com.google.guava', artifact_id: 'guava' });
    expect(res.latest_version).toBe('33.4.8-jre');
    const coords = res.coordinates as Record<string, string>;
    expect(coords.maven_xml).toContain('<artifactId>guava</artifactId>');
    expect(coords.gradle_kotlin).toBe('implementation("com.google.guava:guava:33.4.8-jre")');
  });

  it('throws InputError when artifact is not found', async () => {
    await expect(getLatestArtifactCoords(mockFetch, { group_id: 'com.missing', artifact_id: 'none' })).rejects.toThrow(InputError);
  });

  it('normalizes future MCP protocol version headers cleanly', () => {
    const req = new Request('https://example.com/mcp', {
      method: 'POST',
      headers: { 'mcp-protocol-version': '2026-07-28' },
    });
    expect(normalizeProtocolVersion(req).headers.get('mcp-protocol-version')).not.toBe('2026-07-28');
  });
});
