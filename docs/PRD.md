# Product Requirements Document (PRD): SwiftUtils

## 1. Introduction
**Product Name:** SwiftUtils
**Vision:** To provide a comprehensive, high-performance, and secure utility hub for developers and general users, leveraging serverless principles and distributed systems architecture.
**Target Audience:** Software Engineers, Designers, and Power Users who need quick, reliable tools without finding 10 different websites.

## 2. Problem Statement
Users currently rely on fragmented tools for common tasks (one site for JSON formatting, another for PDF conversion, a third for secret sharing). These sites are often ad-heavy, slow, or insecure. SwiftUtils unifies these needs into a single, clean, API-first platform with mobile integration.

## 3. Functional Requirements

### 3.1 Core Functionality
- **Unified Interface:** A single responsive Web UI and Android App dashboard.
- **User Accounts:** Optional login via OAuth2/Email (Supabase Auth) for history and higher distinct rate limits.

### 3.2 Feature Modules

#### **Module A: URL & Link Management**
- **URL Shortener:** Convert long URLs to short, recognizable aliases.
- **QR Code Generation:** Generate QR codes for any shortened link.
- **Analytics:** Track click counts, basic geo-location, and referrer data.

#### **Module B: Security & Privacy**
- **Secure Pastebin:** Create text snippets that self-destruct after a specific time (TTL) or view count (Burn on Read).
- **Encryption:** Optional client-side encryption for snippets before submission.
- **Metadata Stripper:** Remove EXIF, GPS, and device data from uploaded images.

#### **Module C: Media & Documents**
- **Image Optimizer:** Compress images (WebP/JPEG) with granular quality controls (Low/Medium/High/Lossless).
- **Document Converter:**
    - PDF to Word/Markdown/Text.
    - Markdown to PDF/HTML.
- **OCR Engine:** Extract text from uploaded images or scanned documents.

#### **Module D: Developer Tools**
- **JSON Tools:** Formatter, Validator, Minifier, POJO Generator.
- **JWT Debugger:** Decode and verify structure (without verifying signature against private keys server-side).
- **Regex Tester:** Safe execution of regex patterns against input text.

### 3.3 Mobile App (Android)
- **Deep Linking:** Handle "Share" intents from other apps (e.g., share a photo from Gallery to SwiftUtils for compression).
- **Remote Dashboard:** View status of long-running jobs (e.g., video compression).
- **Push Notifications:** Alert user when a background job completes.

## 4. Non-Functional Requirements
- **Performance:** 
    - URL Redirects: < 50ms latency.
    - API Response: < 200ms for synchronous tools.
- **Reliability:** 99.9% Uptime. System must handle worker failures gracefully via DLQ and retries.
- **Scalability:** Capable of handling "thundering herd" scenarios for popular links.
- **Security:**
    - Rate Limiting (Token Bucket) to prevent abuse.
    - Input validation to prevent RCE or injection attacks during file processing.
    - No permanent storage of user secrets (Pastebin); strictly ephemeral.

## 5. Success Metrics
- Average latency for redirects.
- Successful job completion rate > 99%.
- Mobile app crash rate < 0.1%.
