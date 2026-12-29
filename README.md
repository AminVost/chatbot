# VOST AI
A lightweight bilingual AI workspace, built with Vite and native JavaScript, served on Vercel. Includes streaming chat, image understanding, speech-to-text, text-to-speech and safety models. Persian uses self-hosted Vazirmatn Variable and logical CSS layout. English LTR is available.

## Setup
`npm install`, `npm test`, `npm run build`. For full local API development use `npx vercel dev` with environment variables. The Vite development server alone does not run Vercel functions.

Set GROQ_API_KEY and ZAI_API_KEY as server-only secrets. Authentication uses Neon Auth and PostgreSQL; users do not supply provider keys. Do not commit secrets. Provider limits and plan availability apply. Model catalog is fetched live from Groq's models endpoint; enterprise/preview models may be unavailable. Voice generation supports English and Saudi Arabic, not Persian. Uploads capped to fit Vercel request size. Chat histories and settings are stored locally in the browser; attachments are not persisted. Clearing site data removes histories. Requests are sent to the selected provider, Groq or Z.ai, subject to its policy.

## NAVA 2
Adaptive mobile navigation, safe-area layout, touch controls, searchable model catalog, conversation renaming, accessible focus and reduced motion. TTS input follows the documented 200-character limit; account terms must be accepted by the account owner.

## NAVA 2.1
Text-to-speech voice selection, per-model voice preference, sample texts, character progress, cancellation, validated WAV, responsive keyboard handling, frame-scheduled streaming with final Markdown rendering, and scroll preservation. Live Orpheus requests require the account's accepted terms and available quota.

## Accounts (3.0)
Managed Neon Auth with Google and verified email, user-specific local conversation history, server-side JWT validation, UTC daily per-user request quotas (default 20; owner exempt from app quotas), account blocking, admin audit logs, and a responsive admin panel. Provider limits still apply to all users. Google shared credentials and shared SMTP are development-grade; configure production OAuth client and SMTP before public launch. Set DATABASE_URL, NEON_AUTH_BASE_URL, NEON_AUTH_JWKS_URL, VITE_NEON_AUTH_URL and GROQ_API_KEY. No workspace code or client API key is used.

### First-party authentication
Auth requests now use the official framework-neutral Neon Auth server proxy with first-party secure HttpOnly cookies. The Google callback completes the verifier exchange on the same origin. API handlers verify the current server session. Set NEON_AUTH_COOKIE_SECRET (32+ random characters). Existing Google-only accounts can set a password using the email OTP password reset flow.

## Chat UX 3.2
Incremental turn rendering keeps existing conversation DOM in place. A controlled smooth scroll reveals each submitted turn, follows streaming only while the reader is at the bottom, and stops when the reader scrolls up. ResizeObserver handles dynamic layout changes, including mobile keyboard and Markdown. A bilingual waiting/processing/writing indicator reflects stream events without exposing reasoning content. Copy-code controls and reduced-motion support included.

## Searchable dropdowns
Tom Select powers model, transcription language and speech voice selectors. Search supports labels and model IDs, with keyboard navigation, theme and RTL styling, and instance cleanup when switching tools.

## Z.ai integration
Set ZAI_API_KEY server-side. Only GLM-4.7-Flash, GLM-4.5-Flash and GLM-4.6V-Flash (documented free models) are enabled, with provider-prefixed IDs, independent routing and SSE usage monitoring. Z.ai app-wide per-model protection: 150 attempts/day UTC and 5/minute, including owner. User quotas remain shared with Groq; attempts count even when provider returns an error. Paid models are not enabled. Apply nava_zai_usage migration before deployment. Provider rate limits may be lower or change; 429 is surfaced without retry storms. Admin sees observed tokens and attempts, not a provider billing statement.

### Z.ai overload recovery
For HTTP 429 with provider code 1305 only, retry the selected model at most twice with bounded backoff (0.8s, 1.6s, respecting short Retry-After). GLM-4.7-Flash may then fall back once to the free GLM-4.5-Flash. Vision never falls back to text. No retry for billing, quota, permission, network, or interrupted streams. Each provider attempt is reserved and recorded separately; each logical chat turn counts once toward the user quota. One shared 55-second upstream deadline and disconnect cancellation apply. Successful response headers expose actual model and attempt count; frontend records actual model in chat history.

