export interface Contact {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  email?: string;
  address?: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AddContactInput {
  firstName: string;
  lastName: string;
  phone: string;
  email?: string;
  address?: string;
  tags?: string[];
}

export interface UpdateContactInput {
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
  address?: string;
  tags?: string[];
}

export interface ListContactsInput {
  page?: number;
  limit?: number;
  sortBy?: 'firstName' | 'lastName' | 'createdAt' | 'updatedAt';
  order?: 'asc' | 'desc';
}

export interface SearchContactsInput {
  query: string;
  field?: 'name' | 'phone' | 'email' | 'tag' | 'all';
  page?: number;
  limit?: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
