import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../../../lib/mongodb';
import { ObjectId } from 'mongodb';
import { randomBytes } from 'crypto';
import { buildPublicExportUrl } from '../../../lib/xml-export-generator';

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  try {
    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }

    const links = await db.collection('xmlExportLinks').find({ configId: id }).toArray();

    const serializedLinks = links.map((link) => ({
      ...link,
      _id: link._id.toString(),
      exportUrl: buildPublicExportUrl(link.token, req),
    }));

    return NextResponse.json({ links: serializedLinks });
  } catch (error) {
    console.error('Error fetching XML export links:', error);
    return NextResponse.json({ error: 'Error fetching links' }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  try {
    const { name, description, filters } = await req.json();

    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }

    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid configuration id' }, { status: 400 });
    }

    const config = await db.collection('xmlExportConfigs').findOne({ _id: new ObjectId(id) });
    if (!config) {
      return NextResponse.json({ error: 'Configuration not found' }, { status: 404 });
    }

    const token = randomBytes(32).toString('hex');
    const now = new Date();
    const linkData = {
      configId: id,
      name,
      description,
      token,
      filters: filters || {},
      createdAt: now,
      updatedAt: now,
      active: true,
      // Постійне посилання для автооновлення товарів на маркетплейсах
      autoUpdate: true,
    };

    const result = await db.collection('xmlExportLinks').insertOne(linkData);
    const createdLink = await db.collection('xmlExportLinks').findOne({ _id: result.insertedId });
    const exportUrl = buildPublicExportUrl(token, req);

    // Прогрів кешу фіда у фоні, щоб маркетплейс одразу отримував швидку відповідь
    void import('../../../lib/xml-export-generator')
      .then(({ generateXmlExport }) =>
        // @ts-expect-error - Mongoose's Db type is compatible but has duplicate mongodb types
        generateXmlExport(db, config, linkData.filters, { forceRefresh: true })
      )
      .catch((error) => console.error('Failed to warm new XML feed:', error));

    const serializedLink = createdLink
      ? {
          ...createdLink,
          _id: createdLink._id.toString(),
          exportUrl,
        }
      : null;

    return NextResponse.json({
      success: true,
      link: serializedLink,
      exportUrl,
      message: 'Link created',
    });
  } catch (error) {
    console.error('Error creating XML export link:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      {
        error: 'Error creating link',
        details: errorMessage,
      },
      { status: 500 }
    );
  }
}
