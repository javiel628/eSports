# Security Specification — NEXTGEN ESPORTS Firestore Rules

## 1. Data Invariants
1. Default-deny safety net blocks every path not explicitly declared.
2. Only verified admins (`isAdmin()`) may write to `/tournaments_public/{tournamentId}` or read `/admins/{adminId}`.
3. Users can never self-assign admin privileges in `/admins/{adminId}` or inject `role`/`isAdmin` shadow fields into `/user_sync/{userId}`.
4. Private user documents in `/user_sync/{userId}` and `/user_sync/{userId}/notifications/{notificationId}` are strictly isolated to `request.auth.uid == userId`.
5. No PII (WhatsApp numbers, passwords, credentials) is ever stored in publicly readable Firestore collections.
6. All timestamps (`createdAt`, `updatedAt`) must equal `request.time`; `createdAt` and `ownerId` are immutable after creation.

## 2. Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated write to `/tournaments_public/t1`.
2. Non-admin authenticated write to `/tournaments_public/t1`.
3. Self-promotion create in `/admins/{myUid}` with `{ role: "administrator" }`.
4. Shadow update on `/user_sync/{myUid}` adding `{ isAdmin: true }`.
5. Identity spoofing create on `/user_sync/{myUid}` with `ownerId: "otherUid"`.
6. Cross-user read (`get`) on `/user_sync/otherUid`.
7. Blanket un-scoped list query on `/user_sync`.
8. Oversized string resource exhaustion (> 128 chars ID or > 500 chars message).
9. Forged past/future `createdAt` timestamp not equal to `request.time`.
10. Mutating immutable `ownerId` or `createdAt` during update on `/user_sync/{myUid}`.
11. Creating `/user_sync/{myUid}/notifications/n1` without existing parent `/user_sync/{myUid}`.
12. Email spoofing where `request.auth.token.email == "jk1754828@gmail.com"` but `email_verified == false`.
