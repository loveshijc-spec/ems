'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { requirePerm, audit } from '@/lib/session';
import { getClientIp } from '@/lib/ip';

async function errBack(back: string, e: unknown): Promise<never> {
  const msg = e instanceof Error ? e.message : String(e);
  redirect(`${back}${back.includes('?') ? '&' : '?'}error=${encodeURIComponent(msg)}`);
}

export async function assetBorrowAction(formData: FormData) {
  const s = await requirePerm('asset.read');
  const sb = createClient();
  try {
    const { error } = await sb.rpc('fn_asset_borrow', {
      p_asset: String(formData.get('asset_id') ?? ''),
      p_note: String(formData.get('note') ?? '') || null,
      p_ip: getClientIp(),
    });
    if (error) throw new Error(error.message);
    await audit('asset.borrow', 'asset', String(formData.get('asset_id')), null, null);
  } catch (e) {
    await errBack('/assets', e);
  }
  revalidatePath('/assets');
}

export async function assetReturnAction(formData: FormData) {
  await requirePerm('asset.read');
  const sb = createClient();
  try {
    const { error } = await sb.rpc('fn_asset_return', {
      p_asset: String(formData.get('asset_id') ?? ''),
      p_note: null,
      p_ip: getClientIp(),
    });
    if (error) throw new Error(error.message);
    await audit('asset.return', 'asset', String(formData.get('asset_id')), null, null);
  } catch (e) {
    await errBack('/assets', e);
  }
  revalidatePath('/assets');
}

export async function assetCreateAction(formData: FormData) {
  await requirePerm('asset.admin');
  const sb = createClient();
  const vals = {
    code: String(formData.get('code') ?? '').trim(),
    name: String(formData.get('name') ?? '').trim(),
    category: String(formData.get('category') ?? '其他'),
    status: 'idle',
  };
  if (!vals.code || !vals.name) await errBack('/assets', new Error('编号与名称必填'));
  try {
    const { error } = await sb.from('assets').insert({ ...vals, company_id: (await sb.rpc('fn_company_id')).data });
    if (error) throw new Error(error.message);
    await audit('asset.create', 'asset', null, null, vals);
  } catch (e) {
    await errBack('/assets', e);
  }
  revalidatePath('/assets');
}

export async function supplyTakeAction(formData: FormData) {
  await requirePerm('supply.read');
  const sb = createClient();
  try {
    const { error } = await sb.rpc('fn_supply_take', {
      p_supply: String(formData.get('supply_id') ?? ''),
      p_qty: Number(formData.get('qty') ?? 1),
      p_note: String(formData.get('note') ?? '') || null,
      p_ip: getClientIp(),
    });
    if (error) throw new Error(error.message);
    await audit('supply.take', 'supply', String(formData.get('supply_id')), null, { qty: formData.get('qty') });
  } catch (e) {
    await errBack('/supplies', e);
  }
  revalidatePath('/supplies');
}

export async function supplyRestockAction(formData: FormData) {
  await requirePerm('supply.admin');
  const sb = createClient();
  try {
    const { error } = await sb.rpc('fn_supply_restock', {
      p_supply: String(formData.get('supply_id') ?? ''),
      p_qty: Number(formData.get('qty') ?? 1),
      p_note: null,
      p_ip: getClientIp(),
    });
    if (error) throw new Error(error.message);
    await audit('supply.restock', 'supply', String(formData.get('supply_id')), null, { qty: formData.get('qty') });
  } catch (e) {
    await errBack('/supplies', e);
  }
  revalidatePath('/supplies');
}

export async function supplyCreateAction(formData: FormData) {
  await requirePerm('supply.admin');
  const sb = createClient();
  const vals = {
    name: String(formData.get('name') ?? '').trim(),
    unit: String(formData.get('unit') ?? '件'),
    stock: Number(formData.get('stock') ?? 0),
    alert_stock: Number(formData.get('alert_stock') ?? 0),
  };
  if (!vals.name) await errBack('/supplies', new Error('名称必填'));
  try {
    const { error } = await sb.from('supplies').insert({ ...vals, company_id: (await sb.rpc('fn_company_id')).data });
    if (error) throw new Error(error.message);
    await audit('supply.create', 'supply', null, null, vals);
  } catch (e) {
    await errBack('/supplies', e);
  }
  revalidatePath('/supplies');
}

export async function roomBookAction(formData: FormData) {
  const s = await requirePerm('room.book');
  const sb = createClient();
  const day = String(formData.get('day') ?? '');
  const start = String(formData.get('start') ?? '');
  const end = String(formData.get('end') ?? '');
  try {
    const { data, error } = await sb.rpc('fn_book_room', {
      p_room: String(formData.get('room_id') ?? ''),
      p_title: String(formData.get('title') ?? '').trim() || `${s.profile?.full_name ?? ''}的预订`,
      p_start: `${day}T${start}:00+08:00`,
      p_end: `${day}T${end}:00+08:00`,
      p_ip: getClientIp(),
    });
    if (error) throw new Error(error.message);
    await audit('room.book', 'room_booking', String(data), null, { day, start, end });
  } catch (e) {
    await errBack('/rooms', e);
  }
  revalidatePath('/rooms');
}

export async function roomCancelAction(formData: FormData) {
  await requirePerm('room.book');
  const sb = createClient();
  try {
    const { error } = await sb.rpc('fn_cancel_booking', { p_id: String(formData.get('id') ?? ''), p_ip: getClientIp() });
    if (error) throw new Error(error.message);
    await audit('room.cancel', 'room_booking', String(formData.get('id')), null, null);
  } catch (e) {
    await errBack('/rooms', e);
  }
  revalidatePath('/rooms');
}
