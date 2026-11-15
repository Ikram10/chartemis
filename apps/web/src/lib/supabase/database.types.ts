/**
 * Database types. Written by hand for migration 0001; replace with the generated file
 * (`pnpm db:types`) once the staging project is linked.
 */
export type Database = {
  public: {
    Tables: {
      allowlist: {
        Row: { email: string; created_at: string };
        Insert: { email: string; created_at?: string };
        Update: { email?: string; created_at?: string };
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: Record<never, never>;
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
