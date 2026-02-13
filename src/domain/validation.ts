import { ValidationError } from './errors';

const PHONE_REGEX = /^\+?[0-9\-\s]{7,20}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const FIELD_LIMITS = {
    firstName: 80,
    lastName: 80,
    address: 250,
    email: 320,
    searchQuery: 120,
    tag: 30,
    maxTags: 10
} as const;

export const normalizePhone = (phone: string): string => phone.trim();

export function validateRequiredString(value: string | undefined, label: string): string {
    const normalized = value?.trim();
    if (!normalized) {
        throw new ValidationError(`${label} is required.`);
    }

    return normalized;
}

export function validateLimitedString(
    value: string,
    label: string,
    maxLength: number
): string {
    const normalized = validateRequiredString(value, label);
    if (normalized.length > maxLength) {
        throw new ValidationError(`${label} must be at most ${maxLength} characters.`);
    }

    return normalized;
}

export function validateOptionalLimitedString(
    value: string | undefined,
    label: string,
    maxLength: number
): string | undefined {
    if (value === undefined || value === null || value.trim() === '') {
        return undefined;
    }

    const normalized = value.trim();
    if (normalized.length > maxLength) {
        throw new ValidationError(`${label} must be at most ${maxLength} characters.`);
    }

    return normalized;
}

export function validatePhone(phone: string): string {
    const normalized = normalizePhone(phone);
    if (!PHONE_REGEX.test(normalized)) {
        throw new ValidationError('Phone number format is invalid.');
    }

    return normalized;
}

export function validateOptionalEmail(email: string | undefined): string | undefined {
    if (email === undefined || email === null || email.trim() === '') {
        return undefined;
    }

    const normalized = email.trim().toLowerCase();
    if (normalized.length > FIELD_LIMITS.email) {
        throw new ValidationError(`Email must be at most ${FIELD_LIMITS.email} characters.`);
    }

    if (!EMAIL_REGEX.test(normalized)) {
        throw new ValidationError('Email format is invalid.');
    }

    return normalized;
}

export function normalizeTags(tags: string[] | undefined): string[] {
    if (!tags || tags.length === 0) {
        return [];
    }

    const normalized = Array.from(new Set(tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean)));

    if (normalized.length > FIELD_LIMITS.maxTags) {
        throw new ValidationError(`At most ${FIELD_LIMITS.maxTags} tags are allowed.`);
    }

    for (const tag of normalized) {
        if (tag.length > FIELD_LIMITS.tag) {
            throw new ValidationError(`Each tag must be at most ${FIELD_LIMITS.tag} characters.`);
        }
    }

    return normalized;
}

export function validateSearchQuery(query: string): string {
    const normalized = validateRequiredString(query, 'Search query');
    if (normalized.length > FIELD_LIMITS.searchQuery) {
        throw new ValidationError(
            `Search query must be at most ${FIELD_LIMITS.searchQuery} characters.`
        );
    }

    return normalized;
}

export function validatePagination(page?: number, limit?: number): { page: number; limit: number } {
    const resolvedPage = page ?? 1;
    const resolvedLimit = limit ?? 10;

    if (!Number.isInteger(resolvedPage) || resolvedPage <= 0) {
        throw new ValidationError('Page must be a positive integer.');
    }

    if (!Number.isInteger(resolvedLimit) || resolvedLimit <= 0 || resolvedLimit > 100) {
        throw new ValidationError('Limit must be a positive integer not greater than 100.');
    }

    return { page: resolvedPage, limit: resolvedLimit };
}
