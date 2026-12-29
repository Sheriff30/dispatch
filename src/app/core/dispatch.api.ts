import { inject, Service } from '@angular/core';

import type { Database } from '@/types/database.types';

import type { Place } from './routes';
import { SUPABASE } from './supabase';

type Tables = Database['dispatch']['Tables'];

export const STATUSES = ['waiting', 'on_way', 'delivered', 'missed'] as const;
export type Status = (typeof STATUSES)[number];

export type OrderDetails = Pick<Tables['orders']['Row'], 'customer' | 'address' | 'note' | 'parcels'>;
export type NewOrder = OrderDetails & Place;
export type Order = NewOrder & {
  id: string;
  number: number;
  code: string;
  driverId: string | null;
  position: number;
  status: Status;
  doneAt: string | null;
};
export type DriverDetails = Pick<Tables['drivers']['Row'], 'name' | 'plate' | 'colour'>;
/** `from` is where they last were, and `leftAt` when they left it: null at the depot. */
export type Driver = DriverDetails & { id: string; token: string; from: Place; leftAt: string | null };

export type Stop = NewOrder & { id: string; number: number; status: Status };
export type Run = { name: string; from: Place; leftAt: string | null; stops: Stop[] };
export type Tracked = Place & {
  number: number;
  status: Status;
  parcels: number;
  doneAt: string | null;
  driver: string | null;
  from: Place;
  leftAt: string | null;
  /** The stops before this one. */
  before: Place[];
};
type Left = { fromX: number; fromY: number };

const ORDER = 'id, number, customer, address, note, parcels, x, y, code, driver_id, position, status, done_at';
const EVERYTHING = 1000;

@Service()
export class DispatchApi {
  private readonly supabase = inject(SUPABASE);

  /** The newest first. */
  async orders(): Promise<Order[]> {
    const client = await this.supabase();
    const { data, error } = await client
      .from('orders')
      .select(ORDER)
      .order('number', { ascending: false })
      .limit(EVERYTHING);
    if (error) throw error;
    return data.map(({ driver_id: driverId, done_at: doneAt, position, ...order }) => ({
      ...order,
      driverId,
      doneAt,
      position: position ?? 0,
    }));
  }

  async drivers(): Promise<Driver[]> {
    const client = await this.supabase();
    const { data, error } = await client
      .from('drivers')
      .select('id, name, plate, colour, token, from_x, from_y, left_at')
      .order('created_at')
      .order('id');
    if (error) throw error;
    return data.map(({ from_x, from_y, left_at: leftAt, ...driver }) => ({
      ...driver,
      leftAt,
      from: { x: Number(from_x), y: Number(from_y) },
    }));
  }

  async addOrder(order: NewOrder): Promise<void> {
    const client = await this.supabase();
    const { error } = await client.from('orders').insert(order);
    if (error) throw error;
  }

  async removeOrder(id: string): Promise<void> {
    const client = await this.supabase();
    const { error } = await client.from('orders').delete().eq('id', id);
    if (error) throw error;
  }

  async tryAgain(missed: string): Promise<void> {
    const client = await this.supabase();
    const { error } = await client.rpc('try_again', { missed });
    if (error) throw error;
  }

  async saveDriver(id: string | null, details: DriverDetails): Promise<void> {
    const client = await this.supabase();
    const { error } = await (id
      ? client.from('drivers').update(details).eq('id', id)
      : client.from('drivers').insert(details));
    if (error) throw error;
  }

  /** What they carried is nobody's again. */
  async removeDriver(id: string): Promise<void> {
    const client = await this.supabase();
    const { error: failure } = await client.rpc('plan_run', { driver: id, stops: [] });
    if (failure) throw failure;
    const { error } = await client.from('drivers').delete().eq('id', id);
    if (error) throw error;
  }

  /** These stops, in this order. */
  async plan(driver: string, stops: string[]): Promise<void> {
    const client = await this.supabase();
    const { error } = await client.rpc('plan_run', { driver, stops });
    if (error) throw error;
  }

  async sendOff(driver: string): Promise<void> {
    const client = await this.supabase();
    const { error } = await client.rpc('send_off', { driver });
    if (error) throw error;
  }

  /** For whoever has the driver's link. */
  async run(token: string): Promise<Run | null> {
    const client = await this.supabase();
    const { data, error } = await client.rpc('driver_view', { token });
    if (error) throw error;
    const run = data as unknown as (Omit<Run, 'from'> & Left) | null;
    return run && { ...run, from: { x: run.fromX, y: run.fromY } };
  }

  async finish(token: string, stop: string, isDelivered: boolean): Promise<void> {
    const client = await this.supabase();
    const { error } = await client.rpc('finish_stop', { token, stop, is_delivered: isDelivered });
    if (error) throw error;
  }

  /** For whoever has the order's link. */
  async track(code: string): Promise<Tracked | null> {
    const client = await this.supabase();
    const { data, error } = await client.rpc('track', { code });
    if (error) throw error;
    const order = data as unknown as (Omit<Tracked, 'from'> & Left) | null;
    return order && { ...order, from: { x: order.fromX, y: order.fromY } };
  }
}
