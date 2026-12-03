# Maven Central Java package registry MCP server

Live Maven Central Solr Search API access for Java, Kotlin, and Scala artifact search, version history, group audits, class lookups, and build coordinates over Model Context Protocol (MCP). Engineering and AppSec teams can inspect JVM dependencies with zero API keys and zero sign-up. It connects right away.

## Hosted endpoint

Point any Streamable HTTP MCP client at the free hosted Cloudflare Worker endpoint.

```text
https://maven-central-java-ecosystem-mcp.lipmichal.workers.dev/mcp
```

## Available tools

| Tool | Purpose |
| --- | --- |
| `search_maven_artifacts` | Search Maven Central artifacts by keyword with latest version and release timestamps |
| `get_artifact_versions` | List published versions for a Maven groupId and artifactId ordered newest first |
| `search_by_group_id` | List all artifacts published under a specific Maven groupId |
| `search_by_class_name` | Find Maven Central JARs containing a simple or fully qualified Java class name |
| `get_latest_artifact_coords` | Resolve the latest version and return Maven XML, Gradle Kotlin, Gradle Groovy, and SBT coordinates |

## Client configuration

Add the remote URL to Claude Desktop, Cursor, or VS Code MCP settings.

```json
{
  "mcpServers": {
    "maven-central-java-ecosystem": {
      "url": "https://maven-central-java-ecosystem-mcp.lipmichal.workers.dev/mcp"
    }
  }
}
```

## Run locally over stdio

You can also run the server locally on Node 20 or newer over stdio.

```bash
npm install
npm run build
npm start
```

## Compliance and reliability

Every upstream request queries `search.maven.org/solrsearch/select` with a polite `User-Agent` header (`mcpstamp-maven/1.0 (hello@mcpstamp.com)`) and automatic retry on transient network or 5xx errors. Cloudflare edge caching applies only to HTTP 2xx responses, so upstream faults don't linger in cache. All five tools declare read-only, non-destructive, idempotent, open-world annotations, and the Worker negotiates protocol version `2026-07-28` down to the SDK version cleanly.

## More MCP Servers and Readiness Check

This server belongs to the public MCP directory maintained by MCPStamp and Zovo.

- [Free live-data MCP directory](https://www.mcpstamp.com/free-servers/) with hosted keyless endpoints and client setup guides.
- [Free MCP readiness checker](https://www.mcpstamp.com/check/) to score any MCP server for Claude, ChatGPT, and registry submission.
- [MCP Readiness Audit ($490)](https://www.mcpstamp.com/services/#audit) for teams shipping a production server who want a hands-on security, schema, and store review.
- [Zovo Pro MCP Bundle ($39 one-time)](https://mcp.zovo.one/buy/bundle?src=gh.maven-central-java-mcp) with hosted commercial servers and priority endpoints.
