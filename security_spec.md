# Saathi Sight Firestore Security Specification

## 1. Data Invariants
1. Volunteers always register with `status: 'pending'` and `available: false`; only a verified admin can transition `status` to `'approved'`, `'rejected'`, or `'suspended'`.
2. Only an approved volunteer can set `available: true`.
3. Volunteer email addresses (PII) can only be read by the volunteer owner or a verified admin.
4. A call request can only be created by a verified signed-in caller (`callerId == request.auth.uid`) with `status: 'searching'`, empty `volunteerId`, empty `volunteerPeerId`, and `expiresAt` within 90 seconds of `request.time`.
5. Only an approved **and** available volunteer (who is not the caller) can accept a `'searching'` call request, and only when `volunteerId` is still empty.
6. A caller can only see their own call requests; an approved available volunteer can see `'searching'` requests and requests they accepted; no one else can read or list requests.
7. Terminal call statuses (`ended`, `expired`, `cancelled`) cannot be mutated by non-admins.
8. A safety report can only be filed by the caller of an existing `callRequests/{requestId}` against the exact `volunteerId` assigned to that request, and always starts with `status: 'open'`.

## 2. Adversarial ("Dirty Dozen") Payloads
1. **Self-approval on create**: Volunteer creates `/volunteers/{uid}` with `status: "approved", available: true`. -> DENIED.
2. **Self-approval on update**: Pending volunteer updates `/volunteers/{uid}` setting `status: "approved"`. -> DENIED.
3. **Shadow field on volunteer create**: Volunteer adds `isAdmin: true` or `rating: 5`. -> DENIED.
4. **Unverified admin email spoof**: Token has `email: "vinodprajapatiomrr@gmail.com"` with `email_verified: false`. -> DENIED.
5. **Cross-user volunteer PII read**: User B calls `get` or `list` on `/volunteers/{userA}`. -> DENIED.
6. **Non-volunteer toggling availability**: Pending volunteer sets `available: true`. -> DENIED.
7. **Caller spoofing**: User A creates `/callRequests/{id}` with `callerId: "userB"`. -> DENIED.
8. **Double-accept race**: Second volunteer tries to overwrite `volunteerId` when `status == "accepted"`. -> DENIED.
9. **Unauthorized request listing**: Regular user runs `list` on `/callRequests` without matching `callerId`. -> DENIED.
10. **Pending volunteer snooping**: Volunteer with `status: "pending"` reads a `status: "searching"` call request. -> DENIED.
11. **Forged safety report**: User files `/reports/{id}` referencing a call request they did not make or a different `volunteerId`. -> DENIED.
12. **Terminal state reopen**: Caller updates an `'ended'` call request back to `'searching'`. -> DENIED.
