import { access, readFile, stat } from 'node:fs/promises';
import { constants } from 'node:fs';
import type { Contact } from '../../domain/contact';
import type { ContactRepository } from '../../application/ports/contact-repository';
import { atomicWriteFile } from '../utils/atomic-file';
import { StorageError } from '../../domain/errors';

export class JsonFileContactRepository implements ContactRepository {
    private writeChain: Promise<void> = Promise.resolve();

    constructor(private readonly filePath: string) { }

    async findAll(): Promise<Contact[]> {
        return this.readContacts();
    }

    async findById(id: string): Promise<Contact | undefined> {
        const contacts = await this.readContacts();
        return contacts.find((contact) => contact.id === id);
    }

    async findByPhone(phone: string): Promise<Contact | undefined> {
        const contacts = await this.readContacts();
        return contacts.find((contact) => contact.phone === phone);
    }

    async create(contact: Contact): Promise<void> {
        await this.runSerializedWrite(async () => {
            const contacts = await this.readContacts();
            contacts.push(contact);
            await this.writeContacts(contacts);
        });
    }

    async update(contact: Contact): Promise<void> {
        await this.runSerializedWrite(async () => {
            const contacts = await this.readContacts();
            const index = contacts.findIndex((item) => item.id === contact.id);
            if (index >= 0) {
                contacts[index] = contact;
                await this.writeContacts(contacts);
            }
        });
    }

    async delete(id: string): Promise<boolean> {
        return this.runSerializedWrite(async () => {
            const contacts = await this.readContacts();
            const index = contacts.findIndex((item) => item.id === id);
            if (index < 0) {
                return false;
            }

            contacts.splice(index, 1);
            await this.writeContacts(contacts);
            return true;
        });
    }

    private async readContacts(): Promise<Contact[]> {
        const exists = await this.exists();
        if (!exists) {
            await this.writeContacts([]);
            return [];
        }

        const fileStat = await stat(this.filePath);
        const maxBytes = process.env.PHONEBOOK_MAX_FILE_BYTES
            ? Number(process.env.PHONEBOOK_MAX_FILE_BYTES)
            : 25 * 1024 * 1024;

        if (Number.isFinite(maxBytes) && maxBytes > 0 && fileStat.size > maxBytes) {
            throw new StorageError(`Contacts file exceeds max allowed size (${maxBytes} bytes).`);
        }

        const raw = await readFile(this.filePath, 'utf8');
        if (!raw.trim()) {
            return [];
        }

        let parsed: unknown;
        try {
            parsed = JSON.parse(raw);
        } catch {
            throw new StorageError('Contacts file is corrupted and cannot be parsed as JSON.');
        }

        if (!Array.isArray(parsed)) {
            throw new StorageError('Contacts file is invalid. Expected a JSON array.');
        }

        return parsed.map((entry, index) => this.ensureValidContact(entry, index));
    }

    private async writeContacts(contacts: Contact[]): Promise<void> {
        await atomicWriteFile(this.filePath, JSON.stringify(contacts, null, 2));
    }

    private async exists(): Promise<boolean> {
        try {
            await access(this.filePath, constants.F_OK);
            return true;
        } catch {
            return false;
        }
    }

    private async runSerializedWrite<T>(operation: () => Promise<T>): Promise<T> {
        const next = this.writeChain.then(operation, operation);
        this.writeChain = next.then(
            () => undefined,
            () => undefined
        );
        return next;
    }

    private ensureValidContact(entry: unknown, index: number): Contact {
        if (!entry || typeof entry !== 'object') {
            throw new StorageError(`Contacts file has invalid record at index ${index}.`);
        }

        const contact = entry as Partial<Contact>;
        if (
            typeof contact.id !== 'string' ||
            typeof contact.firstName !== 'string' ||
            typeof contact.lastName !== 'string' ||
            typeof contact.phone !== 'string' ||
            typeof contact.createdAt !== 'string' ||
            typeof contact.updatedAt !== 'string' ||
            !Array.isArray(contact.tags)
        ) {
            throw new StorageError(`Contacts file has malformed record at index ${index}.`);
        }

        if (contact.email !== undefined && typeof contact.email !== 'string') {
            throw new StorageError(`Contacts file has invalid email type at index ${index}.`);
        }

        if (contact.address !== undefined && typeof contact.address !== 'string') {
            throw new StorageError(`Contacts file has invalid address type at index ${index}.`);
        }

        if (contact.tags.some((tag) => typeof tag !== 'string')) {
            throw new StorageError(`Contacts file has invalid tags at index ${index}.`);
        }

        return {
            id: contact.id,
            firstName: contact.firstName,
            lastName: contact.lastName,
            phone: contact.phone,
            email: contact.email,
            address: contact.address,
            tags: contact.tags,
            createdAt: contact.createdAt,
            updatedAt: contact.updatedAt
        };
    }
}
