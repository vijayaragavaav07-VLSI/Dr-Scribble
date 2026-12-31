export interface FamilyMemberDraft {
  id: string;
  username: string;
  email: string;
  status: 'draft' | 'sending' | 'error';
  errorMessage?: string;
}

let draftSeq = 1;

export function createMemberDraft(): FamilyMemberDraft {
  draftSeq += 1;
  return {
    id: `draft-${Date.now()}-${draftSeq}`,
    username: '',
    email: '',
    status: 'draft',
  };
}

export function addMemberDraft(
  drafts: FamilyMemberDraft[]
): FamilyMemberDraft[] {
  return [...drafts, createMemberDraft()];
}

export function updateMemberDraft(
  drafts: FamilyMemberDraft[],
  id: string,
  patch: Partial<FamilyMemberDraft>
): FamilyMemberDraft[] {
  return drafts.map((item) => (item.id === id ? { ...item, ...patch } : item));
}

export function removeMemberDraft(
  drafts: FamilyMemberDraft[],
  id: string
): FamilyMemberDraft[] {
  return drafts.filter((item) => item.id !== id);
}

export function validateMemberDraft(draft: FamilyMemberDraft): string | null {
  const username = draft.username.trim().toLowerCase();
  const email = draft.email.trim().toLowerCase();
  if (!username || !/^[a-z0-9_.-]{3,32}$/.test(username)) {
    return 'Enter a valid username (3–32 characters: a-z, 0-9, _, ., -).';
  }
  if (!email || !email.includes('@') || !email.includes('.')) {
    return 'Enter a valid registered email address.';
  }
  return null;
}
