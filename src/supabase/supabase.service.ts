import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

@Injectable()
export class SupabaseService {
  readonly db: SupabaseClient;

  constructor(config: ConfigService) {
    this.db = createClient(
      config.get<string>('SUPABASE_URL') ?? 'http://localhost',
      config.get<string>('SUPABASE_SERVICE_ROLE_KEY') ?? 'sin-clave',
      { auth: { persistSession: false } },
    );
  }
}
