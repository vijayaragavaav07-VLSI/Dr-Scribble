import assert from 'node:assert/strict';
import test from 'node:test';

import {
  addMemberDraft,
  removeMemberDraft,
  updateMemberDraft,
  validateMemberDraft,
} from './member-drafts.ts';

test('supports adding at least 5 independent family member drafts without overwriting', () => {
  let drafts = addMemberDraft([]);
  for (let i = 0; i < 4; i += 1) {
    drafts = addMemberDraft(drafts);
  }
  assert.equal(drafts.length, 5);

  drafts = updateMemberDraft(drafts, drafts[0].id, {
    username: 'arun_son',
    email: 'arun@gmail.com',
  });
  drafts = updateMemberDraft(drafts, drafts[3].id, {
    username: 'meena_daughter',
    email: 'meena@gmail.com',
  });

  assert.equal(drafts[0].username, 'arun_son');
  assert.equal(drafts[1].username, '');
  assert.equal(drafts[3].username, 'meena_daughter');
  assert.equal(drafts[4].email, '');
});

test('removing one member draft does not affect remaining members', () => {
  let drafts = addMemberDraft(addMemberDraft(addMemberDraft([])));
  drafts = updateMemberDraft(drafts, drafts[0].id, {
    username: 'member_one',
    email: 'one@example.com',
  });
  drafts = updateMemberDraft(drafts, drafts[1].id, {
    username: 'member_two',
    email: 'two@example.com',
  });
  drafts = updateMemberDraft(drafts, drafts[2].id, {
    username: 'member_three',
    email: 'three@example.com',
  });

  const afterRemove = removeMemberDraft(drafts, drafts[1].id);
  assert.equal(afterRemove.length, 2);
  assert.equal(afterRemove[0].username, 'member_one');
  assert.equal(afterRemove[1].username, 'member_three');
});

test('validateMemberDraft enforces valid username and email', () => {
  assert.ok(
    validateMemberDraft({
      id: '1',
      username: 'ab',
      email: 'bad',
      status: 'draft',
    }) !== null
  );
  assert.equal(
    validateMemberDraft({
      id: '2',
      username: 'grandpa_ravi',
      email: 'ravi@gmail.com',
      status: 'draft',
    }),
    null
  );
});
