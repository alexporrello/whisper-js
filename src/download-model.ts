import { createWriteStream, mkdirSync, renameSync, rmSync, statSync } from 'fs';
import { basename, dirname } from 'path';
import { Readable, Transform } from 'stream';
import { pipeline } from 'stream/promises';
import type { ReadableStream } from 'stream/web';
import { defaultModelPath } from './defaults.js';

const baseUrl = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main';

/**
 * Ensure the specified model exists, downloading it if necessary.
 * Throws if the download fails.
 * @param modelPath Path to the model file
 * @param modelName Name of the model to download (e.g., 'ggml-medium.bin')
 */
export async function ensureModel(
    modelPath = defaultModelPath,
    modelName = basename(modelPath)
): Promise<void> {
    // An empty file is left over from a failed download, not a model
    if (statSync(modelPath, { throwIfNoEntry: false })?.size) {
        return;
    }

    const url = `${baseUrl}/${modelName}`;

    console.log(`Model not found at: ${modelPath}`);
    console.log(`Downloading ${url}...`);
    console.log('This may take a few minutes depending on your connection.\n');

    try {
        await downloadFile(url, modelPath);
    } catch (error) {
        throw new Error(
            `Failed to download model: ${(error as Error).message}\n\nPlease download the model manually from:\n${url}\nand save it to: ${modelPath}`
        );
    }

    console.log(`\nModel saved to: ${modelPath}\n`);
}

/**
 * Download a file with progress indication. The data goes to a temporary
 * .part file, so the destination only ever holds a complete download.
 */
async function downloadFile(url: string, destination: string): Promise<void> {
    const response = await fetch(url);
    if (!response.ok || !response.body) {
        await response.body?.cancel();
        throw new Error(`HTTP ${response.status}`);
    }

    const totalBytes = Number(response.headers.get('content-length') ?? 0);
    let downloadedBytes = 0;

    const progress = new Transform({
        transform(chunk, _encoding, callback) {
            downloadedBytes += chunk.length;
            if (totalBytes > 0) {
                const percent = (downloadedBytes / totalBytes) * 100;
                process.stdout.write(
                    `\rProgress: ${percent.toFixed(1)}% (${toMB(downloadedBytes)}MB / ${toMB(totalBytes)}MB)`
                );
            }
            callback(null, chunk);
        }
    });

    const partPath = `${destination}.part`;
    mkdirSync(dirname(destination), { recursive: true });

    try {
        await pipeline(
            Readable.fromWeb(response.body as ReadableStream),
            progress,
            createWriteStream(partPath)
        );

        if (
            downloadedBytes === 0 ||
            (totalBytes > 0 && downloadedBytes !== totalBytes)
        ) {
            throw new Error(
                `Incomplete download: received ${downloadedBytes} of ${totalBytes || 'unknown'} bytes`
            );
        }

        renameSync(partPath, destination);
    } catch (error) {
        rmSync(partPath, { force: true });
        throw error;
    }
}

function toMB(bytes: number): string {
    return (bytes / 1024 / 1024).toFixed(1);
}
