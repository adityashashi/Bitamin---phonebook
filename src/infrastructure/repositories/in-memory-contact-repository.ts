import type { Contact } from '../../domain/contact';
import type { ContactRepository } from '../../application/ports/contact-repository';

export class InMemoryContactRepository implements ContactRepository {
    private contacts: Contact[];
    private byId: Map<string, Contact>;
    private byPhone: Map<string, Contact>;

    constructor(seed: Contact[] = []) {
        this.contacts = [...seed];
        this.byId = new Map(seed.map((contact) => [contact.id, contact]));
        this.byPhone = new Map(seed.map((contact) => [contact.phone, contact]));
    }

    async findAll(): Promise<Contact[]> {
        return [...this.contacts];
    }

    async findById(id: string): Promise<Contact | undefined> {
        return this.byId.get(id);
    }

    async findByPhone(phone: string): Promise<Contact | undefined> {
        return this.byPhone.get(phone);
    }

    async create(contact: Contact): Promise<void> {
        this.contacts.push(contact);
        this.byId.set(contact.id, contact);
        this.byPhone.set(contact.phone, contact);
    }

    async update(contact: Contact): Promise<void> {
        const index = this.contacts.findIndex((item) => item.id === contact.id);
        if (index >= 0) {
            const previous = this.contacts[index];
            this.contacts[index] = contact;
            this.byId.set(contact.id, contact);
            if (previous.phone !== contact.phone) {
                this.byPhone.delete(previous.phone);
            }
            this.byPhone.set(contact.phone, contact);
        }
    }

    async delete(id: string): Promise<boolean> {
        const index = this.contacts.findIndex((item) => item.id === id);
        if (index < 0) {
            return false;
        }

        const [removed] = this.contacts.splice(index, 1);
        if (removed) {
            this.byId.delete(removed.id);
            this.byPhone.delete(removed.phone);
        }
        return true;
    }
}
