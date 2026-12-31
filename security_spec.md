# Security Specification — Online shop rent-27 (Client-Side Firestore Edition)

## Data Invariants
1. **Verified Identity**: Every authenticated read/write requires `request.auth != null && request.auth.token.email_verified == true`.
2. **Admin Authority**: Only the verified admin email (`tahmidh923@gmail.com`) or a UID registered in `/admins/{uid}` can manage market settings, shops, invoices, notices, approvals, or payment verification.
3. **Public Config Isolation**: `/publicConfig/market` holds only non-PII display/payment config (`activeMarketId`, `marketName`, `address`, `bkashNumber`, `nagadNumber`, due days). Private owner phone and receipt sequences stay inside `/markets/{ownerId}`.
4. **Tenant Isolation (Master Gate)**: Approved tenants receive a trusted `/markets/{ownerId}/tenantMembers/{uid}` document (`isActive: true`) created solely by Admin/Owner. Tenants can only read their own shop, invoices, payments, complaints, own profile, own email prefs, and market notices.
5. **No Self-Escalation**: Tenants cannot approve their own applications, modify `isActive`, `role`, `status: 'approved'`, `adminReply`, or write to `tenantMembers`, `shops`, `invoices`, or `notices`.
6. **Zero Passwords in Firestore**: No plaintext or hashed passwords are stored in Firestore documents.
7. **Media Confinement**: Avatars and QR data URLs live in `/markets/{ownerId}/media/{mediaId}` with strict type/size (`<= 350000`) and MIME regex validation.

## Dirty Dozen Adversarial Payloads
1. Unauthenticated write to `/publicConfig/market`. -> PERMISSION_DENIED
2. Non-admin verified user writing `ownerId` mismatch to `/markets/{ownerId}`. -> PERMISSION_DENIED
3. Tenant attempting to create `/markets/{ownerId}/tenantMembers/{uid}` to self-approve. -> PERMISSION_DENIED
4. Tenant submitting `/markets/{ownerId}/payments/{id}` with `status: 'approved'`. -> PERMISSION_DENIED
5. Tenant submitting `/markets/{ownerId}/payments/{id}` with `submittedBy: 'admin'`. -> PERMISSION_DENIED
6. Tenant submitting `/markets/{ownerId}/complaints/{id}` with `adminReply: 'Fixed'`. -> PERMISSION_DENIED
7. Tenant listing `/markets/{ownerId}/tenants` without matching `authUid`/`googleEmail`. -> PERMISSION_DENIED
8. Pending applicant reading `/markets/{ownerId}/notices`. -> PERMISSION_DENIED
9. Applicant creating `/markets/{ownerId}/applications/{otherUid}` with spoofed `email`. -> PERMISSION_DENIED
10. Tenant updating `advancePaid` or `shopId` on `/markets/{ownerId}/tenants/{tenantId}`. -> PERMISSION_DENIED
11. Unverified email matching admin address accessing `/markets/{ownerId}`. -> PERMISSION_DENIED
12. Shadow field injection (`extraHack: true`) on any create or update. -> PERMISSION_DENIED