## VOST AI 4.0 — rebrand
Blue/indigo visual identity, responsive layout refinements, approved orbit artwork optimized to WebP, vector VA icon, new favicon and metadata. Existing nava.* browser storage, database schema, API routes, OAuth origin, provider model identifiers, retry behavior and quotas intentionally remain unchanged to preserve accounts and conversation histories.

### 4.1 — custom domain and mobile flow
Production hosts: https://ai.aminvost.ir and https://nava-groq-chatbot.vercel.app. Both are explicitly allowlisted for auth; Neon trusted origins must include both. Cookies and local chat history are origin-scoped; sign in again on the new domain. New transparent WebP hero, compact safe-area dock, dynamic composer and jump control, no automatic mobile keyboard on new chat. Existing API, quota and database behavior unchanged.

### 4.2 — PWA mobile layout
Manifest, 180px Apple icon, 192/512px install icons and a network-first offline fallback. API/auth/chat content is never cached by the service worker. Standalone iOS uses the large viewport, not the dynamic viewport, with a measured keyboard-aware layout; browser/Android use visual viewport. Safe area is applied once, root stays in normal flow. Supports portrait/phone landscape, reduced motion and pinch zoom. Physical iOS/Android installation tests remain necessary.

### Security hardening
Apply migrations/002-security.sql before deploying. Existing owner is bound to the verified database identity; the email alone cannot confer admin access. Auth requests use strict route payloads and same-origin redirects, hashed fixed-window rate limits; authenticated non-admin generation 30/min and catalog 60/min, in addition to existing daily quotas. Groq IDs are checked against the cached account catalog (known-model fallback only when unavailable); Z.ai remains free-only. Markdown is restricted to safe formatting, no embedded form or app action attributes. No user history or existing quota rows are migrated. Provider keys must be rotated if exposed; database rate limit records require retention maintenance.

### Getting started
Bilingual help page accessible from navigation and the empty chat, task-based example prompts without auto-submission, model-specific descriptions in the library and a single-line purpose in the selector. New or unrecognized active models receive a conservative description based on the supported operation. Existing authentication, quotas and provider routing are unchanged.

### OpenRouter free integration (staged)
Before deployment apply migrations/003-openrouter.sql and set OPENROUTER_API_KEY as a server-only secret. The live catalog filters :free and openrouter/free, explicit zero pricing and text output modalities; no stale catalog fallback. Provider max_price=0 and data_collection=deny restrict routing; this may reduce availability. All OR models share 50 attempts/day UTC and 20/minute internal fixed windows, including owner and failed attempts; actual provider limits/account use may differ. One fallback to free auto for text-only 502/503, never for 429 or image model, no cross-provider automatic transfer. Counts are local observed usage, not billing. No audio/image generation is added by this integration. Git auto deployments disabled for openrouter-integration branch; do not merge until real-key tests and migration are completed.

### Audio picker compatibility
Audio selection intentionally has no HTML accept filter, so iOS Files and Android document providers can expose MP3 files even when MIME metadata is wrong. The selected file is validated by supported extension and size on the client and server, with a MIME fallback for extensionless files on the client. Maximum 3 MB raw audio (4 MB base64 plus JSON overhead within the existing 4.1 MB application request cap); longer files still need compression/splitting. Groq Whisper models and account quotas are unchanged. Audio is sent with the correct multipart MIME type.

### Alternative UI — /gemini
A separate same-origin route inspired by Gemini Neural Expressive, with VOST branding, full-width mobile drawer, pill composer, attachment/tool sheet and collapsible desktop sidebar. Existing APIs, history, account and usage are shared; no new model capabilities. Main route keeps original layout. OAuth returns to the fixed alternate route when explicitly requested, without allowing arbitrary redirects. PWA offline fallback includes the alternative route. No new dependencies.
The alternative route has its own PWA manifest/start URL for installation and a mobile export action in the drawer. It shares the same authenticated origin and service worker.

