'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requirePerm, audit } from '@/lib/session';
import { getClientIp } from '@/lib/ip';

async function errBack(back: string, e: unknown): Promise<never> {
  const msg = e instanceof Error ? e.message : String(e);
  redirect(`${back}${back.includes('?') ? '&' : '?'}error=${encodeURIComponent(msg)}`);
}

// ===== 组织 =====
export async function orgSaveAction(formData: FormData) {
  await requirePerm('org.write');
  const sb = createClient();
  const id = String(formData.get('id') ?? '') || null;
  const vals = {
    name: String(formData.get('name') ?? '').trim(),
    parent_id: String(formData.get('parent_id') ?? '') || null,
    leader_id: String(formData.get('leader_id') ?? '') || null,
    sort: Number(formData.get('sort') ?? 0),
  };
  if (!vals.name) await errBack('/admin/organization', new Error('部门名称必填'));
  try {
    const { error } = id
      ? await sb.from('org_units').update(vals).eq('id', id)
      : await sb.from('org_units').insert({ ...vals, company_id: (await sb.rpc('fn_company_id')).data });
    if (error) throw new Error(error.message);
    await audit(id ? 'org.update' : 'org.create', 'org_unit', id, null, vals);
  } catch (e) {
    await errBack('/admin/organization', e);
  }
  revalidatePath('/admin/organization');
}

export async function positionSaveAction(formData: FormData) {
  await requirePerm('org.write');
  const sb = createClient();
  const vals = { name: String(formData.get('name') ?? '').trim(), level: Number(formData.get('level') ?? 5) };
  if (!vals.name) await errBack('/admin/organization', new Error('岗位名必填'));
  try {
    const { error } = await sb.from('positions').insert({ ...vals, company_id: (await sb.rpc('fn_company_id')).data });
    if (error) throw new Error(error.message);
    await audit('org.position_create', 'position', null, null, vals);
  } catch (e) {
    await errBack('/admin/organization', e);
  }
  revalidatePath('/admin/organization');
}

