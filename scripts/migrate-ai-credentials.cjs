// Run on a trusted machine after the SQL migration. Never prints credentials.
require('@next/env').loadEnvConfig(process.cwd());
const { createClient } = require('@supabase/supabase-js');
const { createCipheriv, createDecipheriv, randomBytes } = require('node:crypto');

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const key = Buffer.from(process.env.AI_CREDENTIALS_ENCRYPTION_KEY || '', 'base64');
  if (!url || !serviceKey || key.length !== 32) throw new Error('Configure as variáveis de servidor antes de migrar.');
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  let migrated = 0;
  // Always read from the beginning because successful rows are removed.
  while (true) {
    const { data: rows, error } = await db.from('ai_legacy_credentials').select('user_id, config').limit(100);
    if (error) throw new Error('Não foi possível ler a fila de migração.');
    if (!rows.length) break;
    for (const row of rows) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      cipher.setAAD(Buffer.from(row.user_id));
      const plaintext = JSON.stringify(row.config);
      const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
      const value = [iv, cipher.getAuthTag(), encrypted].map(part => part.toString('base64')).join('.');
      const { error: insertError } = await db.from('ai_credentials').insert({ user_id: row.user_id, encrypted_config: value });
      if (insertError && insertError.code !== '23505') throw new Error('Falha ao salvar. A linha antiga foi preservada para revisão.');
      const { data: saved, error: readError } = await db.from('ai_credentials').select('encrypted_config').eq('user_id', row.user_id).single();
      if (readError || !saved) throw new Error('Falha na leitura de verificação. A linha antiga foi preservada.');
      const [ivRead, tag, ciphertext] = saved.encrypted_config.split('.').map(part => Buffer.from(part, 'base64'));
      const decipher = createDecipheriv('aes-256-gcm', key, ivRead);
      decipher.setAAD(Buffer.from(row.user_id));
      decipher.setAuthTag(tag);
      if (Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8') !== plaintext) throw new Error('Falha na verificação da criptografia.');
      const { error: deleteError } = await db.from('ai_legacy_credentials').delete().eq('user_id', row.user_id);
      if (deleteError) throw new Error('Falha na limpeza. Revise conflitos antes de repetir.');
      migrated++;
    }
  }
  console.log(`Migração concluída. Registros migrados: ${migrated}.`);
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
