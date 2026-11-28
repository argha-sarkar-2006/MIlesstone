export default function HomePage() {
  return (
    <main style={{ fontFamily: "system-ui, sans-serif", padding: "2rem", lineHeight: 1.6 }}>
      <h1>MilestoneLock Backend API (`/api/v1`)</h1>
      <ul>
        <li>
          <a href="/docs">Swagger UI (`/docs`)</a>
        </li>
        <li>
          <a href="/api/v1/openapi.json">OpenAPI 3.0.3 JSON (`/api/v1/openapi.json`)</a>
        </li>
        <li>
          <a href="/api/v1/health">Health Check (`/api/v1/health`)</a>
        </li>
      </ul>
    </main>
  );
}