// ===== 员工 =====
export async function employeeCreateAction(formData: FormData) {
  const s = await requirePerm('emp.write');
  const admin = createAdminClient();
  const sb = createClient();
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const fullName = String(formData.get('full_name') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  const deptId = String(formData.get('dept_id') ?? '') || null;
  const posId = String(formData.get('position_id') ?? '') || null;
  const managerId = String(formData.get('manager_id') ?? '') || null;
  const roleCodes = formData.getAll('roles').map(String);
  const back = '/admin/employees';
  if (!email || !fullName || password.length < 8) {
    await errBack(back, new Error('邮箱、姓名必填；密码至少8位'));
  }
  let userId: string;
  try {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (error) throw new Error(`建号失败：${error.message}`);
    userId = data.user!.id;
    const cid = (await sb.rpc('fn_company_id')).data;
    const pi = await sb.from('profiles').insert({
      id: userId,
      company_id: cid,
      email,
      full_name: fullName,
      phone: String(formData.get('phone') ?? '') || null,
      dept_id: deptId,
      position_id: posId,
      manager_id: managerId,
      hired_at: String(formData.get('hired_at') ?? '') || new Date().toISOString().slice(0, 10),
      is_active: true,
    });
    if (pi.error) throw new Error(`档案创建失败：${pi.error.message}`);
    for (const rc of roleCodes) {
      const ur = await sb.from('user_roles').insert({ company_id: cid, user_id: userId, role_code: rc, scope: rc === 'dept_manager' && deptId ? 'dept' : rc === 'employee' ? 'self' : 'all', dept_id: rc === 'dept_manager' ? deptId : null });
      if (ur.error) throw new Error(`角色分配失败：${ur.error.message}`);
    }
    await audit('emp.create', 'profile', userId, null, { email, fullName, roles: roleCodes });
  } catch (e) {
    await errBack(back, e);
  }
  revalidatePath(back);
  redirect(`${back}?ok=${encodeURIComponent(`已开通 ${email}`)}`);
}

export async function employeeToggleAction(formData: FormData) {
  await requirePerm('emp.write');
  const sb = createClient();
  const id = String(formData.get('id') ?? '');
  const next = String(formData.get('is_active') ?? 'true') === 'true';
  try {
    const { error } = await sb.from('profiles').update({ is_active: next }).eq('id', id);
    if (error) throw new Error(error.message);
    await audit('emp.toggle_active', 'profile', id, { is_active: !next }, { is_active: next });
  } catch (e) {
    await errBack('/admin/employees', e);
  }
  revalidatePath('/admin/employees');
}

export async function employeeRoleAction(formData: FormData) {
  await requirePerm('emp.write');
  const sb = createClient();
  const userId = String(formData.get('user_id') ?? '');
  const roleCodes = formData.getAll('roles').map(String);
  const cid = (await sb.rpc('fn_company_id')).data;
  try {
    await sb.from('user_roles').delete().eq('user_id', userId).eq('company_id', cid);
    for (const rc of roleCodes) {
      await sb.from('user_roles').insert({ company_id: cid, user_id: userId, role_code: rc, scope: rc === 'employee' ? 'self' : 'all', dept_id: null });
    }
    await audit('emp.set_roles', 'user_roles', userId, null, { roles: roleCodes });
  } catch (e) {
    await errBack('/admin/employees', e);
  }
  revalidatePath('/admin/employees');
}

export async function employeeMoveAction(formData: FormData) {
  await requirePerm('emp.write');
  const sb = createClient();
  const id = String(formData.get('id') ?? '');
  const vals = {
    dept_id: String(formData.get('dept_id') ?? '') || null,
    position_id: String(formData.get('position_id') ?? '') || null,
    manager_id: String(formData.get('manager_id') ?? '') || null,
  };
  try {
    const { error } = await sb.from('profiles').update(vals).eq('id', id);
    if (error) throw new Error(error.message);
    await audit('emp.move', 'profile', id, null, vals);
  } catch (e) {
    await errBack('/admin/employees', e);
  }
  revalidatePath('/admin/employees');
}

// ===== 角色 =====
export async function rolePermSaveAction(formData: FormData) {
  await requirePerm('role.write');
  const sb = createClient();
  const roleCode = String(formData.get('role_code') ?? '');
  const permCodes = formData.getAll('perms').map(String);
  if (roleCode === 'super_admin') await errBack('/admin/roles', new Error('超级管理员权限不可修改'));
  try {
    await sb.from('role_permissions').delete().eq('role_code', roleCode);
    for (const pc of permCodes) {
      await sb.from('role_permissions').insert({ role_code: roleCode, perm_code: pc });
    }
    await audit('role.set_perms', 'role_permissions', roleCode, null, { count: permCodes.length });
  } catch (e) {
    await errBack('/admin/roles', e);
  }
  revalidatePath('/admin/roles');
}

export async function roleCreateAction(formData: FormData) {
  await requirePerm('role.write');
  const sb = createClient();
  const code = String(formData.get('code') ?? '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
  const name = String(formData.get('name') ?? '').trim();
  const permCodes = formData.getAll('perms').map(String);
  if (!code || !name) await errBack('/admin/roles', new Error('代码与名称必填'));
  try {
    const { error } = await sb.from('roles').insert({ code, company_id: (await sb.rpc('fn_company_id')).data, name, is_system: false, remark: String(formData.get('remark') ?? '') || null });
    if (error) throw new Error(error.message);
    for (const pc of permCodes) {
      await sb.from('role_permissions').insert({ role_code: code, perm_code: pc });
    }
    await audit('role.create', 'role', code, null, { name });
  } catch (e) {
    await errBack('/admin/roles', e);
  }
  revalidatePath('/admin/roles');
}

// ===== 审批配置 / 系统参数 =====
export async function approvalTypeToggleAction(formData: FormData) {
  await requirePerm('sys.admin');
  const sb = createClient();
  const code = String(formData.get('code') ?? '');
  const next = String(formData.get('active') ?? 'true') === 'true';
  try {
    const { error } = await sb.from('approval_types').update({ active: next }).eq('code', code);
    if (error) throw new Error(error.message);
    await audit('sys.approval_type_toggle', 'approval_type', code, { active: !next }, { active: next });
  } catch (e) {
    await errBack('/admin/approval-types', e);
  }
  revalidatePath('/admin/approval-types');
}

export async function paramSaveAction(formData: FormData) {
  await requirePerm('sys.admin');
  const sb = createClient();
  const key = String(formData.get('key') ?? '').trim();
  const value = String(formData.get('value') ?? '').trim();
  const remark = String(formData.get('remark') ?? '') || null;
  if (!key) await errBack('/admin/system', new Error('参数名必填'));
  try {
    const { error } = await sb.from('system_params').upsert({ key, company_id: (await sb.rpc('fn_company_id')).data, value, remark }, { onConflict: 'key' });
    if (error) throw new Error(error.message);
    await audit('sys.param_save', 'system_param', key, null, { value });
  } catch (e) {
    await errBack('/admin/system', e);
  }
  revalidatePath('/admin/system');
}

export async function dictItemSaveAction(formData: FormData) {
  await requirePerm('sys.admin');
  const sb = createClient();
  const vals = {
    dict_code: String(formData.get('dict_code') ?? '').trim(),
    value: String(formData.get('value') ?? '').trim(),
    label: String(formData.get('label') ?? '').trim(),
    sort: Number(formData.get('sort') ?? 99),
    active: true,
  };
  if (!vals.dict_code || !vals.value || !vals.label) await errBack('/admin/system', new Error('字典代码、值、标签必填'));
  try {
    const { error } = await sb.from('dict_items').insert({ ...vals, company_id: (await sb.rpc('fn_company_id')).data });
    if (error) throw new Error(error.message);
    await audit('sys.dict_item_add', 'dict_item', null, null, vals);
  } catch (e) {
    await errBack('/admin/system', e);
  }
  revalidatePath('/admin/system');
}

/** 采购到货入库（行政：采购审批通过后） */
export async function purchaseArriveAction(formData: FormData) {
  await requirePerm('supply.admin');
  const sb = createClient();
  try {
    const { error } = await sb.rpc('fn_purchase_arrive', {
      p_po: String(formData.get('po_id') ?? ''),
      p_supply: String(formData.get('supply_id') ?? ''),
      p_ip: getClientIp(),
    });
    if (error) throw new Error(error.message);
    await audit('supply.purchase_arrive', 'purchase_order', String(formData.get('po_id')), null, null);
  } catch (e) {
    await errBack('/supplies', e);
  }
  revalidatePath('/supplies');
}
