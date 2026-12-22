import type { Db } from 'mongodb';

/**
 * Feed generation state stored in MongoDB.
 *
 * Vercel Blob SDK does not support custom metadata — `put({ metadata })`
 * is silently ignored and `head()` returns no metadata. Filter flags of the
 * last successful generation are tracked here instead, so the public feed
 * endpoint can detect config/filter drift without trusting blob metadata.
 */

export interface XmlFeedState {
  configId: string;
  onlyInStock: boolean;
  skipZeroPrice: boolean;
  skipUnpricedOeDuplicates: boolean;
  dataVersion?: string;
  totalItems?: number;
  generatedAt: Date;
}

export interface FeedFilterFlags {
  onlyInStock: boolean;
  skipZeroPrice: boolean;
  skipUnpricedOeDuplicates: boolean;
}

const COLLECTION = 'xmlFeedState';

export async function recordFeedState(
  db: Db,
  configId: string,
  flags: FeedFilterFlags & { dataVersion?: string; totalItems?: number }
): Promise<void> {
  try {
    await db.collection(COLLECTION).updateOne(
      { configId },
      {
        $set: {
          configId,
          onlyInStock: flags.onlyInStock,
          skipZeroPrice: flags.skipZeroPrice,
          skipUnpricedOeDuplicates: flags.skipUnpricedOeDuplicates,
          dataVersion: flags.dataVersion || '',
          totalItems: flags.totalItems || 0,
          generatedAt: new Date(),
        },
      },
      { upsert: true }
    );
  } catch (error) {
    // State tracking must never break feed generation
    console.warn('[feed-state] Failed to record feed state:', error);
  }
}

export async function getFeedState(
  db: Db,
  configId: string
): Promise<XmlFeedState | null> {
  try {
    return (await db.collection(COLLECTION).findOne({ configId })) as XmlFeedState | null;
  } catch (error) {
    console.warn('[feed-state] Failed to read feed state:', error);
    return null;
  }
}
