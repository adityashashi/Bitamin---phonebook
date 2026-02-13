import { describe, expect, it } from 'vitest';
import { PhonebookService } from '../src/application/services/phonebook-service';
import { ConflictError, NotFoundError, ValidationError } from '../src/domain/errors';
import { InMemoryContactRepository } from '../src/infrastructure/repositories/in-memory-contact-repository';

describe('PhonebookService', () => {
    it('adds a valid contact', async () => {
        const service = new PhonebookService(new InMemoryContactRepository());

        const created = await service.addContact({
            firstName: 'Jane',
            lastName: 'Doe',
            phone: '+1 555 1200',
            email: 'jane@example.com',
            tags: ['friend', 'work']
        });

        expect(created.id).toBeTruthy();
        expect(created.firstName).toBe('Jane');
        expect(created.tags).toEqual(['friend', 'work']);
    });

    it('rejects duplicate phone numbers', async () => {
        const service = new PhonebookService(new InMemoryContactRepository());

        await service.addContact({
            firstName: 'Jane',
            lastName: 'Doe',
            phone: '555-1111'
        });

        await expect(
            service.addContact({
                firstName: 'John',
                lastName: 'Smith',
                phone: '555-1111'
            })
        ).rejects.toBeInstanceOf(ConflictError);
    });

    it('updates and deletes contacts', async () => {
        const service = new PhonebookService(new InMemoryContactRepository());
        const created = await service.addContact({
            firstName: 'Alice',
            lastName: 'Wong',
            phone: '555-2000'
        });

        const updated = await service.updateContact(created.id, {
            lastName: 'Lee',
            tags: ['family']
        });

        expect(updated.lastName).toBe('Lee');
        expect(updated.tags).toEqual(['family']);

        await service.deleteContact(created.id);

        await expect(service.updateContact(created.id, { firstName: 'Nope' })).rejects.toBeInstanceOf(
            NotFoundError
        );
    });

    it('supports paginated list and search', async () => {
        const service = new PhonebookService(new InMemoryContactRepository());

        await service.addContact({ firstName: 'Amy', lastName: 'Zero', phone: '555-3000', tags: ['vip'] });
        await service.addContact({ firstName: 'Bob', lastName: 'One', phone: '555-3001', tags: ['normal'] });
        await service.addContact({ firstName: 'Cara', lastName: 'Two', phone: '555-3002', tags: ['vip'] });

        const pageOne = await service.listContacts({ page: 1, limit: 2, sortBy: 'firstName', order: 'asc' });
        expect(pageOne.items).toHaveLength(2);
        expect(pageOne.total).toBe(3);

        const search = await service.searchContacts({ query: 'vip', field: 'tag', page: 1, limit: 10 });
        expect(search.items).toHaveLength(2);
    });

    it('validates pagination values', async () => {
        const service = new PhonebookService(new InMemoryContactRepository());

        await expect(service.listContacts({ page: 0, limit: 10 })).rejects.toBeInstanceOf(ValidationError);
    });

    it('rejects oversized fields', async () => {
        const service = new PhonebookService(new InMemoryContactRepository());

        await expect(
            service.addContact({
                firstName: 'A'.repeat(81),
                lastName: 'Doe',
                phone: '555-7000'
            })
        ).rejects.toBeInstanceOf(ValidationError);
    });

    it('enforces max contacts when configured', async () => {
        const previous = process.env.PHONEBOOK_MAX_CONTACTS;
        try {
            process.env.PHONEBOOK_MAX_CONTACTS = '1';

            const service = new PhonebookService(new InMemoryContactRepository());
            await service.addContact({ firstName: 'Amy', lastName: 'One', phone: '555-8100' });

            await expect(
                service.addContact({ firstName: 'Bob', lastName: 'Two', phone: '555-8101' })
            ).rejects.toBeInstanceOf(ValidationError);
        } finally {
            if (previous === undefined) {
                delete process.env.PHONEBOOK_MAX_CONTACTS;
            } else {
                process.env.PHONEBOOK_MAX_CONTACTS = previous;
            }
        }
    });
});
