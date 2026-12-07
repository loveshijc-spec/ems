'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { requirePerm, audit } from '@/lib/session';

async function errBack(back: string, e: unknown): Promise<never> {
  const msg = e instanceof Error ? e.message : String(e);
  redirect(`${back}${back.includes('?') ? '&' : '?'}error=${encodeURIComponent(msg)}`);
}

export async function taskMoveAction(formData: FormData) {
  await requirePerm('proj.write');
  const sb = createClient();
  const id = String(formData.get('id') ?? '');
  const status = String(formData.get('status') ?? '');
  const back = String(formData.get('back') ?? '/tasks');
  try {
    const { error } = await sb.from('tasks').update({
      status,
      done_at: status === 'done' ? new Date().toISOString() : null,
    }).eq('id', id);
    if (error) throw new Error(error.message);
    await audit('task.move', 'task', id, null, { status });
  } catch (e) {
    await errBack(back, e);
  }
  revalidatePath(back);
  revalidatePath('/projects');
}

export async function taskCreateAction(formData: FormData) {
  const s = await requirePerm('proj.write');
  const sb = createClient();
  const back = String(formData.get('back') ?? '/projects');
  const vals = {
    company_id: (await sb.rpc('fn_company_id')).data,
    project_id: String(formData.get('project_id') ?? '') || null,
    title: String(formData.get('title') ?? '').trim(),
    assignee_id: String(formData.get('assignee_id') ?? '') || null,
    priority: String(formData.get('priority') ?? 'medium'),
    status: 'todo',
    due_date: String(formData.get('due_date') ?? '') || null,
    reporter_id: s.userId,
  };
  if (!vals.title) await errBack(back, new Error('标题必填'));
  if (!vals.project_id) await errBack(back, new Error('请选择项目'));
  try {
    const { error } = await sb.from('tasks').insert(vals);
    if (error) throw new Error(error.message);
    await audit('task.create', 'task', null, null, vals);
  } catch (e) {
    await errBack(back, e);
  }
  revalidatePath(back);
  revalidatePath('/tasks');
}

export async function timesheetSaveAction(formData: FormData) {
  const s = await requirePerm('timesheet.self');
  const sb = createClient();
  const back = '/timesheets';
  const vals = {
    company_id: (await sb.rpc('fn_company_id')).data,
    user_id: s.userId,
    project_id: String(formData.get('project_id') ?? '') || null,
    task_id: String(formData.get('task_id') ?? '') || null,
    work_date: String(formData.get('work_date') ?? ''),
    hours: Number(formData.get('hours') ?? 0),
    note: String(formData.get('note') ?? '') || null,
  };
  if (!vals.work_date || !vals.hours) await errBack(back, new Error('日期与工时必填'));
  if (!vals.project_id) await errBack(back, new Error('请选择项目'));
  try {
    const { error } = await sb.from('timesheets').upsert(vals, { onConflict: 'user_id,work_date,project_id,task_id' });
    if (error) throw new Error(error.message);
    await audit('timesheet.save', 'timesheet', `${vals.work_date}`, null, { hours: vals.hours });
  } catch (e) {
    await errBack(back, e);
  }
  revalidatePath(back);
}

export async function projectSaveAction(formData: FormData) {
  const s = await requirePerm('proj.admin');
  const sb = createClient();
  const back = '/projects';
  const vals = {
    name: String(formData.get('name') ?? '').trim(),
    code: String(formData.get('code') ?? '').trim() || null,
    owner_id: String(formData.get('owner_id') ?? '') || s.userId,
    status: 'active',
    start_date: String(formData.get('start_date') ?? '') || null,
    end_date: String(formData.get('end_date') ?? '') || null,
    remark: String(formData.get('remark') ?? '') || null,
  };
  if (!vals.name) await errBack(back, new Error('项目名必填'));
  try {
    const { data, error } = await sb.from('projects').insert({ ...vals, company_id: (await sb.rpc('fn_company_id')).data }).select('id').single();
    if (error) throw new Error(error.message);
    await sb.from('project_members').insert({ company_id: (await sb.rpc('fn_company_id')).data, project_id: data!.id, user_id: vals.owner_id!, role_in_project: '负责人' });
    await audit('project.create', 'project', data!.id, null, vals);
  } catch (e) {
    await errBack(back, e);
  }
  revalidatePath(back);
}

export async function memberAddAction(formData: FormData) {
  await requirePerm('proj.write');
  const sb = createClient();
  const project = String(formData.get('project_id') ?? '');
  const back = `/projects/${project}`;
  try {
    const { error } = await sb.from('project_members').insert({
      company_id: (await sb.rpc('fn_company_id')).data,
      project_id: project,
      user_id: String(formData.get('user_id') ?? ''),
      role_in_project: String(formData.get('role_in_project') ?? '成员'),
    });
    if (error) throw new Error(error.message);
    await audit('project.member_add', 'project_member', project, null, null);
  } catch (e) {
    await errBack(back, e);
  }
  revalidatePath(back);
}
