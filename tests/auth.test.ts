import {it,expect} from 'vitest';
import {hashPassword,verifyPassword} from '@/lib/auth/password';
import {PGlite} from '@electric-sql/pglite';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
it('hashes salted passwords and rejects incorrect ones',async()=>{const a=await hashPassword('Fixture-Secret123');const b=await hashPassword('Fixture-Secret123');expect(a).not.toBe(b);expect(a).not.toContain('Fixture');expect(await verifyPassword('Fixture-Secret123',a)).toBe(true);expect(await verifyPassword('wrong',a)).toBe(false);});
it('persists committed data after database close and reopen',async()=>{const dir=await mkdtemp(path.join(tmpdir(),'faces-persistence-'));const first=new PGlite(dir);await first.exec('create table persistence_check(value integer)');await first.query('insert into persistence_check values($1)',[42]);await first.close();const second=new PGlite(dir);expect((await second.query<{value:number}>('select value from persistence_check')).rows[0].value).toBe(42);await second.close();},30000);
