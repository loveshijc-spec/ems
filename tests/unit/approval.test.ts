import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canActOnRequest, isNodeDone, progressOf } from '../../src/core/approval.ts';

test('canActOnRequest', () => {
  assert.equal(canActOnRequest('pending', 'pending'), true);
  assert.equal(canActOnRequest('approved', 'pending'), false);
  assert.equal(canActOnRequest('pending', 'approved'), false);
  assert.equal(canActOnRequest('withdrawn', 'pending'), false);
});

test('any 会签：任一同意即节点完成', () => {
  const tasks = [{ status: 'pending' }, { status: 'approved' }];
  assert.equal(isNodeDone('any', tasks), true);
  assert.equal(isNodeDone('any', [{ status: 'pending' }, { status: 'rejected' }]), false);
});

test('all 会签：全部同意才完成', () => {
  assert.equal(isNodeDone('all', [{ status: 'approved' }, { status: 'pending' }]), false);
  assert.equal(isNodeDone('all', [{ status: 'approved' }, { status: 'approved' }]), true);
  assert.equal(isNodeDone('all', []), false);
});

test('progressOf 进度', () => {
  const nodes = [
    { idx: 0, name: '直属主管', status: 'approved' },
    { idx: 1, name: '公司管理员', status: 'pending' },
    { idx: 2, name: '总经理', status: 'pending' },
  ];
  const p = progressOf(nodes, 1);
  assert.equal(p.done, 1);
  assert.equal(p.total, 3);
  assert.equal(p.currentName, '公司管理员');
});
