# 0021. Salon staff: the owner and invited members

**Status:** accepted, 2026-12

**Context:** today a salon has a single owner, but in practice several people work there and need to see the agenda.

**Decision:**

- The owner stays in `businesses.owner_user_id`. Staff members are in a new `business_staff` table.
- One account belongs to at most one salon (unique `user_id`).
- The owner invites by e-mail address (`staff_invitations`, valid for 7 days). The invitation is accepted by the first login with that address verified.
- A staff member sees the agenda and cancels visits.
- Only the owner manages the team; a staff member, another salon and an anonymous user all get the same 403.
- Limits: 20 open invitations, 50 people.
- Every change goes to the audit log: `staff_invited`, `staff_invitation_revoked`, `staff_joined`, `staff_removed`.

**Why:** it answers the question in `docs/aws.md` about multiple staff members. Permissions stay in the application, and Cognito or another OIDC provider only confirms identity.

**Rejected:**

- Groups in Cognito: they would tie the application to one provider.
- An account in several salons: it needs a salon picker in the panel, and nobody needs that today.
- Links with a token in an e-mail: the application does not send e-mail.

**Consequences:**

- Removing a staff member takes effect from the next request, because the session checks membership on every request.
- `GET /api/auth/me` has a new optional field `business.role` (a contract extension).
- Tests: `apps/api/test/integration/team.test.ts` and e2e in `panel.spec.ts`.
