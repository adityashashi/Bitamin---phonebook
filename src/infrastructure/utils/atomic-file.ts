import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';

export async function atomicWriteFile(filePath: string, content: string): Promise<void> {
    await mkdir(dirname(filePath), { recursive: true });

    const tempPath = `${filePath}.${randomUUID()}.tmp`;
    await writeFile(tempPath, content, 'utf8');
    await rename(tempPath, filePath);
}
