# UANG KAS — Security Specification (Phase 0)

## Data Invariants
1. **Strict User Isolation**: Every collection lives under `/users/{userId}/...`. No authenticated user can read, list, create, update, or delete another user's profile, wallets, categories, transactions, budgets, goals, recurring rules, or AI messages.
2. **Email Verification Gate**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Exact Integer Rupiah Arithmetic**: All monetary fields (`amount`, `balance`, `openingBalance`, `limitAmount`, `targetAmount`, `currentAmount`, `monthlyReserveTarget`) must be validated as `int` within safe bounds and non-negative where required.
4. **Immutable Posted Transactions**: Posted transactions cannot have their amount, wallet, date, or type modified after creation. Only reversal (`status: 'posted' -> 'reversed'` with `reversedAt == request.time`) is allowed.
5. **No Shadow Fields**: Every create enforces `keys().hasAll(...) && keys().hasOnly(...)`; every update enforces `affectedKeys().hasOnly(...)`.
6. **Temporal Integrity**: `createdAt == request.time` on create; `updatedAt == request.time` on update; `reversedAt == request.time` on reversal.
7. **ID Poisoning Guard**: Every single-document operation validates `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, `size <= 128`).

## The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. Cross-user read: User A calls `get('/users/userB/wallets/w1')`.
2. Cross-user list: User A queries `list('/users/userB/transactions')`.
3. Identity spoofing on create: User A creates wallet with `ownerId: 'userB'`.
4. Unverified email write: User with `email_verified: false` creates a transaction.
5. Shadow field injection: User creates wallet with extra key `isAdmin: true`.
6. Negative/float amount: User creates transaction with `amount: -50000` or `amount: 12.5`.
7. Mutating posted transaction amount: User updates `amount` on an existing posted transaction.
8. Un-reversing a reversed transaction: User updates `status: 'posted'` on a `'reversed'` transaction.
9. Client timestamp forgery: User creates transaction with `createdAt: Timestamp(2020-01-01)`.
10. ID poisoning: User writes document at `/users/uid/wallets/<200-char string with slashes/spaces>`.
11. Unbounded array injection: User sets `tags` with 20 elements or non-string element.
12. Modifying immutable `ownerId` or `createdAt` during wallet/goal update.
