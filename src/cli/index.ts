import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { resolve } from 'node:path';
import type {
    AddContactInput,
    Contact,
    ListContactsInput,
    SearchContactsInput,
    UpdateContactInput
} from '../domain/contact';
import { ConflictError, NotFoundError, StorageError, ValidationError } from '../domain/errors';
import type { ContactRepository } from '../application/ports/contact-repository';
import { PhonebookService } from '../application/services/phonebook-service';
import { InMemoryContactRepository } from '../infrastructure/repositories/in-memory-contact-repository';
import { JsonFileContactRepository } from '../infrastructure/repositories/json-file-contact-repository';

type Command =
    | { name: 'add'; options: Record<string, string | boolean> }
    | { name: 'update'; options: Record<string, string | boolean> }
    | { name: 'delete'; options: Record<string, string | boolean> }
    | { name: 'list'; options: Record<string, string | boolean> }
    | { name: 'search'; options: Record<string, string | boolean> }
    | { name: 'help'; options: Record<string, string | boolean> }
    | { name: 'interactive'; options: Record<string, string | boolean> };

function parseArgs(argv: string[]): Command {
    if (argv.length === 0) {
        return { name: 'interactive', options: {} };
    }

    const [rawCommand, ...rest] = argv;
    const command = rawCommand.toLowerCase();
    const options = parseOptions(rest);

    if (
        command === 'add' ||
        command === 'update' ||
        command === 'delete' ||
        command === 'list' ||
        command === 'search' ||
        command === 'help'
    ) {
        return { name: command, options };
    }

    return { name: 'help', options };
}

function parseOptions(tokens: string[]): Record<string, string | boolean> {
    const options: Record<string, string | boolean> = {};

    for (let index = 0; index < tokens.length; index += 1) {
        const token = tokens[index];
        if (!token.startsWith('--')) {
            continue;
        }

        const withoutPrefix = token.slice(2);
        const equalsIndex = withoutPrefix.indexOf('=');

        if (equalsIndex >= 0) {
            const key = withoutPrefix.slice(0, equalsIndex);
            const value = withoutPrefix.slice(equalsIndex + 1);
            options[key] = value;
            continue;
        }

        const nextToken = tokens[index + 1];
        if (nextToken && !nextToken.startsWith('--')) {
            options[withoutPrefix] = nextToken;
            index += 1;
            continue;
        }

        options[withoutPrefix] = true;
    }

    return options;
}

function asString(options: Record<string, string | boolean>, key: string): string | undefined {
    const value = options[key];
    return typeof value === 'string' ? value : undefined;
}

function asNumber(options: Record<string, string | boolean>, key: string): number | undefined {
    const value = asString(options, key);
    if (!value) return undefined;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
}

function asTags(value: string | undefined): string[] | undefined {
    if (!value) return undefined;
    return value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
}

function printContacts(contacts: Contact[]): void {
    if (contacts.length === 0) {
        console.log('No contacts found.');
        return;
    }

    console.table(
        contacts.map((contact) => ({
            id: contact.id,
            name: `${contact.firstName} ${contact.lastName}`,
            phone: contact.phone,
            email: contact.email ?? '-',
            tags: contact.tags.join(', ') || '-',
            updatedAt: contact.updatedAt
        }))
    );
}

function printHelp(): void {
    console.log(`
Phonebook CLI Commands

add --firstName <value> --lastName <value> --phone <value> [--email <value>] [--address <value>] [--tags a,b]
update --id <value> [--firstName <value>] [--lastName <value>] [--phone <value>] [--email <value>] [--address <value>] [--tags a,b]
delete --id <value>
list [--page <number>] [--limit <number>] [--sortBy firstName|lastName|createdAt|updatedAt] [--order asc|desc]
search --query <value> [--field name|phone|email|tag|all] [--page <number>] [--limit <number>]
help

No command starts interactive mode.
`);
}

async function executeCommand(service: PhonebookService, command: Command): Promise<void> {
    switch (command.name) {
        case 'add': {
            const input: AddContactInput = {
                firstName: asString(command.options, 'firstName') ?? '',
                lastName: asString(command.options, 'lastName') ?? '',
                phone: asString(command.options, 'phone') ?? '',
                email: asString(command.options, 'email'),
                address: asString(command.options, 'address'),
                tags: asTags(asString(command.options, 'tags'))
            };

            const contact = await service.addContact(input);
            console.log(`Contact added with id: ${contact.id}`);
            break;
        }

        case 'update': {
            const id = asString(command.options, 'id') ?? '';
            const input: UpdateContactInput = {
                firstName: asString(command.options, 'firstName'),
                lastName: asString(command.options, 'lastName'),
                phone: asString(command.options, 'phone'),
                email: asString(command.options, 'email'),
                address: asString(command.options, 'address'),
                tags: asTags(asString(command.options, 'tags'))
            };

            const updated = await service.updateContact(id, input);
            console.log(`Contact updated: ${updated.id}`);
            break;
        }

        case 'delete': {
            const id = asString(command.options, 'id') ?? '';
            await service.deleteContact(id);
            console.log(`Contact deleted: ${id}`);
            break;
        }

        case 'list': {
            const input: ListContactsInput = {
                page: asNumber(command.options, 'page'),
                limit: asNumber(command.options, 'limit'),
                sortBy: asString(command.options, 'sortBy') as ListContactsInput['sortBy'] | undefined,
                order: asString(command.options, 'order') as ListContactsInput['order'] | undefined
            };
            const result = await service.listContacts(input);
            printContacts(result.items);
            console.log(`Page ${result.page}/${result.totalPages} | total=${result.total}`);
            break;
        }

        case 'search': {
            const query = asString(command.options, 'query') ?? '';
            const input: SearchContactsInput = {
                query,
                field: asString(command.options, 'field') as SearchContactsInput['field'] | undefined,
                page: asNumber(command.options, 'page'),
                limit: asNumber(command.options, 'limit')
            };
            const result = await service.searchContacts(input);
            printContacts(result.items);
            console.log(`Page ${result.page}/${result.totalPages} | total=${result.total}`);
            break;
        }

        case 'help': {
            printHelp();
            break;
        }

        case 'interactive': {
            await runInteractiveMode(service);
            break;
        }

        default:
            printHelp();
    }
}

