export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  dispatch: {
    Tables: {
      drivers: {
        Row: {
          id: string;
          owner_id: string;
          name: string;
          plate: string;
          colour: number;
          token: string;
          from_x: number;
          from_y: number;
          left_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          owner_id?: string;
          name: string;
          plate?: string;
          colour: number;
          token?: string;
          from_x?: number;
          from_y?: number;
          left_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          name?: string;
          plate?: string;
          colour?: number;
          token?: string;
          from_x?: number;
          from_y?: number;
          left_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      orders: {
        Row: {
          id: string;
          owner_id: string;
          number: number;
          customer: string;
          address: string;
          note: string;
          parcels: number;
          x: number;
          y: number;
          code: string;
          driver_id: string | null;
          position: number | null;
          status: 'waiting' | 'on_way' | 'delivered' | 'missed';
          done_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          owner_id?: string;
          number?: number;
          customer: string;
          address: string;
          note?: string;
          parcels?: number;
          x: number;
          y: number;
          code?: string;
          driver_id?: string | null;
          position?: number | null;
          status?: 'waiting' | 'on_way' | 'delivered' | 'missed';
          done_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          number?: number;
          customer?: string;
          address?: string;
          note?: string;
          parcels?: number;
          x?: number;
          y?: number;
          code?: string;
          driver_id?: string | null;
          position?: number | null;
          status?: 'waiting' | 'on_way' | 'delivered' | 'missed';
          done_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'orders_owner_id_driver_id_fkey';
            columns: ['owner_id', 'driver_id'];
            isOneToOne: false;
            referencedRelation: 'drivers';
            referencedColumns: ['id', 'owner_id'];
          },
        ];
      };
    };
    Views: Record<never, never>;
    Functions: {
      driver_view: {
        Args: { token: string };
        Returns: Json;
      };
      fill_demo: {
        Args: { language: string };
        Returns: undefined;
      };
      finish_stop: {
        Args: { token: string; stop: string; is_delivered: boolean };
        Returns: undefined;
      };
      plan_run: {
        Args: { driver: string; stops: string[] };
        Returns: undefined;
      };
      send_off: {
        Args: { driver: string };
        Returns: undefined;
      };
      track: {
        Args: { code: string };
        Returns: Json;
      };
      try_again: {
        Args: { missed: string };
        Returns: undefined;
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