Gemini layout refinement: leading model picker, compact one-row composer that expands for attachments and longer text, direct transcription shortcut (not Gemini Live), calmer gradient greeting with expandable examples, grouped tool navigation, profile/settings row and anchored desktop tool menu. No new backend, model or quota behavior; scoped to the alternate route.

### Default design
The Gemini-inspired layout is now canonical at `/`. `/gemini` remains a compatible alias (including existing PWA installs). `/classic` is the optional previous design; the sidebar link switches both ways in-place and keeps the current account, chat, input draft and selected model. Busy generation/authentication prevents switching. OAuth returns to the fixed classic route only when requested. Both alternate URLs are noncanonical/noindex; new PWA installs start at `/`.

### Startup splash
The critical HTML/CSS splash uses the existing VOST SVG logo and a tiny independent startup script. It appears before the main bundle, honors saved theme/language and reduced motion, and fades once the app mounts (bounded font wait). Authentication/model loading continues with the existing header loader. A 12-second stalled-load message and retry prevent a permanent animated blank screen. No new dependencies or remote assets.


### NVIDIA Build trial (internal evaluation only)
Set `NVIDIA_API_KEY` as a server-side sensitive server-side Vercel environment variable. The `nv/` namespace avoids collisions with existing providers. Only an authenticated administrator can discover and invoke allowlisted models, and only when their exact upstream ID occurs in the live account catalog. A conservative shared app limit of 20 requests/minute applies even to the administrator (not an NVIDIA quota guarantee). No paid fallback. The trial is not licensed for production/end-user serving; use only for development/evaluation.

This integration covers chat/text, image-to-text and the existing safety operation. NVIDIA's separate specialized endpoints (Cosmos image/video generation, audio enhancement, video analysis, translation, classification/scoring, PII extraction, tabular/relational models, protein design) require different payloads and tool interfaces; they are not exposed as chat models. Additional model IDs must be confirmed against their official free endpoint and live account catalog before enabling. No credential is stored in this repository.

NVIDIA Lab in the administrator's model library provides six separate JSON API tools for decision, routing, PII detection (synthetic data only), translation and structured-data prediction. They are restricted to internal administrator evaluation and share the same 20 RPM internal limit. The other seven catalog endpoints are listed with official references, but require dedicated gRPC, upload, media output or long-running job adapters and are not implemented. Synthetic Video Detector additionally requires access approval. NVIDIA calls are restricted to the authenticated owner for internal development and evaluation only, including on the primary domain; public users cannot use them. Do not serve real end-users with the trial. The relational template is a scaffold; use the complete official sample schema.

## TinyASR server-side transcription
The optional TinyASR Persian/English model runs inside a Vercel Python function (Python 3.12; pinned tinyasr-python 0.2.0), not the browser or a third-party speech API. The existing authenticated Node gateway validates the upload, applies daily and rate limits, and signs the internal request with a domain-separated HMAC using the existing server-only cookie secret. The Python function verifies the signature, limits decoded audio to 120 seconds and 3 MB, and caches the checksum-verified model in /tmp per warm instance. Cold starts download the model from the pinned upstream release. No recordings are persisted. Whisper remains available. TinyASR and its Python bindings are GPL-3.0-or-later: https://github.com/dkaraush/tinyasr and https://github.com/yshalsager/tinyasr-python (upstream source and license notices). Vercel CPU usage and cold-start latency still apply.

## Live TinyASR dictation
The composer microphone and TinyASR audio tool provide a real-time microphone-level waveform and incremental, server-side transcription using bounded phrase requests. AudioWorklet resamples to 16 kHz mono PCM. One authenticated dictation session reserves one daily request; subsequent signed-session chunks are rate-limited independently. Confirm (or the 90-second cap) automatically sends a full recording for final text correction, replacing preview text; cancel discards the dictation and stops microphone tracks. Upload and Whisper workflows remain unchanged. Vercel functions are stateless: incremental text uses short HTTP requests, not a persistent streaming connection. No audio is sent to third-party speech APIs; previews may lag on cold starts.

### iOS presentation and voice workspace