async function runInteractiveMode(service: PhonebookService): Promise<void> {
    const rl = createInterface({ input, output });

    console.log('Phonebook Interactive Mode');

    let running = true;
    while (running) {
        console.log('\nChoose an option:');
        console.log('1) Add contact');
        console.log('2) Update contact');
        console.log('3) Delete contact');
        console.log('4) List contacts');
        console.log('5) Search contacts');
        console.log('6) Exit');

        const action = (await rl.question('> ')).trim();

        try {
            if (action === '1') {
                const firstName = await rl.question('First name: ');
                const lastName = await rl.question('Last name: ');
                const phone = await rl.question('Phone: ');
                const email = await rl.question('Email (optional): ');
                const address = await rl.question('Address (optional): ');
                const tags = await rl.question('Tags comma-separated (optional): ');

                const created = await service.addContact({
                    firstName,
                    lastName,
                    phone,
                    email,
                    address,
                    tags: asTags(tags)
                });
                console.log(`Created: ${created.id}`);
            } else if (action === '2') {
                const id = await rl.question('Contact ID: ');
                const firstName = await rl.question('First name (leave empty to keep): ');
                const lastName = await rl.question('Last name (leave empty to keep): ');
                const phone = await rl.question('Phone (leave empty to keep): ');
                const email = await rl.question('Email (leave empty to keep): ');
                const address = await rl.question('Address (leave empty to keep): ');
                const tags = await rl.question('Tags comma-separated (leave empty to keep): ');

                const inputUpdate: UpdateContactInput = {
                    firstName: firstName.trim() ? firstName : undefined,
                    lastName: lastName.trim() ? lastName : undefined,
                    phone: phone.trim() ? phone : undefined,
                    email: email.trim() ? email : undefined,
                    address: address.trim() ? address : undefined,
                    tags: tags.trim() ? asTags(tags) : undefined
                };

                const updated = await service.updateContact(id, inputUpdate);
                console.log(`Updated: ${updated.id}`);
            } else if (action === '3') {
                const id = await rl.question('Contact ID: ');
                await service.deleteContact(id);
                console.log(`Deleted: ${id}`);
            } else if (action === '4') {
                const page = Number((await rl.question('Page (default 1): ')).trim() || '1');
                const limit = Number((await rl.question('Limit (default 10): ')).trim() || '10');
                const sortBy = (await rl.question('Sort by firstName|lastName|createdAt|updatedAt (default firstName): ')).trim();
                const order = (await rl.question('Order asc|desc (default asc): ')).trim();

                const result = await service.listContacts({
                    page,
                    limit,
                    sortBy: (sortBy || undefined) as ListContactsInput['sortBy'] | undefined,
                    order: (order || undefined) as ListContactsInput['order'] | undefined
                });

                printContacts(result.items);
                console.log(`Page ${result.page}/${result.totalPages} | total=${result.total}`);
            } else if (action === '5') {
                const query = await rl.question('Query: ');
                const field = (await rl.question('Field name|phone|email|tag|all (default all): ')).trim();

                const result = await service.searchContacts({
                    query,
                    field: (field || undefined) as SearchContactsInput['field'] | undefined
                });

                printContacts(result.items);
                console.log(`Page ${result.page}/${result.totalPages} | total=${result.total}`);
            } else if (action === '6') {
                running = false;
            } else {
                console.log('Invalid option.');
            }
        } catch (error) {
            handleError(error);
        }
    }

    rl.close();
}

function createRepository(): ContactRepository {
    const storage = process.env.PHONEBOOK_STORAGE?.toLowerCase() ?? 'json';
    if (storage === 'in-memory') {
        return new InMemoryContactRepository();
    }

    const dataFile = process.env.PHONEBOOK_DATA_FILE ?? resolve(process.cwd(), 'data', 'contacts.json');
    return new JsonFileContactRepository(dataFile);
}

function handleError(error: unknown): void {
    if (
        error instanceof ValidationError ||
        error instanceof NotFoundError ||
        error instanceof ConflictError ||
        error instanceof StorageError
    ) {
        console.error(`Error: ${error.message}`);
        return;
    }

    console.error('Unexpected error occurred.', error);
}

async function main(): Promise<void> {
    const repository = createRepository();
    const service = new PhonebookService(repository);
    const command = parseArgs(process.argv.slice(2));

    try {
        await executeCommand(service, command);
    } catch (error) {
        handleError(error);
        process.exitCode = 1;
    }
}

void main();
