# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants

1. **Identity & Ownership**:
   - Every user profile (`/users/{userId}`) and private state (`/users/{userId}/private/{stateId}`) must have `uid == request.auth.uid` matching the path `{userId}`.
   - Every order (`/orders/{orderId}`) must carry `userUid == request.auth.uid` on creation; reads (`get` and `list`) are restricted to the owner or an authenticated, email-verified admin.
   - Every review (`/reviews/{reviewId}`) must reference an existing `/products/{productId}` (when written to Firestore) or carry valid `userUid == request.auth.uid`, and cannot spoof `adminReply` on creation.
2. **No Self-Assigned Roles**:
   - Client SDK writes to `/admins/{adminId}` are strictly forbidden (`allow write: if false`).
   - Verified admin access is determined via `/admins/$(request.auth.uid)` existence OR bootstrapped verified email (`request.auth.token.email == 'tanvirking5020@gmail.com' && request.auth.token.email_verified == true`).
3. **Strict Schema & Bounds**:
   - All path IDs match `^[a-zA-Z0-9_\-]+$` and `size() <= 128`.
   - Every string field enforces `.size()` bounds; arrays (`wishlistIds`, `cart`, `items`, `highlights`) enforce `.size() <= 50`.
   - Server timestamps (`createdAt == request.time`, `updatedAt == request.time`) are enforced on create/update; `createdAt`, `uid`, and `userUid` are immutable.
   - Terminal order states (`Delivered`, `Cancelled`) cannot be modified by non-admins.
4. **PII Isolation**:
   - `/users/{userId}/private/{stateId}` (email, cart, wishlist) and `/orders/{orderId}` (customerName, phone, address) forbid blanket reads; only `isOwner(userId)` or `isAdmin()` may read.

## 2. The "Dirty Dozen" Attack Payloads

1. **Shadow Field Injection (User Private State)**: Adding `isAdmin: true` to `/users/u1/private/state` -> rejected by `hasOnly(...)`.
2. **Identity Spoofing (Order Create)**: Creating `/orders/ord-1` with `userUid: "victim-uid"` while signed in as `attacker-uid` -> rejected by `incoming().userUid == request.auth.uid`.
3. **Unverified Email Spoofing**: Writing `/products/p1` with `email: "tanvirking5020@gmail.com"` and `email_verified: false` -> rejected by `email_verified == true`.
4. **PII Blanket Read (Orders)**: Querying `/orders` without `userUid == request.auth.uid` filter as non-admin -> rejected by `allow list: if isSignedIn() && (resource.data.userUid == request.auth.uid || isAdmin())`.
5. **PII Get Leak (User Private State)**: Reading `/users/victim/private/state` as `attacker` -> rejected by `isOwner(userId)`.
6. **Privilege Escalation (`/admins`)**: Creating `/admins/attacker` as signed-in user -> rejected by `allow write: if false`.
7. **ID Poisoning**: Creating `/orders/` with a 300-char ID or invalid characters (`../bad`) -> rejected by `isValidId(orderId)`.
8. **Value Poisoning / Type Mismatch**: Updating `/orders/ord-1` `status` to boolean `true` or 5000-char string -> rejected by `isValidOrder(incoming())`.
9. **Terminal State Mutation**: Non-admin attempting to update `/orders/ord-1` after `status == "Delivered"` -> rejected by terminal state lock.
10. **Immortal Field Tampering**: Updating `/orders/ord-1` with modified `createdAt` or `userUid` -> rejected by immutability check.
11. **Review Admin Reply Spoofing**: User creating `/reviews/rev-1` with pre-populated `adminReply: "Official"` -> rejected by `adminReply` absence check on create.
12. **Array Overflow (Denial of Wallet)**: Writing 60 entries in `wishlistIds` on `/users/u1/private/state` -> rejected by `data.wishlistIds.size() <= 50`.
