import type { Contact } from '../../domain/contact';

export interface ContactRepository {
    findAll(): Promise<Contact[]>;
    findById(id: string): Promise<Contact | undefined>;
    findByPhone(phone: string): Promise<Contact | undefined>;
    create(contact: Contact): Promise<void>;
    update(contact: Contact): Promise<void>;
    delete(id: string): Promise<boolean>;
}
