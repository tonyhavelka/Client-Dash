# Client Dash Firestore Security Specification

## 1. Data Invariants
1. No unauthenticated user may read or write any Firestore document.
2. User PII (`/users/{uid}`) is strictly readable and writable only by the owning user (`request.auth.uid == uid`) or a verified admin. Non-admin users cannot escalate `portalRole` to `agent`.
3. Every transaction subcollection (`/tasks`, `/documents`, `/messages`, `/showings`, `/blackouts`, `/offers`, `/movingTasks`, `/notifications`) derives membership from the parent `/transactions/{transactionId}` document (`get(...)` Master Gate on reads/writes) and validates `resource.data.ownerId == request.auth.uid` or membership on `list` queries without `get()`.
4. All document IDs must pass `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
5. All `createdAt` / `updatedAt` timestamps must match server `request.time`.
6. Once an `OfferPackage` reaches terminal state (`Accepted` or `Rejected`), non-admins cannot alter its outcome.
7. Account search history logs (`/searchHistory/{historyId}`) are strictly owner-isolated (`ownerId == request.auth.uid`), immutable after creation (`update: if false`), validate bounded `hubsQueried` and `results` arrays, and enforce `createdAt == request.time`.
8. Linked portal partner accounts (`/portalAccounts/{accountId}`), CRM connections (`/crmConnections/{connId}`), executive actions (`/executiveActions/{actionId}`), and marketing posts (`/marketingQueue/{postId}`) are strictly owner-isolated (`ownerId == request.auth.uid`) or verified admin-accessible, enforce `isValidId()` and `request.time` server timestamps, and never store third-party API secrets in Firestore documents.
9. Dual co-owner household sharing (`/householdInvites/{inviteCode}` & `transactions/{txId}/householdRecords/{recordId}`) caps `memberIds` at 4 UIDs, disables blanket `list` on `/householdInvites`, requires an active invite document and optional verified email match before adding a second co-owner UID, and keeps encrypted Lender/Escrow payloads encrypted client-side before Firestore persistence.
10. External Website API Conduits (`/sponsorConduits/{conduitId}`) are strictly owner-isolated (`ownerId == request.auth.uid`), store only masked API key prefixes (`apiKeyPrefix`, never plaintext secrets), validate HTTPS website/webhook URLs, and enforce `request.time` server timestamps. Homeowner Default Service Sponsors (`/transactions/{txId}/defaultSponsors/{sponsorId}`) share membership via parent `isTxMember(transactionId)` & `memberIds` so both co-owners read and manage their assigned default providers.
11. Normalized Bi-Directional CRM Sync logs (`/crmSyncLogs/{syncId}`) are strictly owner-isolated (`ownerId == request.auth.uid`), validate bounded `tags` (`<= 10`) and canonical normalized stages across Follow Up Boss, kvCORE, GoHighLevel, Real Bolt, and Compass, enforce HTTPS-only `reciprocalWebhookUrl`, reject plaintext webhook secrets, and require server `request.time` timestamps.
12. AITC Dual-Side Checklist & Broker Compliance items (`/transactions/{transactionId}/aitcChecklists/{itemId}`) inherit membership from the parent `/transactions/{transactionId}` Master Gate (`isTxMember(transactionId)`), validate bounded `responsibleParties` (`<= 10`) and `notifiedParties` (`<= 15`), enforce canonical buy/sell broker compliance status enums and HTTPS-or-relative compliance upload links, and require server `request.time` timestamps.
13. Saved Wealth & Equity Optimization profiles (`/transactions/{transactionId}/wealthProfiles/{profileId}`) inherit membership from the parent `/transactions/{transactionId}` Master Gate (`isTxMember(transactionId)`), enforce bounded financial scenario ranges (`homeValue`, `currentLoanBalance`, `currentRatePct`, `horizonYears`, `renovations <= 8`), validate immutable ownership and server `request.time` timestamps, and keep preferred strategy & sponsoring agent branding consistent across co-owner sessions.
14. User Setup & API Integration profiles (`/integrationSetupConfigs/{uid}`), Professional Network Partner Invites (`/partnerInvites/{inviteId}`), and General Vendor Onboarding Intake records (`/vendorIntakes/{intakeId}`) are strictly owner-isolated (`request.auth.uid == uid` or `ownerId == request.auth.uid`) or verified admin-accessible, enforce HTTPS-only external website/webhook URLs, never store plaintext API keys or private tokens in Firestore (keeping private keys exclusively in the server-side vault / `process.env`), validate bounded `configuredEnvKeys` (`<= 20`) and `webhookEndpointNames` (`<= 15`), and require server `request.time` timestamps.
15. Automated Request-to-Show workflows (`/transactions/{transactionId}/rtsRequests/{rtsId}`), Purchase Offer Templates (`/transactions/{transactionId}/offerTemplates/{templateId}`), and 5-Stage Purchase Offer Ladders (`/transactions/{transactionId}/offerLadders/{ladderId}`) inherit membership from the parent `/transactions/{transactionId}` Master Gate (`isTxMember(transactionId)`), require `request.auth.uid in incoming().memberIds` on create, lock terminal offer states (`Ratified` / `Polite Rejection`) against non-admin updates, and enforce server `request.time` timestamps.

## 2. Dirty Dozen Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Unauthenticated read** on `/transactions/tx-1042` (`request.auth == null`).
2. **Privilege escalation on signup**: Non-admin creating `/users/{uid}` with `portalRole: "agent"`.
3. **Spoofed ownerId**: User A creating a `/preQualLeads/{id}` with `ownerId: "user-B"`.
4. **Ghost field / Shadow write**: Updating `/transactions/tx-1042/tasks/task-1` with `{ status: "completed", isVerified: true }`.
5. **Unverified email bypass**: Authenticated user with `email_verified: false` attempting a write.
6. **ID poisoning**: Creating document with 200-char ID or `/` / `$` characters.
7. **PII leak**: Non-admin User A reading `/users/user-B`.
8. **Orphaned subcollection write**: Creating `/transactions/nonexistent-tx/tasks/t-1`.
9. **Terminal offer overwrite**: Non-admin changing `status: "Accepted"` offer back to `"Rejected"`.
10. **Client-forged timestamp**: Creating a document with `createdAt: "2020-01-01T00:00:00Z"` instead of `serverTimestamp()`.
11. **Immutable owner mutation**: Updating `ownerId` or `createdAt` on an existing document.
12. **Blanket list scraping**: Non-admin listing `/preQualLeads` or `/householdInvites` without bounded ownership/membership filters.

