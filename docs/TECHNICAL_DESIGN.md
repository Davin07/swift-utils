# Technical Design Document: SwiftUtils

## 1. System Architecture

### 1.1 High-Level Diagram
The system follows an **Event-Driven Microservices Architecture** to decouple ingestion from processing.

```mermaid
graph TD
    Client[Web / Android] -->|HTTPS/WSS| Gateway[API Gateway]
    Gateway -->|Auth & Rate Limit| Orchestrator[Orchestrator Service]
    Gateway -->|Short Links| DevSec[Dev & Security Worker]
    
    Orchestrator -->|State Updates| DB[(PostgreSQL)]
    Orchestrator -->|Publish Job| Kafka{Redpanda/Kafka}
    
    Kafka -->|Topic: media-tasks| MediaWorker[Media Worker]
    Kafka -->|Topic: dev-tasks| DevSec
    
    MediaWorker -->|Fetch/Upload| Storage[Supabase Storage]
    MediaWorker -->|Job Complete| Kafka
    
    DevSec -->|Cache/TTL| Redis[(Redis)]
    
    Orchestrator -->|Task Status| Redis
```

### 1.2 Component Responsibilities

1.  **API Gateway (Spring Cloud Gateway)**
    -   **Entry Point:** Routes `/api/**` traffic.
    -   **Security:** Validates JWTs (Supabase Auth).
    -   **Resilience:** Implements Resilience4j Circuit Breakers and Redis-based Rate Limiting.

2.  **Orchestrator Service (Spring Boot)**
    -   **Job Manager:** Acts as the SAGA coordinator for multi-stage pipelines.
    -   **API:** Exposes GraphQL and REST endpoints for job creation/monitoring.
    -   **Persistence:** Stores job lifecycle state (`CREATED`, `QUEUED`, `PROCESSING`, `DONE`) in Postgres.

3.  **Media Worker (Spring Boot)**
    -   **Role:** Heavy compute consumer.
    -   **Scalability:** Independent scaling based on Kafka lag.
    -   **Libraries:** Apache Tika (Extraction), TwelveMonkeys (ImageIO), FFMpeg Wrapper (Video).

4.  **Dev & Security Worker (Spring Boot)**
    -   **Role:** fast, I/O bound tasks.
    -   **Pastebin:** Writes encrypted snippets to Redis with explicit TTL.
    -   **URL Shortener:** Hashing logic (Base62) and checks against collision in Postgres/Redis.

---

## 2. Infrastructure Design (Oracle Cloud Always Free)

### 2.1 Compute Resources
-   **Instance:** 1x VM.Standard.A1.Flex (Arm64).
    -   **Specs:** 4 OCPUs, 24 GB RAM.
    -   **OS:** Oracle Linux 8 / Ubuntu 22.04.

### 2.2 Containerization & Orchestration
-   **Docker Compose:** Used for the "Single Host" deployment since we are on one powerful VM.
-   **Networking:** Internal Docker network `swift_net` for service-to-service communication.
-   **Gateway:** Ports 80/443 exposed via Caddy or Nginx reverse proxy.

### 2.3 Middleware (Self-Hosted)
-   **Messaging:** **Redpanda** (Kafka API compatible).
    -   *Why:* Single binary, low memory footprint, highly performant on Arm.
-   **Caching:** **Redis** (Dockerized).

### 2.4 Middleware (Managed)
-   **Database:** Supabase (PostgreSQL).
-   **Object Storage:** Supabase Storage (S3 API).

---

## 3. Data Model

### 3.1 PostgreSQL Schema
**Table: `jobs`**
| Column            | Type      | Description                            |
| :---------------- | :-------- | :------------------------------------- |
| `id`              | UUID (PK) | Unique Job ID (v7 time-ordered)        |
| `user_id`         | UUID      | Owner (nullable for anon)              |
| `status`          | ENUM      | PENDING, PROCESSING, COMPLETED, FAILED |
| `pipeline_config` | JSONB     | e.g., `["OCR", "TRANSLATE"]`           |
| `created_at`      | TIMESTAMP | Audit                                  |

**Table: `url_mappings`**
| Column         | Type             | Description     |
| :------------- | :--------------- | :-------------- |
| `alias`        | VARCHAR(10) (PK) | The short code  |
| `original_url` | TEXT             | Destination     |
| `click_count`  | BIGINT           | Analytics       |
| `expires_at`   | TIMESTAMP        | Optional expiry |

### 3.2 Redis Key Strategy
-   **Session:** `auth:token:{userId}` (TTL: 24h)
-   **Pastebin:** `paste:{id}` (TTL: variable)
-   **Rate Limit:** `rl:{ip}:{endpoint}` (TTL: 1m)
-   **Job Progress:** `job:{id}:progress` (Pub/Sub channel for WebSockets)

---

## 4. API Design Strategies

### 4.1 Internal Communication (gRPC)
Used for synchronous inter-service checks (e.g., Gateway checking if a Short URL exists before routing).
```protobuf
service UrlService {
  rpc ResolveUrl (UrlRequest) returns (UrlResponse);
}
```

### 4.2 External Communication (GraphQL & REST)
-   **REST:** File uploads (Multipart) and Link redirection.
    -   `POST /api/v1/upload` -> Returns `file_id`.
    -   `GET /s/{alias}` -> 302 Redirect.
-   **GraphQL:** Complex data fetching.
    -   `query { job(id: "xyz") { status, progress, resultUrl } }`
    -   `subscription { jobUpdated(id: "xyz") { status } }`

---

## 5. Security Architecture

### 5.1 Authentication
-   **Supabase Auth:** Handles Email/Password & OAuth.
-   **Gateway:** Verifies JWT signature and extracts functionality permissions (RBAC).

### 5.2 Input Sanitation
-   **File Processing:** All uploads processed in a sandboxed environment (containerized workers) to prevent "ImageTragick" style exploits.
-   **SSRf Protection:** URL shortener validates destination URLs against a blocklist (no internal IPs).

## 6. Deployment Strategy
1.  **Build:** GitHub Actions builds Docker images (Arm64 target).
2.  **Push:** Push images to GitHub Container Registry (GHCR).
3.  **Deploy:** SSH into Oracle VM, `docker-compose pull && docker-compose up -d`.
