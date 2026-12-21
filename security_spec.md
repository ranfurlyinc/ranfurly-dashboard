# RanFurly Systems CRM — Security Specification

## 1. Data Invariants
1. **Verified Workspace Identity**: All CRM reads and writes require an authenticated, email-verified user who is either the bootstrapped administrator (`19jzbcs0085@uetpeshawar.edu.pk`) or registered in `/team_members/{uid}` with `active == true`.
2. **PII Isolation**: User emails and phones are isolated in `/users/{uid}/private/info` and readable only by `request.auth.uid == userId` or `isAdmin()`.
3. **Immutable Ownership & Timestamps**: `createdBy` must equal `request.auth.uid` on create and remain immutable on update. `createdAt` must equal `request.time` on create and remain immutable; `updatedAt` must equal `request.time` on create and update.
4. **Strict ID & String Bounds**: Every document path ID matches `^[a-zA-Z0-9_\-]+$` and `<= 128` chars; every string and bounded array enforces explicit `.size()` ceilings.
5. **Append-Only Audit Trail**: `/audit_logs/{logId}` allows create by workspace members only when `actorId == request.auth.uid`; updates and deletes are unconditionally denied (`false`).
6. **Terminal Commercial Controls**: Contracts (`Active`, `Completed`, `Terminated`) and approved/accepted proposals cannot be mutated by unauthorized roles; only `isAdmin()` or authorized commercial roles can execute terminal transitions.

## 2. The "Dirty Dozen" Malicious Payloads (All Must Yield PERMISSION_DENIED)
1. Unauthenticated read on `/companies/c1`.
2. Unverified admin email spoof (`email == '19jzbcs0085@uetpeshawar.edu.pk'`, `email_verified == false`) attempting write on `/config/pipeline`.
3. Cross-user PII read: user B reading `/users/userA/private/info`.
4. Identity spoofing: user A creating `/companies/c2` with `createdBy: "userB"`.
5. Shadow field injection: creating `/companies/c3` with `"isVerified": true`.
6. Value poisoning: updating `/opportunities/o1` setting `estimatedValue: "not-a-number"` or 10KB string title.
7. ID poisoning: creating `/tasks/` with a 200-char ID containing invalid characters.
8. Audit tampering: calling `update` or `delete` on `/audit_logs/l1`.
9. Self-role escalation: non-admin updating `/team_members/{selfUid}` field `role: "Administrator"`.
10. Timestamp forgery: creating `/outreach/a1` with a backdated client timestamp `createdAt != request.time`.
11. Unbounded list injection: updating `/research_reports/r1` with `sources` array of length 50 (> 30 max).
12. Soft-delete bypass: non-admin hard-deleting `/companies/c1` (`delete` forbidden outside admin).
