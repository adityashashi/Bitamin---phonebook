import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { JsonFileContactRepository } from '../src/infrastructure/repositories/json-file-contact-repository';
import type { Contact } from '../src/domain/contact';
import { StorageError } from '../src/domain/errors';

function createContact(overrides: Partial<Contact> = {}): Contact {
    const now = new Date().toISOString();
    return {
        id: overrides.id ?? 'id-1',
        firstName: overrides.firstName ?? 'Jane',
        lastName: overrides.lastName ?? 'Doe',
        phone: overrides.phone ?? '555-9999',
        email: overrides.email,
        address: overrides.address,
        tags: overrides.tags ?? [],
        createdAt: overrides.createdAt ?? now,
        updatedAt: overrides.updatedAt ?? now
    };
}

describe('JsonFileContactRepository', () => {
    it('persists create/update/delete operations to disk', async () => {
        const folder = await mkdtemp(join(tmpdir(), 'phonebook-test-'));
        const filePath = join(folder, 'contacts.json');
        const repository = new JsonFileContactRepository(filePath);

        const first = createContact();
        const second = createContact({ id: 'id-2', phone: '555-8888', firstName: 'John' });

        await repository.create(first);
        await repository.create(second);

        const all = await repository.findAll();
        expect(all).toHaveLength(2);

        await repository.update({ ...first, lastName: 'Updated' });
        const updated = await repository.findById(first.id);
        expect(updated?.lastName).toBe('Updated');

        const removed = await repository.delete(second.id);
        expect(removed).toBe(true);

        const final = await repository.findAll();
        expect(final).toHaveLength(1);

        const content = await readFile(filePath, 'utf8');
        expect(content.includes('Updated')).toBe(true);

        await rm(folder, { recursive: true, force: true });
    });

    it('throws StorageError when JSON is corrupted', async () => {
        const folder = await mkdtemp(join(tmpdir(), 'phonebook-test-'));
        const filePath = join(folder, 'contacts.json');
        await writeFile(filePath, '{invalid-json', 'utf8');

        const repository = new JsonFileContactRepository(filePath);
        await expect(repository.findAll()).rejects.toBeInstanceOf(StorageError);

        await rm(folder, { recursive: true, force: true });
    });

    it('enforces max file size guard when configured', async () => {
        const previous = process.env.PHONEBOOK_MAX_FILE_BYTES;
        const folder = await mkdtemp(join(tmpdir(), 'phonebook-test-'));
        const filePath = join(folder, 'contacts.json');

        try {
            await writeFile(filePath, JSON.stringify([createContact()]), 'utf8');
            process.env.PHONEBOOK_MAX_FILE_BYTES = '2';

            const repository = new JsonFileContactRepository(filePath);
            await expect(repository.findAll()).rejects.toBeInstanceOf(StorageError);
        } finally {
            if (previous === undefined) {
                delete process.env.PHONEBOOK_MAX_FILE_BYTES;
            } else {
                process.env.PHONEBOOK_MAX_FILE_BYTES = previous;
            }

            await rm(folder, { recursive: true, force: true });
        }
    });
});
