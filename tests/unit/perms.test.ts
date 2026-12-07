import { test } from 'node:test';
import assert from 'node:assert/strict';
import { permsOfRole } from '../../src/core/perms.ts';

test('角色权限矩阵一致性（与 004_seed.sql 同源镜像）', () => {
  assert.ok(permsOfRole('super_admin').includes('sys.admin'));
  assert.ok(!permsOfRole('company_admin').includes('sys.admin'));
  assert.ok(permsOfRole('company_admin').includes('audit.read'));
  assert.ok(permsOfRole('dept_manager').includes('appr.approve'));
  assert.ok(!permsOfRole('dept_manager').includes('att.admin'));
  assert.ok(!permsOfRole('employee').includes('crm.read'));
  assert.ok(permsOfRole('employee').includes('appr.submit'));
  assert.equal(permsOfRole('unknown').length, 0);
});