- `/ios` opens the mobile-first VOST presentation. The default browser route and `/gemini` keep Gemini, and `/classic` keeps Classic. Switch designs in the sidebar without reloading the current conversation. Installed root launches remember the last sidebar selection.
- The microphone appends TinyASR speech to a draft. The waveform opens `/voice` for recording, file transcription and editing. Add to chat puts text in the composer for review without sending. The voice editor retains text in memory until transfer, clearing, sign-out or reload.
- Recording requires microphone permission and authentication. The server processes Persian and English, including auto-detection. Short phrase previews are provisional. A final request processes the complete recording. A live session lasts up to 90 seconds. Audio uploads are limited to 3 MB and 120 seconds.

## AI Image Studio
Available from the sidebar and the attachment/tools menu in all designs. Runs U²-NetP (4.57 MB background removal), Real-ESRGAN General x4v3 (4.9 MB 4x super-resolution), and SSD MobileNet V1 INT8 (9.54 MB COCO object detection) in a dedicated local browser worker with ONNX Runtime Web. The build downloads immutable model revisions and self-hosts weights and the pinned WASM runtime; no user photos are uploaded and there is no chat quota charge. Upscale input is capped at 512 px longest side, other inputs at 2048 px, file limit 12 MB. The CPU/WASM engine is single-threaded for Safari and does not promise realtime throughput. See generated MODEL-CREDITS.txt for attributions. Run `npm run dev` or `npm run build` to prepare assets automatically.

## Tiny-Ava Persian/English speech studio
Available in the common sidebar and the attachment/tools menu in Classic, Gemini and iOS. The local browser worker uses pinned Tiny-Ava v2 plus its Persian G2P encoder/decoder and English lexicon, downloaded and verified during build, with the shared self-hosted ONNX Runtime. Three documented voices (Mana, Parisa, Maya), speed controls, up to 500 characters, cancel, WAV playback/download. No text or audio uploaded, no API key or chat quota charge. First use downloads about 48 MB of models/lexicon plus runtime. Credits: /ai-licenses/TINY-AVA-CREDITS.txt. Inference latency and browser compatibility vary by device.

## Persistent local model cache
All public ONNX image models, Tiny-Ava model/phonemizer/lexicon and shared ONNX Web runtime assets use a cache-first CacheStorage layer shared by Classic, Gemini and iOS, including the PWA. Model cache keys are pinned to SHA-256 (runtime keys to its pinned npm version); update `public/model-cache.js` when changing any asset revision. Existing valid Tiny-Ava downloads are migrated from the older cache after verification. Completed downloads are saved before returning, not in fire-and-forget tasks. The service worker handles only exact allowlisted same-origin assets and leaves API/auth/user data uncached. Direct worker access also caches model weights when the service worker is not controlling the page yet. Tiny-Ava keeps its loaded sessions for repeated requests on the same tool page. Storage persistence is requested best-effort on user interaction; Safari/private mode/storage pressure or manually clearing site data can still remove files. TinyASR remains server-side and its existing per-instance cache is independent.

## AI audio studio and Persian Lombalo
Classic, Gemini and iOS share the audio studio: GTCRN streaming spectrum enhancement (16 kHz, sqrt-Hann 512/256, recurrent states) and Silero VAD v6.2.1 (512-sample frames plus 64-sample context, recurrent state). Upload up to 90 seconds/8 MB; local inference, original/processed playback, WAV download, speech intervals. Shared persistent model cache verifies pinned Git blob hashes. Live dictation uses optional GTCRN preprocessing and Silero preview gating, with bounded local processing deadlines and raw-audio fallback; full final audio remains available to ASR. User can disable either option in audio studio. Persian Lombalo is a separate selectable Persian-only server CPU ASR, not a replacement for TinyASR bilingual. Choose in audio studio/chat dictation preferences, full-screen voice page, or normal STT model selector. Signed sessions bind model and language; shared quota/rate limits remain. Lombalo weights are downloaded with pinned SHA256 to the server's /tmp cache; the existing TinyASR package supplies compatible Silero VAD. Only one ASR model stays loaded per instance; switching models can add latency. The build runs real GTCRN/Silero WASM inference smoke tests and unit tests. Credits: /ai-licenses/VOICE-MODELS-CREDITS.txt. PaddleOCR intentionally unchanged.
