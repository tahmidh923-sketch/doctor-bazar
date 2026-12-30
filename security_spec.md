# Security Specification — Online shop rent-27 (Cloud Backup)

## 1. Data Invariants
1. Every document under `/markets/{ownerId}` and its subcollections (`shops`, `tenants`, `invoices`, `payments`, `notices`, `complaints`, `config`) MUST belong to a verified Firebase user (`request.auth != null && request.auth.token.email_verified == true`) where `request.auth.uid == ownerId` (or verified bootstrapped admin `tahmidh923@gmail.com`).
2. `ownerId` and `createdAt` are immutable after creation.
3. No subcollection document can be created unless its parent `/markets/{ownerId}` document exists.
4. No password hashes, password salts, or session tokens are ever written to Firestore.
5. Every string field is strictly bounded by `.size() <= MAX`; every array is strictly bounded with first-element type checks.
6. Every document ID passes `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, length <= 128).
7. Every `create` sets `createdAt == request.time` and `updatedAt == request.time`; every `update` sets `updatedAt == request.time`.
8. Zero blanket reads; every `list` rule enforces `resource.data.ownerId == request.auth.uid` (or `isAdmin()`).

## 2. "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated read/write** to `/markets/userA`: rejected by `isVerified()`.
2. **Unverified email spoofing** (`email: "tahmidh923@gmail.com"`, `email_verified: false`): rejected by `request.auth.token.email_verified == true`.
3. **Cross-user read** (userB reading `/markets/userA/tenants/t1`): rejected by `isOwner(ownerId) || isAdmin()`.
4. **Cross-user list query** (userB listing `/markets/userA/shops` without matching ownerId): rejected by `allow list`.
5. **Shadow field injection** on `/markets/userA` create (`{ ..., isSuperAdmin: true }`): rejected by `hasOnly(...)`.
6. **Password secret injection** on `/markets/userA/tenants/t1` (`{ ..., passwordHash: "abc" }`): rejected by `hasOnly(...)`.
7. **Owner spoofing** on create (userA writing `ownerId: "userB"`): rejected by `data.ownerId == request.auth.uid`.
8. **Immutable field mutation** on update (changing `ownerId` or `createdAt`): rejected by `incoming().ownerId == existing().ownerId && incoming().createdAt == existing().createdAt`.
9. **Client-forged timestamp** (`createdAt: "2020-01-01T00:00:00Z"`): rejected by `incoming().createdAt == request.time`.
10. **ID poisoning** (`/markets/userA/shops/bad$id!...` or 1.5KB ID): rejected by `isValidId(shopId)`.
11. **Value poisoning** (`monthlyRent: "free"` or `title` length > 160): rejected by `isValidShop` / `isValidNotice`.
12. **Orphaned subcollection write** (`/markets/userA/shops/s1` before `/markets/userA` exists): rejected by `marketExists(ownerId)`.
