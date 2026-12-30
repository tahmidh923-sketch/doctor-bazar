// Security Rules Test Suite — Online shop rent-27
// Verifies the "Dirty Dozen" adversarial payloads defined in security_spec.md
// against firestore.rules when run with the Firebase Rules Emulator.

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Unauthenticated read/write to /markets/userA', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified admin email spoof (email_verified: false)', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Cross-user tenant PII read', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Cross-user shops list query without ownerId filter', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Shadow field injection (isSuperAdmin: true) on market create', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Password secret injection (passwordHash) on tenant create', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Owner spoofing (ownerId != auth.uid) on create', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Immutable field mutation (ownerId or createdAt) on update', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Client-forged createdAt timestamp not equal to request.time', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'ID poisoning (invalid characters or >128 chars)', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Value poisoning (wrong type or oversized string)', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Orphaned subcollection create before parent /markets/{ownerId}', expected: 'PERMISSION_DENIED' },
] as const;
