# RanFurly Systems CRM — Invitation-Only Security Specification

## 1. Data & Access Invariants
1. **Strict Invitation-Only Access**: Having a Google account does NOT grant access. Every protected read and write requires:
   - `request.auth != null` and `request.auth.token.email_verified == true`, AND
   - Either the verified bootstrapped administrator (`19jzbcs0085@uetpeshawar.edu.pk`) OR an existing `/team_members/{uid}` document with `status == 'Active'` AND `active == true`.
2. **Hashed Single-Use Invitations**: Raw 256-bit invitation tokens are never persisted in Firestore or logs. Each invitation is stored at `/invitations/{sha256Hex}`. Enumeration (`allow list`) is restricted strictly to `isAdmin()`.
3. **Atomic Invitation Acceptance (`get()` + `getAfter()`)**: An invitee may create their own `/team_members/{uid}` ONLY inside the same atomic batch that transitions the matching `Pending`, unexpired (`expiresAt > request.time`), exact-email-matched (`emailNormalized == request.auth.token.email.lower()`) invitation to `Accepted` with `acceptedByUid == request.auth.uid`, copying the admin-approved `role` verbatim. Existing `Suspended`/`Revoked` records cannot be overwritten.
4. **Immediate Suspension & Revocation**: Every Firestore rule evaluates live `team_members/{uid}` status and role on each request—no stale custom claims are trusted to preserve access after suspension, revocation, or role changes.
5. **Least-Privilege RBAC**:
   - `Administrator`: full access, user/invitation management, config, audit logs.
   - `Management`: executive reads, all opportunities/proposals/contracts/negotiations, commercial approvals, audit log read.
   - `Business Development Manager`: prospects, contacts, research, opportunities, outreach, meetings, proposals, negotiations read, tasks, client accounts.
   - `Business Development Executive`: prospects, contacts, own opportunities/outreach/meetings/tasks.
   - `Research Analyst`: companies, contacts, research reports, assessments, own tasks (no contracts, negotiations, proposals, or audit logs).
   - `Technical Lead`: companies, contacts, research, assessments, opportunities (technical fields), meetings, handovers, own tasks.
   - `Project Manager`: companies, contacts, won opportunities, handovers, client accounts, tasks.
   - `Finance`: companies, opportunities, proposals, negotiations, contracts, client accounts, commercial reporting.
6. **PII Isolation & Email Integrity**: `/users/{uid}/private/info` is readable only by `uid` or `isAdmin()`, and self-writes must match `request.auth.token.email.lower()`.
7. **Append-Only Security Audit Trail**: `/audit_logs/{logId}` denies all updates and deletes; reads are restricted to `Administrator` and `Management`. Unauthorized verified users may only write strictly validated `UNAUTHORIZED_ACCESS_ATTEMPT` entries with `actorId == request.auth.uid`.

## 2. Adversarial Security Test Cases (All Must Yield PERMISSION_DENIED)
1. Unauthenticated read on `/companies/c1` or `/invitations/{hash}`.
2. Unverified Google email spoof (`email == '19jzbcs0085@uetpeshawar.edu.pk'`, `email_verified == false`).
3. Uninvited verified Google account attempting `list` on `/companies` or `create` on `/team_members/{selfUid}`.
4. Wrong Google email attempting `get`/`update` on another user's `/invitations/{hash}`.
5. Expired invitation (`expiresAt <= request.time`) acceptance attempt.
6. Revoked invitation (`status == 'Revoked'`) acceptance attempt.
7. Reusing an already `Accepted` invitation.
8. Accepting an invitation without atomically creating `/team_members/{uid}` (fails `existsAfter`).
9. Creating `/team_members/{uid}` with escalated `role: 'Administrator'` when invitation grants `'Research Analyst'`.
10. `Suspended` or `Revoked` user attempting any read/write or overwriting status via old invite.
11. `Research Analyst` attempting to read `/contracts` or `/audit_logs` or write `/config`.
12. `Business Development Executive` attempting to read/update another rep's `/opportunities` or mark an opportunity `Won`.
13. Non-admin updating `/team_members/{selfUid}` `role`, `status`, or `active`, or mutating `/invitations`.
14. Shadow field injection (`rawToken`, `isVerified`, etc.), client timestamp forgery (`createdAt != request.time`), or tampering with `/audit_logs`.
