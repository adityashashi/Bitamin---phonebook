import { randomUUID } from 'node:crypto';
import type {
    AddContactInput,
    Contact,
    ListContactsInput,
    PaginatedResult,
    SearchContactsInput,
    UpdateContactInput
} from '../../domain/contact';
import { ConflictError, NotFoundError } from '../../domain/errors';
import {
    FIELD_LIMITS,
    normalizeTags,
    validateOptionalEmail,
    validateOptionalLimitedString,
    validatePagination,
    validatePhone,
    validateLimitedString,
    validateSearchQuery
} from '../../domain/validation';
import type { ContactRepository } from '../ports/contact-repository';
import { ValidationError } from '../../domain/errors';

export class PhonebookService {
    constructor(private readonly repository: ContactRepository) { }

    async addContact(input: AddContactInput): Promise<Contact> {
        const hardLimit = process.env.PHONEBOOK_MAX_CONTACTS ? Number(process.env.PHONEBOOK_MAX_CONTACTS) : undefined;
        if (hardLimit !== undefined && Number.isFinite(hardLimit) && hardLimit > 0) {
            const current = await this.repository.findAll();
            if (current.length >= hardLimit) {
                throw new ValidationError(`Contact limit reached (${hardLimit}).`);
            }
        }

        const firstName = validateLimitedString(input.firstName, 'First name', FIELD_LIMITS.firstName);
        const lastName = validateLimitedString(input.lastName, 'Last name', FIELD_LIMITS.lastName);
        const phone = validatePhone(input.phone);
        const email = validateOptionalEmail(input.email);
        const address = validateOptionalLimitedString(input.address, 'Address', FIELD_LIMITS.address);
        const tags = normalizeTags(input.tags);

        const existing = await this.repository.findByPhone(phone);
        if (existing) {
            throw new ConflictError('A contact with this phone already exists.');
        }

        const now = new Date().toISOString();
        const contact: Contact = {
            id: randomUUID(),
            firstName,
            lastName,
            phone,
            email,
            address,
            tags,
            createdAt: now,
            updatedAt: now
        };

        await this.repository.create(contact);
        return contact;
    }

    async updateContact(id: string, input: UpdateContactInput): Promise<Contact> {
        const existing = await this.repository.findById(id);
        if (!existing) {
            throw new NotFoundError(`Contact with id ${id} not found.`);
        }

        const nextPhone = input.phone ? validatePhone(input.phone) : existing.phone;

        if (nextPhone !== existing.phone) {
            const phoneOwner = await this.repository.findByPhone(nextPhone);
            if (phoneOwner && phoneOwner.id !== existing.id) {
                throw new ConflictError('A contact with this phone already exists.');
            }
        }

        const updated: Contact = {
            ...existing,
            firstName:
                input.firstName !== undefined
                    ? validateLimitedString(input.firstName, 'First name', FIELD_LIMITS.firstName)
                    : existing.firstName,
            lastName:
                input.lastName !== undefined
                    ? validateLimitedString(input.lastName, 'Last name', FIELD_LIMITS.lastName)
                    : existing.lastName,
            phone: nextPhone,
            email: input.email !== undefined ? validateOptionalEmail(input.email) : existing.email,
            address:
                input.address !== undefined
                    ? validateOptionalLimitedString(input.address, 'Address', FIELD_LIMITS.address)
                    : existing.address,
            tags: input.tags !== undefined ? normalizeTags(input.tags) : existing.tags,
            updatedAt: new Date().toISOString()
        };

        await this.repository.update(updated);
        return updated;
    }

    async deleteContact(id: string): Promise<void> {
        const deleted = await this.repository.delete(id);
        if (!deleted) {
            throw new NotFoundError(`Contact with id ${id} not found.`);
        }
    }

    async listContacts(input: ListContactsInput = {}): Promise<PaginatedResult<Contact>> {
        const { page, limit } = validatePagination(input.page, input.limit);
        const sortBy = input.sortBy ?? 'firstName';
        const order = input.order ?? 'asc';

        const all = await this.repository.findAll();
        const sorted = [...all].sort((a, b) => {
            const left = a[sortBy];
            const right = b[sortBy];
            const value = String(left).localeCompare(String(right), undefined, { sensitivity: 'base' });
            return order === 'asc' ? value : -value;
        });

        return this.paginate(sorted, page, limit);
    }

    async searchContacts(input: SearchContactsInput): Promise<PaginatedResult<Contact>> {
        const query = validateSearchQuery(input.query).toLowerCase();
        const field = input.field ?? 'all';
        const { page, limit } = validatePagination(input.page, input.limit);

        const all = await this.repository.findAll();
        const filtered = all.filter((contact) => {
            const fullName = `${contact.firstName} ${contact.lastName}`.toLowerCase();
            const byName = fullName.includes(query);
            const byPhone = contact.phone.toLowerCase().includes(query);
            const byEmail = (contact.email ?? '').toLowerCase().includes(query);
            const byTag = contact.tags.some((tag) => tag.toLowerCase().includes(query));

            if (field === 'name') return byName;
            if (field === 'phone') return byPhone;
            if (field === 'email') return byEmail;
            if (field === 'tag') return byTag;
            return byName || byPhone || byEmail || byTag;
        });

        const sorted = filtered.sort((a, b) =>
            `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`, undefined, {
                sensitivity: 'base'
            })
        );

        return this.paginate(sorted, page, limit);
    }

    private paginate(items: Contact[], page: number, limit: number): PaginatedResult<Contact> {
        const total = items.length;
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const start = (page - 1) * limit;
        const pagedItems = items.slice(start, start + limit);

        return {
            items: pagedItems,
            total,
            page,
            limit,
            totalPages
        };
    }
}
