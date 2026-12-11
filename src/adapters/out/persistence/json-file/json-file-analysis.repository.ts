import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { z } from "zod";
import type {
  AnalysisRepositoryPort,
  ListAnalysesOptions,
} from "../../../../application/ports/out/analysis-repository.port.js";
import { createMatchAnalysis, type MatchAnalysis } from "../../../../domain/entities/match-analysis.js";
import { newestFirst } from "../newest-first.js";

/** On-disk format, versioned so it can evolve without breaking old files. */
const StoredAnalysis = z.object({
  id: z.string(),
  score: z.number(),
  strengths: z.array(z.string()),
  gaps: z.array(z.string()),
  suggestions: z.array(z.string()),
  provider: z.string(),
  createdAt: z.iso.datetime(),
});

const StoredFile = z.object({
  version: z.literal(1),
  analyses: z.array(StoredAnalysis),
});

type StoredAnalysis = z.infer<typeof StoredAnalysis>;

function toStored(analysis: MatchAnalysis): StoredAnalysis {
  return {
    id: analysis.id,
    score: analysis.score,
    strengths: [...analysis.strengths],
    gaps: [...analysis.gaps],
    suggestions: [...analysis.suggestions],
    provider: analysis.provider,
    createdAt: analysis.createdAt.toISOString(),
  };
}

/**
 * Saves analyses in a single JSON file. Good enough for a demo or a single-process tool:
 * writes are serialized in this process and replace the file atomically (temp file + rename).
 */
export class JsonFileAnalysisRepository implements AnalysisRepositoryPort {
  private readonly filePath: string;
  private pendingWrites: Promise<unknown> = Promise.resolve();

  constructor(filePath: string) {
    this.filePath = filePath;
  }

  save(analysis: MatchAnalysis): Promise<void> {
    const write = this.pendingWrites.then(async () => {
      const analyses = await this.readAll();
      await this.writeAll([...analyses, analysis]);
    });
    this.pendingWrites = write.catch(() => undefined);
    return write;
  }

  async list(options: ListAnalysesOptions = {}): Promise<MatchAnalysis[]> {
    await this.pendingWrites;
    return newestFirst(await this.readAll()).slice(0, options.limit);
  }

  private async readAll(): Promise<MatchAnalysis[]> {
    let text: string;
    try {
      text = await readFile(this.filePath, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }

    let stored: z.infer<typeof StoredFile>;
    try {
      stored = StoredFile.parse(JSON.parse(text));
    } catch (error) {
      throw new Error(`The analyses file at ${this.filePath} is corrupted`, { cause: error });
    }

    // Rebuild through the domain factory so stored data obeys the same rules as new data.
    return stored.analyses.map((item) => createMatchAnalysis({ ...item, createdAt: new Date(item.createdAt) }));
  }

  private async writeAll(analyses: MatchAnalysis[]): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true });
    const temporaryPath = `${this.filePath}.tmp`;
    const content = JSON.stringify({ version: 1, analyses: analyses.map(toStored) }, null, 2);
    await writeFile(temporaryPath, `${content}\n`, "utf8");
    await rename(temporaryPath, this.filePath);
  }
}
